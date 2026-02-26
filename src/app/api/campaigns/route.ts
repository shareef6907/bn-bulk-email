import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { name, subject, fromName, fromEmail, replyTo, bodyHtml, bodyText, recipients, attachments } = body

    // Create campaign
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .insert({
        name,
        subject,
        from_name: fromName || 'Bahrain Nights',
        from_email: fromEmail || 'hello@bahrainnights.com',
        reply_to: replyTo || null,
        body_html: bodyHtml,
        body_text: bodyText || null,
        status: 'draft',
        total_recipients: recipients?.length || 0,
        user_id: user.id,
      })
      .select()
      .single()

    if (campaignError) {
      return NextResponse.json({ error: campaignError.message }, { status: 500 })
    }

    // Insert recipients if provided
    if (recipients && recipients.length > 0) {
      const recipientInserts = recipients.map((r: { email: string; name?: string; customFields?: Record<string, string> }) => ({
        campaign_id: campaign.id,
        email: r.email,
        name: r.name || null,
        custom_fields: r.customFields || {},
        status: 'pending' as const,
      }))

      const { error: recipientsError } = await supabase
        .from('recipients')
        .insert(recipientInserts)

      if (recipientsError) {
        // Rollback campaign
        await supabase.from('campaigns').delete().eq('id', campaign.id)
        return NextResponse.json({ error: recipientsError.message }, { status: 500 })
      }
    }

    // Insert attachments if provided
    if (attachments && attachments.length > 0) {
      const attachmentInserts = attachments.map((a: { fileName: string; s3Key: string; s3Url: string; fileSize: number; mimeType: string }) => ({
        campaign_id: campaign.id,
        file_name: a.fileName,
        s3_key: a.s3Key,
        s3_url: a.s3Url,
        file_size: a.fileSize,
        mime_type: a.mimeType,
      }))

      const { error: attachmentsError } = await supabase
        .from('attachments')
        .insert(attachmentInserts)

      if (attachmentsError) {
        console.error('Error inserting attachments:', attachmentsError)
      }
    }

    return NextResponse.json({ campaign })
  } catch (error) {
    console.error('Error creating campaign:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: campaigns, error } = await supabase
      .from('campaigns')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ campaigns })
  } catch (error) {
    console.error('Error fetching campaigns:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
