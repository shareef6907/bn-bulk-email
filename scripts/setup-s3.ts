#!/usr/bin/env npx ts-node

/**
 * S3 Bucket Setup Script
 * Creates the bn-bulk-email-assets bucket in eu-west-1 with proper configuration
 * 
 * Usage: npx ts-node scripts/setup-s3.ts
 * Or: npm run setup:s3
 */

import { 
  S3Client, 
  CreateBucketCommand, 
  HeadBucketCommand, 
  PutBucketCorsCommand,
  PutPublicAccessBlockCommand,
  PutBucketPolicyCommand,
} from '@aws-sdk/client-s3'

const BUCKET_NAME = 'bn-bulk-email-assets'
const REGION = 'eu-west-1'

async function setupS3Bucket() {
  console.log('🚀 Setting up S3 bucket for BN Bulk Email...\n')

  // Check for AWS credentials
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
    console.error('❌ Error: AWS credentials not found!')
    console.error('   Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY environment variables')
    process.exit(1)
  }

  const s3Client = new S3Client({
    region: REGION,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
  })

  // Check if bucket already exists
  console.log(`📦 Checking if bucket "${BUCKET_NAME}" exists...`)
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: BUCKET_NAME }))
    console.log(`✅ Bucket "${BUCKET_NAME}" already exists in ${REGION}`)
    console.log('   Skipping creation, updating configuration...\n')
  } catch (error: unknown) {
    const err = error as { name?: string }
    if (err.name === 'NotFound' || err.name === '404') {
      // Bucket doesn't exist, create it
      console.log(`📦 Creating bucket "${BUCKET_NAME}" in ${REGION}...`)
      try {
        await s3Client.send(new CreateBucketCommand({ 
          Bucket: BUCKET_NAME,
          CreateBucketConfiguration: {
            LocationConstraint: REGION,
          },
        }))
        console.log(`✅ Bucket created successfully!\n`)
      } catch (createError) {
        console.error('❌ Failed to create bucket:', createError)
        process.exit(1)
      }
    } else {
      console.error('❌ Error checking bucket:', error)
      process.exit(1)
    }
  }

  // Configure public access block (allow public read for images)
  console.log('🔓 Configuring public access settings...')
  try {
    await s3Client.send(new PutPublicAccessBlockCommand({
      Bucket: BUCKET_NAME,
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: false,
        IgnorePublicAcls: false,
        BlockPublicPolicy: false,
        RestrictPublicBuckets: false,
      },
    }))
    console.log('✅ Public access configured\n')
  } catch (error) {
    console.error('⚠️  Warning: Could not configure public access:', error)
  }

  // Set CORS policy
  console.log('🌐 Setting CORS policy...')
  try {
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
    console.log('✅ CORS policy configured\n')
  } catch (error) {
    console.error('❌ Failed to set CORS:', error)
    process.exit(1)
  }

  // Set bucket policy for public read
  console.log('📜 Setting bucket policy for public read access...')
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

  try {
    await s3Client.send(new PutBucketPolicyCommand({
      Bucket: BUCKET_NAME,
      Policy: JSON.stringify(bucketPolicy),
    }))
    console.log('✅ Bucket policy configured\n')
  } catch (error) {
    console.error('❌ Failed to set bucket policy:', error)
    process.exit(1)
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('🎉 S3 bucket setup complete!')
  console.log('')
  console.log('Bucket Details:')
  console.log(`  Name:   ${BUCKET_NAME}`)
  console.log(`  Region: ${REGION}`)
  console.log(`  URL:    https://${BUCKET_NAME}.s3.${REGION}.amazonaws.com`)
  console.log('')
  console.log('Folder Structure:')
  console.log('  /campaigns/{id}/images/      - Inline email images')
  console.log('  /campaigns/{id}/attachments/ - File attachments')
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
}

// Run the setup
setupS3Bucket().catch(console.error)
