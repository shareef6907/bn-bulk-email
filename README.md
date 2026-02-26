# BN Bulk Email Sender

Internal bulk email sending tool for Bahrain Nights, built with Next.js 14 and AWS SES.

## Features

- 📧 **Bulk Email Sending** - Send personalized emails to thousands of recipients
- 📊 **Excel/CSV Import** - Upload recipient lists with custom fields
- ✍️ **Rich Text Editor** - TipTap-powered email composer with merge tags
- 📎 **File Attachments** - Attach files stored in S3
- 📈 **Real-time Progress** - Track sending progress with pause/resume
- 🔄 **Retry Failed** - Automatically retry failed emails
- 📋 **Templates** - Save and reuse email templates
- 🔒 **Secure** - Row-level security with Supabase Auth

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Database:** Supabase (PostgreSQL)
- **Email:** AWS SES
- **Storage:** AWS S3
- **Editor:** TipTap
- **Styling:** Tailwind CSS

## Prerequisites

- Node.js 18+
- AWS Account with SES configured for `bahrainnights.com`
- Supabase project

## Setup

### 1. Clone and Install

```bash
git clone https://github.com/shareef6907/bn-bulk-email.git
cd bn-bulk-email
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables:
- `AWS_ACCESS_KEY_ID` - Your AWS access key
- `AWS_SECRET_ACCESS_KEY` - Your AWS secret key
- `AWS_REGION` - AWS region (must be `eu-west-1`)
- `S3_BUCKET` - S3 bucket name (`bn-bulk-email-assets`)
- `NEXT_PUBLIC_SUPABASE_URL` - Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Supabase anon key
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key

### 3. Set Up Database

Run the SQL schema in your Supabase SQL editor:

```bash
cat supabase/schema.sql
```

Copy and execute in Supabase Dashboard → SQL Editor.

### 4. Create S3 Bucket

Run the setup script to create the S3 bucket with proper configuration:

```bash
npm run setup:s3
```

This creates `bn-bulk-email-assets` in `eu-west-1` with:
- CORS policy for browser uploads
- Public read access for email images
- Proper folder structure

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Usage

### Creating a Campaign

1. **Upload Recipients**
   - Drag & drop your Excel (.xlsx) or CSV file
   - Map the email and name columns
   - Review and remove invalid emails

2. **Compose Email**
   - Set campaign name and subject
   - Use the rich text editor
   - Insert merge tags like `{{name}}`, `{{email}}`
   - Add images and attachments

3. **Preview & Send**
   - Preview with different recipients
   - Send a test email
   - Confirm and send to all recipients

### Merge Tags

Use double curly braces to insert recipient data:
- `{{name}}` - Recipient's name
- `{{email}}` - Recipient's email
- `{{any_column}}` - Any column from your Excel file

### Rate Limiting

Default: 10 emails/second (configurable via `SEND_RATE_LIMIT`)

## Project Structure

```
src/
├── app/
│   ├── (dashboard)/      # Protected dashboard routes
│   ├── api/              # API routes
│   └── auth/             # Authentication pages
├── components/
│   ├── editor/           # TipTap editor
│   ├── ui/               # Reusable UI components
│   └── upload/           # File upload components
└── lib/
    ├── aws/              # S3 and SES clients
    ├── supabase/         # Supabase clients
    ├── database.types.ts # TypeScript types
    ├── sending-engine.ts # Email sending logic
    └── utils.ts          # Utility functions
```

## API Routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/campaigns` | GET, POST | List/create campaigns |
| `/api/campaigns/[id]` | GET, PUT, DELETE | Campaign CRUD |
| `/api/campaigns/[id]/send` | POST | Start sending |
| `/api/campaigns/[id]/pause` | POST | Pause sending |
| `/api/campaigns/[id]/resume` | POST | Resume sending |
| `/api/campaigns/[id]/retry-failed` | POST | Retry failed recipients |
| `/api/campaigns/[id]/export` | GET | Export results as CSV |
| `/api/upload-file` | POST | Get presigned S3 URL |
| `/api/send-test` | POST | Send test email |

## Security

- All routes protected by Supabase Auth
- Row-level security on all database tables
- Service role used only for background sending
- No credentials stored in code

## License

Private - Bahrain Nights W.L.L.
