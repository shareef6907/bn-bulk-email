import { NextResponse } from 'next/server'
import { SESClient, GetSendQuotaCommand } from '@aws-sdk/client-ses'

export async function GET() {
  try {
    const sesClient = new SESClient({
      region: process.env.AWS_REGION || 'eu-west-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    })

    // Get send quota to verify connection
    await sesClient.send(new GetSendQuotaCommand({}))
    
    return NextResponse.json({ status: 'ok' })
  } catch (error) {
    console.error('SES health check failed:', error)
    return NextResponse.json({ status: 'error', error: 'SES connection failed' }, { status: 500 })
  }
}
