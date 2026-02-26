import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient, createServiceRoleClient } from '@/lib/supabase/server'
import { startSending } from '@/lib/sending-engine'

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

    if (campaign.status === 'sending') {
      return NextResponse.json({ error: 'Campaign is already sending' }, { status: 400 })
    }

    const serviceClient = createServiceRoleClient()

    // Reset failed recipients to pending
    const { count } = await serviceClient
      .from('recipients')
      .update({ status: 'pending', error_message: null })
      .eq('campaign_id', id)
      .eq('status', 'failed')
      .select('*', { count: 'exact', head: true })

    if (!count || count === 0) {
      return NextResponse.json({ error: 'No failed recipients to retry' }, { status: 400 })
    }

    // Reset fail count
    await serviceClient
      .from('campaigns')
      .update({ 
        status: 'sending', 
        fail_count: 0,
        updated_at: new Date().toISOString() 
      })
      .eq('id', id)

    // Start sending
    startSending(id).catch((error) => {
      console.error('Error in sending engine:', error)
    })

    return NextResponse.json({ success: true, message: `Retrying ${count} failed recipients` })
  } catch (error) {
    console.error('Error retrying failed:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
