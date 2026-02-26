import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function GET(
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
      .select('name')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (campaignError || !campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })
    }

    // Get all recipients
    const { data: recipients, error: recipientsError } = await supabase
      .from('recipients')
      .select('email, name, status, sent_at, error_message, custom_fields')
      .eq('campaign_id', id)
      .order('created_at', { ascending: true })

    if (recipientsError) {
      return NextResponse.json({ error: recipientsError.message }, { status: 500 })
    }

    // Build CSV
    const headers = ['Email', 'Name', 'Status', 'Sent At', 'Error']
    
    // Get custom field headers
    const customFieldKeys = new Set<string>()
    recipients?.forEach((r) => {
      if (r.custom_fields && typeof r.custom_fields === 'object') {
        Object.keys(r.custom_fields as object).forEach((key) => customFieldKeys.add(key))
      }
    })
    
    const allHeaders = [...headers, ...Array.from(customFieldKeys)]
    
    const rows = recipients?.map((r) => {
      const baseRow = [
        r.email,
        r.name || '',
        r.status,
        r.sent_at || '',
        r.error_message || '',
      ]
      
      // Add custom fields
      const customFields = r.custom_fields as Record<string, string> | null
      Array.from(customFieldKeys).forEach((key) => {
        baseRow.push(customFields?.[key] || '')
      })
      
      return baseRow
    }) || []

    // Escape CSV values
    const escapeCSV = (value: string) => {
      if (value.includes(',') || value.includes('"') || value.includes('\n')) {
        return `"${value.replace(/"/g, '""')}"`
      }
      return value
    }

    const csvContent = [
      allHeaders.map(escapeCSV).join(','),
      ...rows.map((row) => row.map(escapeCSV).join(',')),
    ].join('\n')

    return new NextResponse(csvContent, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="campaign-${id}-results.csv"`,
      },
    })
  } catch (error) {
    console.error('Error exporting campaign:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
