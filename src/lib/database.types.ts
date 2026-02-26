export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      campaigns: {
        Row: {
          id: string
          name: string
          subject: string
          from_name: string
          from_email: string
          reply_to: string | null
          body_html: string
          body_text: string | null
          status: 'draft' | 'sending' | 'paused' | 'completed' | 'failed'
          created_at: string
          updated_at: string
          total_recipients: number
          sent_count: number
          fail_count: number
          bounce_count: number
          user_id: string
        }
        Insert: {
          id?: string
          name: string
          subject: string
          from_name?: string
          from_email?: string
          reply_to?: string | null
          body_html: string
          body_text?: string | null
          status?: 'draft' | 'sending' | 'paused' | 'completed' | 'failed'
          created_at?: string
          updated_at?: string
          total_recipients?: number
          sent_count?: number
          fail_count?: number
          bounce_count?: number
          user_id: string
        }
        Update: {
          id?: string
          name?: string
          subject?: string
          from_name?: string
          from_email?: string
          reply_to?: string | null
          body_html?: string
          body_text?: string | null
          status?: 'draft' | 'sending' | 'paused' | 'completed' | 'failed'
          created_at?: string
          updated_at?: string
          total_recipients?: number
          sent_count?: number
          fail_count?: number
          bounce_count?: number
          user_id?: string
        }
      }
      recipients: {
        Row: {
          id: string
          campaign_id: string
          email: string
          name: string | null
          custom_fields: Json
          status: 'pending' | 'queued' | 'sent' | 'failed' | 'bounced'
          sent_at: string | null
          error_message: string | null
          created_at: string
        }
        Insert: {
          id?: string
          campaign_id: string
          email: string
          name?: string | null
          custom_fields?: Json
          status?: 'pending' | 'queued' | 'sent' | 'failed' | 'bounced'
          sent_at?: string | null
          error_message?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          campaign_id?: string
          email?: string
          name?: string | null
          custom_fields?: Json
          status?: 'pending' | 'queued' | 'sent' | 'failed' | 'bounced'
          sent_at?: string | null
          error_message?: string | null
          created_at?: string
        }
      }
      attachments: {
        Row: {
          id: string
          campaign_id: string
          file_name: string
          s3_key: string
          s3_url: string
          file_size: number
          mime_type: string
          created_at: string
        }
        Insert: {
          id?: string
          campaign_id: string
          file_name: string
          s3_key: string
          s3_url: string
          file_size: number
          mime_type: string
          created_at?: string
        }
        Update: {
          id?: string
          campaign_id?: string
          file_name?: string
          s3_key?: string
          s3_url?: string
          file_size?: number
          mime_type?: string
          created_at?: string
        }
      }
      templates: {
        Row: {
          id: string
          name: string
          subject: string
          body_html: string
          created_at: string
          user_id: string
        }
        Insert: {
          id?: string
          name: string
          subject: string
          body_html: string
          created_at?: string
          user_id: string
        }
        Update: {
          id?: string
          name?: string
          subject?: string
          body_html?: string
          created_at?: string
          user_id?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}

export type Campaign = Database['public']['Tables']['campaigns']['Row']
export type CampaignInsert = Database['public']['Tables']['campaigns']['Insert']
export type CampaignUpdate = Database['public']['Tables']['campaigns']['Update']

export type Recipient = Database['public']['Tables']['recipients']['Row']
export type RecipientInsert = Database['public']['Tables']['recipients']['Insert']
export type RecipientUpdate = Database['public']['Tables']['recipients']['Update']

export type Attachment = Database['public']['Tables']['attachments']['Row']
export type AttachmentInsert = Database['public']['Tables']['attachments']['Insert']

export type Template = Database['public']['Tables']['templates']['Row']
export type TemplateInsert = Database['public']['Tables']['templates']['Insert']
