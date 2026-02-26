'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Badge } from '@/components/ui/badge'
import { CheckCircle, XCircle, RefreshCw } from 'lucide-react'

export default function SettingsPage() {
  const [user, setUser] = useState<{ email: string; name?: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [s3Status, setS3Status] = useState<'checking' | 'ok' | 'error'>('checking')
  const [sesStatus, setSesStatus] = useState<'checking' | 'ok' | 'error'>('checking')
  
  const supabase = createClient()

  useEffect(() => {
    loadSettings()
  }, [])

  const loadSettings = async () => {
    setLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        setUser({
          email: user.email || '',
          name: user.user_metadata?.name || '',
        })
      }

      // Check service status
      checkServiceStatus()
    } catch (error) {
      console.error('Error loading settings:', error)
    } finally {
      setLoading(false)
    }
  }

  const checkServiceStatus = async () => {
    setS3Status('checking')
    setSesStatus('checking')

    // Check S3
    try {
      const response = await fetch('/api/health/s3')
      setS3Status(response.ok ? 'ok' : 'error')
    } catch {
      setS3Status('error')
    }

    // Check SES
    try {
      const response = await fetch('/api/health/ses')
      setSesStatus(response.ok ? 'ok' : 'error')
    } catch {
      setSesStatus('error')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">Settings</h1>

      {/* Account */}
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Your account information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <Input value={user?.email || ''} disabled />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Name
            </label>
            <Input value={user?.name || ''} disabled />
          </div>
        </CardContent>
      </Card>

      {/* Email Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Email Settings</CardTitle>
          <CardDescription>Default email configuration</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              From Email
            </label>
            <Input value="hello@bahrainnights.com" disabled />
            <p className="text-xs text-gray-500 mt-1">Configured via AWS SES</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              From Name
            </label>
            <Input value="Bahrain Nights" disabled />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Rate Limit
            </label>
            <Input value="10 emails/second" disabled />
            <p className="text-xs text-gray-500 mt-1">Configured via SEND_RATE_LIMIT environment variable</p>
          </div>
        </CardContent>
      </Card>

      {/* Service Status */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Service Status</CardTitle>
              <CardDescription>AWS service connectivity</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={checkServiceStatus}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium">AWS S3</p>
                <p className="text-sm text-gray-500">File storage for images & attachments</p>
              </div>
              {s3Status === 'checking' ? (
                <Spinner size="sm" />
              ) : s3Status === 'ok' ? (
                <Badge variant="success">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Connected
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <XCircle className="h-3 w-3 mr-1" />
                  Error
                </Badge>
              )}
            </div>
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <p className="font-medium">AWS SES</p>
                <p className="text-sm text-gray-500">Email sending service</p>
              </div>
              {sesStatus === 'checking' ? (
                <Spinner size="sm" />
              ) : sesStatus === 'ok' ? (
                <Badge variant="success">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Connected
                </Badge>
              ) : (
                <Badge variant="destructive">
                  <XCircle className="h-3 w-3 mr-1" />
                  Error
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="text-red-600">Danger Zone</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-600 mb-4">
            Deleting your account will remove all campaigns, templates, and data permanently.
          </p>
          <Button variant="destructive" disabled>
            Delete Account
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
