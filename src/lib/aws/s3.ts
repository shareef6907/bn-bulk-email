import { 
  S3Client, 
  CreateBucketCommand, 
  HeadBucketCommand, 
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'eu-west-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
})

const BUCKET_NAME = process.env.S3_BUCKET || 'bn-bulk-email-assets'

export async function ensureBucketExists() {
  console.log(`[S3] Checking bucket: ${BUCKET_NAME} in region: ${process.env.AWS_REGION || 'eu-west-1'}`)
  try {
    // Check if bucket exists
    await s3Client.send(new HeadBucketCommand({ Bucket: BUCKET_NAME }))
    console.log(`[S3] Bucket ${BUCKET_NAME} already exists`)
    return true
  } catch (error: unknown) {
    const err = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } }
    console.log(`[S3] HeadBucket error:`, JSON.stringify({ name: err.name, Code: err.Code, httpStatusCode: err.$metadata?.httpStatusCode }, null, 2))
    if (err.name === 'NotFound' || err.name === '404' || err.$metadata?.httpStatusCode === 404) {
      // Bucket doesn't exist, create it
      try {
        await s3Client.send(new CreateBucketCommand({ 
          Bucket: BUCKET_NAME,
        }))
        console.log(`Bucket ${BUCKET_NAME} created successfully`)

        // Set CORS policy
        await s3Client.send(new PutBucketCorsCommand({
          Bucket: BUCKET_NAME,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedHeaders: ['*'],
                AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
                AllowedOrigins: ['*'],
                ExposeHeaders: ['ETag'],
                MaxAgeSeconds: 3000,
              },
            ],
          },
        }))

        // Set bucket policy for public read access on images
        const bucketPolicy = {
          Version: '2012-10-17',
          Statement: [
            {
              Sid: 'PublicReadGetObject',
              Effect: 'Allow',
              Principal: '*',
              Action: 's3:GetObject',
              Resource: `arn:aws:s3:::${BUCKET_NAME}/*`,
            },
          ],
        }

        await s3Client.send(new PutBucketPolicyCommand({
          Bucket: BUCKET_NAME,
          Policy: JSON.stringify(bucketPolicy),
        }))

        console.log('Bucket CORS and policy configured')
        return true
      } catch (createError) {
        console.error('Error creating bucket:', createError)
        throw createError
      }
    }
    throw error
  }
}

export async function getPresignedUploadUrl(
  campaignId: string,
  fileName: string,
  fileType: string,
  folder: 'images' | 'attachments'
): Promise<{ uploadUrl: string; fileKey: string; publicUrl: string }> {
  const fileKey = `campaigns/${campaignId}/${folder}/${Date.now()}-${fileName}`
  
  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: fileKey,
    ContentType: fileType,
  })

  const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 })
  const publicUrl = `https://${BUCKET_NAME}.s3.${process.env.AWS_REGION || 'eu-west-1'}.amazonaws.com/${fileKey}`

  return { uploadUrl, fileKey, publicUrl }
}

export async function getFileFromS3(fileKey: string): Promise<Buffer> {
  const command = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: fileKey,
  })

  const response = await s3Client.send(command)
  const bodyContents = await response.Body?.transformToByteArray()
  
  if (!bodyContents) {
    throw new Error('Failed to get file from S3')
  }

  return Buffer.from(bodyContents)
}

export async function deleteFile(fileKey: string): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: fileKey,
  })

  await s3Client.send(command)
}

export async function deleteCampaignFiles(campaignId: string): Promise<void> {
  const prefix = `campaigns/${campaignId}/`
  
  // List all objects with the prefix
  const listCommand = new ListObjectsV2Command({
    Bucket: BUCKET_NAME,
    Prefix: prefix,
  })

  const listResponse = await s3Client.send(listCommand)
  
  if (!listResponse.Contents || listResponse.Contents.length === 0) {
    return
  }

  // Delete all objects
  const deleteCommand = new DeleteObjectsCommand({
    Bucket: BUCKET_NAME,
    Delete: {
      Objects: listResponse.Contents.map(obj => ({ Key: obj.Key })),
    },
  })

  await s3Client.send(deleteCommand)
}

export { s3Client, BUCKET_NAME }
