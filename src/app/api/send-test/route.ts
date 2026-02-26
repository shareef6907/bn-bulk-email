import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { sendEmail, wrapInEmailTemplate } from '@/lib/aws/ses'
import { getFileFromS3 } from '@/lib/aws/s3'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { to, subject, bodyHtml, fromName, replyTo, attachments } = body

    if (!to || !subject || !bodyHtml) {
      return NextResponse.json(
        { error: 'Missing required fields: to, subject, bodyHtml' },
        { status: 400 }
      )
    }

    // Load attachments from S3 if provided
    const loadedAttachments: Array<{ filename: string; content: Buffer; mimeType: string }> = []
    
    if (attachments && attachments.length > 0) {
      for (const attachment of attachments) {
        try {
          const content = await getFileFromS3(attachment.s3Key)
          loadedAttachments.push({
            filename: attachment.fileName,
            content,
            mimeType: attachment.mimeType,
          })
        } catch (error) {
          console.error(`Failed to load attachment ${attachment.fileName}:`, error)
        }
      }
    }

    // Wrap in email template
    const wrappedHtml = wrapInEmailTemplate(bodyHtml)

    // Send test email
    const result = await sendEmail({
      to,
      subject,
      htmlBody: wrappedHtml,
      fromName: fromName || 'Bahrain Nights',
      fromEmail: process.env.SES_FROM_EMAIL || 'hello@bahrainnights.com',
      replyTo: replyTo || undefined,
      attachments: loadedAttachments,
    })

    if (result.success) {
      return NextResponse.json({ success: true, messageId: result.messageId })
    } else {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 })
    }
  } catch (error) {
    console.error('Error sending test email:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
