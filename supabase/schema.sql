-- BN Bulk Email Sender - Supabase Schema
-- Run this in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Campaigns table
CREATE TABLE campaigns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  from_name TEXT NOT NULL DEFAULT 'Bahrain Nights',
  from_email TEXT NOT NULL DEFAULT 'hello@bahrainnights.com',
  reply_to TEXT,
  body_html TEXT NOT NULL,
  body_text TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sending', 'paused', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_recipients INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  bounce_count INTEGER NOT NULL DEFAULT 0,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- Recipients table
CREATE TABLE recipients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  custom_fields JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'queued', 'sent', 'failed', 'bounced')),
  sent_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Attachments table
CREATE TABLE attachments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  s3_key TEXT NOT NULL,
  s3_url TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Templates table
CREATE TABLE templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

-- Indexes for performance
CREATE INDEX idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX idx_campaigns_status ON campaigns(status);
CREATE INDEX idx_recipients_campaign_id ON recipients(campaign_id);
CREATE INDEX idx_recipients_status ON recipients(status);
CREATE INDEX idx_attachments_campaign_id ON attachments(campaign_id);
CREATE INDEX idx_templates_user_id ON templates(user_id);

-- Row Level Security (RLS)
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE templates ENABLE ROW LEVEL SECURITY;

-- Campaigns policies
CREATE POLICY "Users can view own campaigns" ON campaigns
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own campaigns" ON campaigns
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own campaigns" ON campaigns
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own campaigns" ON campaigns
  FOR DELETE USING (auth.uid() = user_id);

-- Recipients policies (via campaign ownership)
CREATE POLICY "Users can view recipients of own campaigns" ON recipients
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = recipients.campaign_id AND campaigns.user_id = auth.uid())
  );

CREATE POLICY "Users can create recipients for own campaigns" ON recipients
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = recipients.campaign_id AND campaigns.user_id = auth.uid())
  );

CREATE POLICY "Users can update recipients of own campaigns" ON recipients
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = recipients.campaign_id AND campaigns.user_id = auth.uid())
  );

CREATE POLICY "Users can delete recipients of own campaigns" ON recipients
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = recipients.campaign_id AND campaigns.user_id = auth.uid())
  );

-- Attachments policies (via campaign ownership)
CREATE POLICY "Users can view attachments of own campaigns" ON attachments
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = attachments.campaign_id AND campaigns.user_id = auth.uid())
  );

CREATE POLICY "Users can create attachments for own campaigns" ON attachments
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = attachments.campaign_id AND campaigns.user_id = auth.uid())
  );

CREATE POLICY "Users can delete attachments of own campaigns" ON attachments
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM campaigns WHERE campaigns.id = attachments.campaign_id AND campaigns.user_id = auth.uid())
  );

-- Templates policies
CREATE POLICY "Users can view own templates" ON templates
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own templates" ON templates
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own templates" ON templates
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own templates" ON templates
  FOR DELETE USING (auth.uid() = user_id);

-- Service role bypass for background jobs (sending engine)
CREATE POLICY "Service role can manage all campaigns" ON campaigns
  FOR ALL USING (auth.jwt()->>'role' = 'service_role');

CREATE POLICY "Service role can manage all recipients" ON recipients
  FOR ALL USING (auth.jwt()->>'role' = 'service_role');

CREATE POLICY "Service role can manage all attachments" ON attachments
  FOR ALL USING (auth.jwt()->>'role' = 'service_role');

-- Functions for incrementing counts (called by service role)
CREATE OR REPLACE FUNCTION increment_sent_count(campaign_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE campaigns 
  SET sent_count = sent_count + 1, updated_at = NOW()
  WHERE id = campaign_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION increment_fail_count(campaign_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE campaigns 
  SET fail_count = fail_count + 1, updated_at = NOW()
  WHERE id = campaign_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION increment_bounce_count(campaign_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE campaigns 
  SET bounce_count = bounce_count + 1, updated_at = NOW()
  WHERE id = campaign_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
