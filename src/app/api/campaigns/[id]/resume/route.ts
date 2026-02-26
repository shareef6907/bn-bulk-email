import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient, createServiceRoleClient } from '@/lib/supabase/server'
import { resumeCampaign, startSending } from '@/lib/sending-engine'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createServerSupabaseClient()
    
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Verify campaign belongs to user
    const { data: campaign, error: campaignError } = await supabase
      .from('campaigns')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (campaignError || !campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    if (campaign.status !== 'paused') {
      return NextResponse.json({ error: 'Campaign is not paused' }, { status: 400 })
    }

    // Resume the campaign
    resumeCampaign(id)

    // Update status
    const serviceClient = createServiceRoleClient()
    await serviceClient
      .from('campaigns')
      .update({ status: 'sending', updated_at: new Date().toISOString() })
      .eq('id', id)

    // Restart sending
    startSending(id).catch((error) => {
      console.error('Error in sending engine:', error)
    })

    return NextResponse.json({ success: true, message: 'Campaign resumed' })
  } catch (error) {
    console.error('Error resuming campaign:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
