import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { getPresignedUploadUrl, ensureBucketExists } from '@/lib/aws/s3'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { campaignId, fileName, fileType, folder } = body

    if (!campaignId || !fileName || !fileType || !folder) {
      return NextResponse.json(
        { error: 'Missing required fields: campaignId, fileName, fileType, folder' },
        { status: 400 }
      )
    }

    if (!['images', 'attachments'].includes(folder)) {
      return NextResponse.json(
        { error: 'Invalid folder. Must be "images" or "attachments"' },
        { status: 400 }
      )
    }

    // Ensure bucket exists
    await ensureBucketExists()

    // Get presigned URL
    const { uploadUrl, fileKey, publicUrl } = await getPresignedUploadUrl(
      campaignId,
      fileName,
      fileType,
      folder as 'images' | 'attachments'
    )

    return NextResponse.json({ uploadUrl, fileKey, publicUrl })
  } catch (error: unknown) {
    const err = error as { name?: string; message?: string; Code?: string; $metadata?: unknown }
    console.error('Error generating upload URL:', {
      name: err.name,
      message: err.message,
      Code: err.Code,
      metadata: err.$metadata,
    })
    return NextResponse.json({ 
      error: 'Internal server error', 
      details: err.message || err.name || 'Unknown error'
    }, { status: 500 })
  }
}
