import { createServiceRoleClient } from './supabase/server'
import { sendEmail, replaceMergeTags, wrapInEmailTemplate, loadAttachments } from './aws/ses'
import { Campaign, Recipient, Attachment } from './database.types'
import { sleep } from './utils'

const RATE_LIMIT = parseInt(process.env.SEND_RATE_LIMIT || '10', 10)
const BATCH_SIZE = 50

// In-memory store for campaign sending state
const sendingState: Record<string, { 
  paused: boolean; 
  cancelled: boolean;
  attachmentCache?: Array<{ filename: string; content: Buffer; mimeType: string }>;
}> = {}

export function pauseCampaign(campaignId: string) {
  if (sendingState[campaignId]) {
    sendingState[campaignId].paused = true
  }
}

export function resumeCampaign(campaignId: string) {
  if (sendingState[campaignId]) {
    sendingState[campaignId].paused = false
  }
}

export function cancelCampaign(campaignId: string) {
  if (sendingState[campaignId]) {
    sendingState[campaignId].cancelled = true
  }
}

export function isCampaignPaused(campaignId: string): boolean {
  return sendingState[campaignId]?.paused || false
}

export function isCampaignCancelled(campaignId: string): boolean {
  return sendingState[campaignId]?.cancelled || false
}

export async function startSending(campaignId: string): Promise<void> {
  const supabase = createServiceRoleClient()

  // Initialize sending state
  sendingState[campaignId] = { paused: false, cancelled: false }

  try {
    // Get campaign details
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('*')
      .eq('id', campaignId)
      .single()

    if (campaignError || !campaign) {
      throw new Error('Campaign not found')
    }

    // Update campaign status to sending
    await supabase
      .from('campaigns')
      .update({ status: 'sending', updated_at: new Date().toISOString() })
      .eq('id', campaignId)

    // Load attachments once and cache them
    const { data: attachments } = await supabase
      .from('attachments')
      .select('*')
      .eq('campaign_id', campaignId)

    let loadedAttachments: Array<{ filename: string; content: Buffer; mimeType: string }> = []
    if (attachments && attachments.length > 0) {
      loadedAttachments = await loadAttachments(attachments)
      sendingState[campaignId].attachmentCache = loadedAttachments
    }

    // Process recipients in batches
    let offset = 0
    let hasMore = true
    let emailsSentThisSecond = 0
    let lastSecondTimestamp = Date.now()

    while (hasMore) {
      // Check for pause or cancel
      if (sendingState[campaignId].cancelled) {
        await supabase
          .from('campaigns')
          .update({ status: 'failed', updated_at: new Date().toISOString() })
          .eq('id', campaignId)
        break
      }

      while (sendingState[campaignId].paused) {
        await supabase
          .from('campaigns')
          .update({ status: 'paused', updated_at: new Date().toISOString() })
          .eq('id', campaignId)
        await sleep(1000)
        
        if (sendingState[campaignId].cancelled) {
          break
        }
      }

      if (!sendingState[campaignId].paused && campaign.status === 'paused') {
        await supabase
          .from('campaigns')
          .update({ status: 'sending', updated_at: new Date().toISOString() })
          .eq('id', campaignId)
      }

      // Get next batch of pending recipients
      const { data: recipients, error: recipientsError } = await supabase
        .from('recipients')
        .select('*')
        .eq('campaign_id', campaignId)
        .in('status', ['pending', 'queued'])
        .order('created_at', { ascending: true })
        .range(offset, offset + BATCH_SIZE - 1)

      if (recipientsError) {
        console.error('Error fetching recipients:', recipientsError)
        break
      }

      if (!recipients || recipients.length === 0) {
        hasMore = false
        break
      }

      // Process each recipient
      for (const recipient of recipients) {
        // Check for pause or cancel
        if (sendingState[campaignId].cancelled || sendingState[campaignId].paused) {
          break
        }

        // Rate limiting
        const now = Date.now()
        if (now - lastSecondTimestamp >= 1000) {
          emailsSentThisSecond = 0
          lastSecondTimestamp = now
        }

        if (emailsSentThisSecond >= RATE_LIMIT) {
          const waitTime = 1000 - (now - lastSecondTimestamp)
          if (waitTime > 0) {
            await sleep(waitTime)
          }
          emailsSentThisSecond = 0
          lastSecondTimestamp = Date.now()
        }

        // Send email
        const result = await sendSingleEmail(campaign, recipient, loadedAttachments)

        // Update recipient status
        await supabase
          .from('recipients')
          .update({
            status: result.success ? 'sent' : 'failed',
            sent_at: result.success ? new Date().toISOString() : null,
            error_message: result.error || null,
          })
          .eq('id', recipient.id)

        // Update campaign counts
        if (result.success) {
          await supabase.rpc('increment_sent_count', { campaign_id: campaignId })
        } else {
          if (result.bounced) {
            await supabase.rpc('increment_bounce_count', { campaign_id: campaignId })
          } else {
            await supabase.rpc('increment_fail_count', { campaign_id: campaignId })
          }
        }

        emailsSentThisSecond++
      }

      offset += BATCH_SIZE
    }

    // Check if all recipients have been processed
    if (!sendingState[campaignId].cancelled) {
      const { count: pendingCount } = await supabase
        .from('recipients')
        .select('*', { count: 'exact', head: true })
        .eq('campaign_id', campaignId)
        .in('status', ['pending', 'queued'])

      if (pendingCount === 0) {
        await supabase
          .from('campaigns')
          .update({ status: 'completed', updated_at: new Date().toISOString() })
          .eq('id', campaignId)
      }
    }
  } catch (error) {
    console.error('Error in sending engine:', error)
    await supabase
      .from('campaigns')
      .update({ status: 'failed', updated_at: new Date().toISOString() })
      .eq('id', campaignId)
  } finally {
    // Clean up state
    delete sendingState[campaignId]
  }
}

async function sendSingleEmail(
  campaign: Campaign,
  recipient: Recipient,
  attachments: Array<{ filename: string; content: Buffer; mimeType: string }>
): Promise<{ success: boolean; error?: string; bounced?: boolean }> {
  try {
    // Replace merge tags in subject and body
    const subject = replaceMergeTags(campaign.subject, recipient)
    const bodyHtml = replaceMergeTags(campaign.body_html, recipient)
    const bodyText = campaign.body_text ? replaceMergeTags(campaign.body_text, recipient) : undefined

    // Wrap body in email template
    const wrappedHtml = wrapInEmailTemplate(bodyHtml)

    // Send email
    const result = await sendEmail({
      to: recipient.email,
      subject,
      htmlBody: wrappedHtml,
      textBody: bodyText,
      fromName: campaign.from_name,
      fromEmail: campaign.from_email,
      replyTo: campaign.reply_to || undefined,
      attachments,
    })

    if (!result.success) {
      // Check for bounce-related errors
      const bounceIndicators = ['bounce', 'invalid', 'does not exist', 'rejected']
      const isBounce = bounceIndicators.some(indicator => 
        result.error?.toLowerCase().includes(indicator)
      )

      return {
        success: false,
        error: result.error,
        bounced: isBounce,
      }
    }

    return { success: true }
  } catch (error: unknown) {
    const err = error as { message?: string }
    return {
      success: false,
      error: err.message || 'Unknown error',
    }
  }
}

export async function retryFailedRecipients(campaignId: string): Promise<void> {
  const supabase = createServiceRoleClient()

  // Reset failed recipients to pending
  await supabase
    .from('recipients')
    .update({ status: 'pending', error_message: null })
    .eq('campaign_id', campaignId)
    .eq('status', 'failed')

  // Start sending again
  startSending(campaignId)
}

export async function sendTestEmail(
  campaignId: string,
  testEmail: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createServiceRoleClient()

  // Get campaign details
  const { data: campaign, error: campaignError } = await supabase
    .from('campaigns')
    .select('*')
    .eq('id', campaignId)
    .single()

  if (campaignError || !campaign) {
    return { success: false, error: 'Campaign not found' }
  }

  // Load attachments
  const { data: attachments } = await supabase
    .from('attachments')
    .select('*')
    .eq('campaign_id', campaignId)

  let loadedAttachments: Array<{ filename: string; content: Buffer; mimeType: string }> = []
  if (attachments && attachments.length > 0) {
    loadedAttachments = await loadAttachments(attachments)
  }

  // Create a test recipient object
  const testRecipient: Recipient = {
    id: 'test',
    campaign_id: campaignId,
    email: testEmail,
    name: 'Test User',
    custom_fields: {},
    status: 'pending',
    sent_at: null,
    error_message: null,
    created_at: new Date().toISOString(),
  }

  // Replace merge tags
  const subject = `[TEST] ${replaceMergeTags(campaign.subject, testRecipient)}`
  const bodyHtml = replaceMergeTags(campaign.body_html, testRecipient)
  const bodyText = campaign.body_text ? replaceMergeTags(campaign.body_text, testRecipient) : undefined

  // Wrap body in email template
  const wrappedHtml = wrapInEmailTemplate(bodyHtml)

  // Send test email
  const result = await sendEmail({
    to: testEmail,
    subject,
    htmlBody: wrappedHtml,
    textBody: bodyText,
    fromName: campaign.from_name,
    fromEmail: campaign.from_email,
    replyTo: campaign.reply_to || undefined,
    attachments: loadedAttachments,
  })

  return result
}
