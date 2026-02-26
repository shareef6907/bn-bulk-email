import { SESClient, SendRawEmailCommand } from '@aws-sdk/client-ses'
import { Recipient, Attachment } from '../database.types'
import { getFileFromS3 } from './s3'
import mimeTypes from 'mime-types'

const sesClient = new SESClient({
  region: process.env.AWS_REGION || 'eu-west-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
})

const DEFAULT_FROM_NAME = process.env.SES_FROM_NAME || 'Bahrain Nights'
const DEFAULT_FROM_EMAIL = process.env.SES_FROM_EMAIL || 'hello@bahrainnights.com'

interface SendEmailParams {
  to: string
  subject: string
  htmlBody: string
  textBody?: string
  fromName?: string
  fromEmail?: string
  replyTo?: string
  attachments?: Array<{
    filename: string
    content: Buffer
    mimeType: string
  }>
}

function generateBoundary(): string {
  return `----=_Part_${Date.now()}_${Math.random().toString(36).substring(2)}`
}

function buildMimeMessage(params: SendEmailParams): string {
  const {
    to,
    subject,
    htmlBody,
    textBody,
    fromName = DEFAULT_FROM_NAME,
    fromEmail = DEFAULT_FROM_EMAIL,
    replyTo,
    attachments = [],
  } = params

  const from = `${fromName} <${fromEmail}>`
  const boundary = generateBoundary()
  const altBoundary = generateBoundary()

  let message = ''

  // Headers
  message += `From: ${from}\r\n`
  message += `To: ${to}\r\n`
  message += `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=\r\n`
  if (replyTo) {
    message += `Reply-To: ${replyTo}\r\n`
  }
  message += `MIME-Version: 1.0\r\n`

  if (attachments.length > 0) {
    // Mixed content (body + attachments)
    message += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`
    
    // Body part
    message += `--${boundary}\r\n`
    message += `Content-Type: multipart/alternative; boundary="${altBoundary}"\r\n\r\n`
    
    // Plain text part
    if (textBody) {
      message += `--${altBoundary}\r\n`
      message += `Content-Type: text/plain; charset=UTF-8\r\n`
      message += `Content-Transfer-Encoding: quoted-printable\r\n\r\n`
      message += `${textBody}\r\n\r\n`
    }
    
    // HTML part (base64 encoded to preserve long URLs and special characters)
    message += `--${altBoundary}\r\n`
    message += `Content-Type: text/html; charset=UTF-8\r\n`
    message += `Content-Transfer-Encoding: base64\r\n\r\n`
    message += `${Buffer.from(htmlBody).toString('base64')}\r\n\r\n`
    message += `--${altBoundary}--\r\n\r\n`

    // Attachments
    for (const attachment of attachments) {
      message += `--${boundary}\r\n`
      message += `Content-Type: ${attachment.mimeType}; name="${attachment.filename}"\r\n`
      message += `Content-Disposition: attachment; filename="${attachment.filename}"\r\n`
      message += `Content-Transfer-Encoding: base64\r\n\r\n`
      message += `${attachment.content.toString('base64')}\r\n\r\n`
    }

    message += `--${boundary}--\r\n`
  } else {
    // No attachments - just alternative content
    message += `Content-Type: multipart/alternative; boundary="${altBoundary}"\r\n\r\n`
    
    // Plain text part
    if (textBody) {
      message += `--${altBoundary}\r\n`
      message += `Content-Type: text/plain; charset=UTF-8\r\n`
      message += `Content-Transfer-Encoding: quoted-printable\r\n\r\n`
      message += `${textBody}\r\n\r\n`
    }
    
    // HTML part (base64 encoded to preserve long URLs and special characters)
    message += `--${altBoundary}\r\n`
    message += `Content-Type: text/html; charset=UTF-8\r\n`
    message += `Content-Transfer-Encoding: base64\r\n\r\n`
    message += `${Buffer.from(htmlBody).toString('base64')}\r\n\r\n`
    message += `--${altBoundary}--\r\n`
  }

  return message
}

export async function sendEmail(params: SendEmailParams): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const rawMessage = buildMimeMessage(params)
    
    const command = new SendRawEmailCommand({
      RawMessage: {
        Data: Buffer.from(rawMessage),
      },
    })

    const response = await sesClient.send(command)
    
    return {
      success: true,
      messageId: response.MessageId,
    }
  } catch (error: unknown) {
    const err = error as { message?: string; name?: string; code?: string }
    console.error('SES Error:', err)
    
    return {
      success: false,
      error: err.message || 'Unknown error sending email',
    }
  }
}

export function replaceMergeTags(
  content: string, 
  recipient: Recipient
): string {
  let result = content

  // Replace standard fields
  result = result.replace(/\{\{email\}\}/gi, recipient.email)
  result = result.replace(/\{\{name\}\}/gi, recipient.name || '')

  // Replace custom fields
  if (recipient.custom_fields && typeof recipient.custom_fields === 'object') {
    const customFields = recipient.custom_fields as Record<string, unknown>
    for (const [key, value] of Object.entries(customFields)) {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'gi')
      result = result.replace(regex, String(value || ''))
    }
  }

  return result
}

export function wrapInEmailTemplate(bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Bahrain Nights</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f4; font-family: Arial, Helvetica, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f4f4f4;">
    <tr>
      <td align="center" style="padding: 20px 0;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="background-color: #ffffff; max-width: 600px; width: 100%;">
          <!-- Header -->
          <tr>
            <td style="padding: 30px 40px; background-color: #1a1a2e; text-align: center;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: bold;">Bahrain Nights</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 40px;">
              ${bodyHtml}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #1a1a2e; text-align: center;">
              <p style="margin: 0; color: #ffffff; font-size: 14px;">© 2026 Bahrain Nights. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export interface AttachmentCache {
  [key: string]: Buffer
}

export async function loadAttachments(
  attachments: Attachment[]
): Promise<Array<{ filename: string; content: Buffer; mimeType: string }>> {
  const loaded: Array<{ filename: string; content: Buffer; mimeType: string }> = []
  
  for (const attachment of attachments) {
    try {
      const content = await getFileFromS3(attachment.s3_key)
      loaded.push({
        filename: attachment.file_name,
        content,
        mimeType: attachment.mime_type,
      })
    } catch (error) {
      console.error(`Failed to load attachment ${attachment.file_name}:`, error)
    }
  }

  return loaded
}

export { sesClient }
