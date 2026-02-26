import { NextResponse } from 'next/server'
import { SESClient, GetAccountCommand } from '@aws-sdk/client-ses'

export async function GET() {
  try {
    const sesClient = new SESClient({
      region: process.env.AWS_REGION || 'me-south-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    })

    // Get account info to verify connection
    await sesClient.send(new GetAccountCommand({}))
    
    return NextResponse.json({ status: 'ok' })
  } catch (error) {
    console.error('SES health check failed:', error)
    return NextResponse.json({ status: 'error', error: 'SES connection failed' }, { status: 500 })
  }
}
