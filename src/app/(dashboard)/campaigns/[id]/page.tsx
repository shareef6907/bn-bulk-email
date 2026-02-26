'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Campaign, Recipient } from '@/lib/database.types'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Spinner } from '@/components/ui/spinner'
import { Select } from '@/components/ui/select'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { formatDate, formatNumber, getStatusColor } from '@/lib/utils'
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Download, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Mail,
  AlertTriangle,
  ArrowLeft
} from 'lucide-react'
import Link from 'next/link'

export default function CampaignDetailPage() {
  const params = useParams()
  const router = useRouter()
  const campaignId = params.id as string
  const supabase = createClient()

  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [recipients, setRecipients] = useState<Recipient[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const fetchCampaign = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('campaigns')
        .select('*')
        .eq('id', campaignId)
        .single()

      if (error) throw error
      setCampaign(data)
    } catch (error) {
      console.error('Error fetching campaign:', error)
    }
  }, [campaignId, supabase])

  const fetchRecipients = useCallback(async () => {
    try {
      let query = supabase
        .from('recipients')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: true })

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter)
      }

      if (searchQuery) {
        query = query.or(`email.ilike.%${searchQuery}%,name.ilike.%${searchQuery}%`)
      }

      const { data, error } = await query.limit(100)

      if (error) throw error
      setRecipients(data || [])
    } catch (error) {
      console.error('Error fetching recipients:', error)
    }
  }, [campaignId, statusFilter, searchQuery, supabase])

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      await Promise.all([fetchCampaign(), fetchRecipients()])
      setLoading(false)
    }

    loadData()
  }, [fetchCampaign, fetchRecipients])

  // Poll for updates when sending
  useEffect(() => {
    if (campaign?.status === 'sending') {
      const interval = setInterval(() => {
        fetchCampaign()
        fetchRecipients()
      }, 3000)

      return () => clearInterval(interval)
    }
  }, [campaign?.status, fetchCampaign, fetchRecipients])

  const handlePause = async () => {
    setActionLoading(true)
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/pause`, {
        method: 'POST',
      })

      if (!response.ok) throw new Error('Failed to pause campaign')

      await fetchCampaign()
    } catch (error) {
      console.error('Error pausing campaign:', error)
      alert('Error pausing campaign')
    } finally {
      setActionLoading(false)
    }
  }

  const handleResume = async () => {
    setActionLoading(true)
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/resume`, {
        method: 'POST',
      })

      if (!response.ok) throw new Error('Failed to resume campaign')

      await fetchCampaign()
    } catch (error) {
      console.error('Error resuming campaign:', error)
      alert('Error resuming campaign')
    } finally {
      setActionLoading(false)
    }
  }

  const handleRetryFailed = async () => {
    setActionLoading(true)
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/retry-failed`, {
        method: 'POST',
      })

      if (!response.ok) throw new Error('Failed to retry failed recipients')

      await fetchCampaign()
      await fetchRecipients()
    } catch (error) {
      console.error('Error retrying failed:', error)
      alert('Error retrying failed recipients')
    } finally {
      setActionLoading(false)
    }
  }

  const handleExport = async () => {
    try {
      const response = await fetch(`/api/campaigns/${campaignId}/export`)
      
      if (!response.ok) throw new Error('Failed to export')

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `campaign-${campaignId}-results.csv`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (error) {
      console.error('Error exporting:', error)
      alert('Error exporting results')
    }
  }

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'sent':
        return 'success'
      case 'pending':
      case 'queued':
        return 'secondary'
      case 'failed':
        return 'destructive'
      case 'bounced':
        return 'warning'
      default:
        return 'secondary'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    )
  }

  if (!campaign) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold">Campaign not found</h2>
        <Link href="/dashboard">
          <Button variant="link">Back to Dashboard</Button>
        </Link>
      </div>
    )
  }

  const progress = campaign.total_recipients > 0
    ? ((campaign.sent_count + campaign.fail_count + campaign.bounce_count) / campaign.total_recipients) * 100
    : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{campaign.name}</h1>
          <p className="text-gray-500">{campaign.subject}</p>
        </div>
        <Badge
          variant={
            campaign.status === 'completed'
              ? 'success'
              : campaign.status === 'sending'
              ? 'default'
              : campaign.status === 'failed'
              ? 'destructive'
              : 'secondary'
          }
          className="text-sm px-3 py-1"
        >
          {campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1)}
        </Badge>
      </div>

      {/* Progress */}
      {(campaign.status === 'sending' || campaign.status === 'paused') && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Sending Progress</span>
              <span className="text-sm text-gray-500">
                {campaign.sent_count + campaign.fail_count + campaign.bounce_count} / {campaign.total_recipients}
              </span>
            </div>
            <Progress value={progress} max={100} />
            {campaign.status === 'sending' && (
              <p className="text-sm text-gray-500 mt-2">
                <Spinner size="sm" className="inline mr-2" />
                Sending in progress...
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gray-100 rounded-lg">
                <Mail className="h-5 w-5 text-gray-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Total</p>
                <p className="text-xl font-bold">{formatNumber(campaign.total_recipients)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <CheckCircle className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Sent</p>
                <p className="text-xl font-bold text-green-600">{formatNumber(campaign.sent_count)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg">
                <XCircle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Failed</p>
                <p className="text-xl font-bold text-red-600">{formatNumber(campaign.fail_count)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-100 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-gray-500">Bounced</p>
                <p className="text-xl font-bold text-orange-600">{formatNumber(campaign.bounce_count)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Actions */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-2">
            {campaign.status === 'sending' && (
              <Button variant="outline" onClick={handlePause} disabled={actionLoading}>
                <Pause className="h-4 w-4 mr-2" />
                Pause
              </Button>
            )}
            {campaign.status === 'paused' && (
              <Button onClick={handleResume} disabled={actionLoading}>
                <Play className="h-4 w-4 mr-2" />
                Resume
              </Button>
            )}
            {campaign.fail_count > 0 && campaign.status !== 'sending' && (
              <Button variant="outline" onClick={handleRetryFailed} disabled={actionLoading}>
                <RotateCcw className="h-4 w-4 mr-2" />
                Retry Failed ({campaign.fail_count})
              </Button>
            )}
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4 mr-2" />
              Export Results
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Recipients Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle>Recipients</CardTitle>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-48"
              />
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-32"
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="queued">Queued</option>
                <option value="sent">Sent</option>
                <option value="failed">Failed</option>
                <option value="bounced">Bounced</option>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="border rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Sent At</TableHead>
                    <TableHead>Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recipients.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                        No recipients found
                      </TableCell>
                    </TableRow>
                  ) : (
                    recipients.map((recipient) => (
                      <TableRow key={recipient.id}>
                        <TableCell className="font-mono text-sm">{recipient.email}</TableCell>
                        <TableCell>{recipient.name || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={getStatusBadgeVariant(recipient.status)}>
                            {recipient.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-gray-500">
                          {recipient.sent_at ? formatDate(recipient.sent_at) : '-'}
                        </TableCell>
                        <TableCell className="text-sm text-red-600 max-w-xs truncate">
                          {recipient.error_message || '-'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Campaign Details */}
      <Card>
        <CardHeader>
          <CardTitle>Campaign Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <dt className="text-sm text-gray-500">From</dt>
              <dd className="font-medium">{campaign.from_name} &lt;{campaign.from_email}&gt;</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Reply-To</dt>
              <dd className="font-medium">{campaign.reply_to || '-'}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Created</dt>
              <dd className="font-medium">{formatDate(campaign.created_at)}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Last Updated</dt>
              <dd className="font-medium">{formatDate(campaign.updated_at)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}
