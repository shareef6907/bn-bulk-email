import { NextResponse } from 'next/server'
import { ensureBucketExists } from '@/lib/aws/s3'

export async function GET() {
  try {
    await ensureBucketExists()
    return NextResponse.json({ status: 'ok' })
  } catch (error) {
    console.error('S3 health check failed:', error)
    return NextResponse.json({ status: 'error', error: 'S3 connection failed' }, { status: 500 })
  }
}
