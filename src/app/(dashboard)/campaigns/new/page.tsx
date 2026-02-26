'use client'

import { useState, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { Modal } from '@/components/ui/modal'
import { Select } from '@/components/ui/select'
import { FileDropzone } from '@/components/upload/file-dropzone'
import { TiptapEditor } from '@/components/editor/tiptap-editor'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { validateEmail, formatFileSize } from '@/lib/utils'
import { ChevronLeft, ChevronRight, Upload, FileText, Eye, Send, X, Save, Paperclip, AlertCircle } from 'lucide-react'
import * as XLSX from 'xlsx'
import { v4 as uuidv4 } from 'uuid'

interface ParsedRecipient {
  id: string
  email: string
  name: string
  customFields: Record<string, string>
  valid: boolean
}

interface UploadedAttachment {
  id: string
  fileName: string
  fileSize: number
  mimeType: string
  s3Key: string
  s3Url: string
}

const STEPS = [
  { id: 1, name: 'Upload Recipients', icon: Upload },
  { id: 2, name: 'Compose Email', icon: FileText },
  { id: 3, name: 'Preview & Send', icon: Eye },
]

export default function NewCampaignPage() {
  const router = useRouter()
  const supabase = createClient()

  // Step state
  const [currentStep, setCurrentStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Step 1: Recipients
  const [file, setFile] = useState<File | null>(null)
  const [recipients, setRecipients] = useState<ParsedRecipient[]>([])
  const [columns, setColumns] = useState<string[]>([])
  const [emailColumn, setEmailColumn] = useState('')
  const [nameColumn, setNameColumn] = useState('')
  const [parsing, setParsing] = useState(false)

  // Step 2: Email Composition
  const [campaignName, setCampaignName] = useState('')
  const [fromName, setFromName] = useState('Bahrain Nights')
  const [subject, setSubject] = useState('')
  const [bodyHtml, setBodyHtml] = useState('')
  const [replyTo, setReplyTo] = useState('')
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([])
  const [uploadingAttachment, setUploadingAttachment] = useState(false)

  // Step 3: Preview & Send
  const [previewIndex, setPreviewIndex] = useState(0)
  const [testEmail, setTestEmail] = useState('')
  const [sendingTest, setSendingTest] = useState(false)
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null)
  const [showConfirmModal, setShowConfirmModal] = useState(false)

  // Refs
  const attachmentInputRef = useRef<HTMLInputElement>(null)

  // Templates
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; subject: string; body_html: string }>>([])
  const [showSaveTemplate, setShowSaveTemplate] = useState(false)
  const [templateName, setTemplateName] = useState('')

  // Parse Excel/CSV file
  const parseFile = useCallback(async (file: File) => {
    setParsing(true)
    try {
      const data = await file.arrayBuffer()
      const workbook = XLSX.read(data)
      const worksheet = workbook.Sheets[workbook.SheetNames[0]]
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { header: 1 })

      if (jsonData.length < 2) {
        throw new Error('File must have at least a header row and one data row')
      }

      // First row is headers
      const headers = (jsonData[0] as string[]).map((h) => String(h).trim())
      setColumns(headers)

      // Auto-detect email and name columns
      const emailColIndex = headers.findIndex((h) =>
        h.toLowerCase().includes('email')
      )
      const nameColIndex = headers.findIndex((h) =>
        h.toLowerCase().includes('name') && !h.toLowerCase().includes('email')
      )

      if (emailColIndex !== -1) setEmailColumn(headers[emailColIndex])
      if (nameColIndex !== -1) setNameColumn(headers[nameColIndex])

      // Parse data rows
      const parsedRecipients: ParsedRecipient[] = []
      for (let i = 1; i < jsonData.length; i++) {
        const row = jsonData[i] as unknown[]
        if (!row || row.length === 0) continue

        const recipientData: Record<string, string> = {}
        headers.forEach((header, index) => {
          recipientData[header] = String(row[index] || '')
        })

        const email = emailColIndex !== -1 ? String(row[emailColIndex] || '').trim() : ''
        const name = nameColIndex !== -1 ? String(row[nameColIndex] || '').trim() : ''

        const customFields: Record<string, string> = {}
        headers.forEach((header) => {
          if (header !== headers[emailColIndex] && header !== headers[nameColIndex]) {
            customFields[header] = recipientData[header]
          }
        })

        parsedRecipients.push({
          id: uuidv4(),
          email,
          name,
          customFields,
          valid: validateEmail(email),
        })
      }

      setRecipients(parsedRecipients)
    } catch (error) {
      console.error('Error parsing file:', error)
      alert('Error parsing file. Please check the format.')
    } finally {
      setParsing(false)
    }
  }, [])

  const handleFileAccepted = useCallback(
    (acceptedFile: File) => {
      setFile(acceptedFile)
      parseFile(acceptedFile)
    },
    [parseFile]
  )

  const handleRemoveFile = () => {
    setFile(null)
    setRecipients([])
    setColumns([])
    setEmailColumn('')
    setNameColumn('')
  }

  const removeRecipient = (id: string) => {
    setRecipients((prev) => prev.filter((r) => r.id !== id))
  }

  // Re-parse with new column mapping
  const applyColumnMapping = useCallback(async () => {
    if (!file || !emailColumn) return
    
    setParsing(true)
    try {
      const data = await file.arrayBuffer()
      const workbook = XLSX.read(data)
      const worksheet = workbook.Sheets[workbook.SheetNames[0]]
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { header: 1 })

      const headers = (jsonData[0] as string[]).map((h) => String(h).trim())
      const emailColIndex = headers.indexOf(emailColumn)
      const nameColIndex = nameColumn ? headers.indexOf(nameColumn) : -1

      const parsedRecipients: ParsedRecipient[] = []
      for (let i = 1; i < jsonData.length; i++) {
        const row = jsonData[i] as unknown[]
        if (!row || row.length === 0) continue

        const email = emailColIndex !== -1 ? String(row[emailColIndex] || '').trim() : ''
        const name = nameColIndex !== -1 ? String(row[nameColIndex] || '').trim() : ''

        const customFields: Record<string, string> = {}
        headers.forEach((header, index) => {
          if (index !== emailColIndex && index !== nameColIndex) {
            customFields[header] = String(row[index] || '')
          }
        })

        parsedRecipients.push({
          id: uuidv4(),
          email,
          name,
          customFields,
          valid: validateEmail(email),
        })
      }

      setRecipients(parsedRecipients)
    } catch (error) {
      console.error('Error applying column mapping:', error)
    } finally {
      setParsing(false)
    }
  }, [file, emailColumn, nameColumn])

  // Handle image upload for editor
  const handleImageUpload = async (file: File): Promise<string> => {
    const campaignId = 'temp-' + Date.now()
    
    const response = await fetch('/api/upload-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campaignId,
        fileName: file.name,
        fileType: file.type,
        folder: 'images',
      }),
    })

    if (!response.ok) throw new Error('Failed to get upload URL')

    const { uploadUrl, publicUrl } = await response.json()

    // Upload to S3
    await fetch(uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type },
    })

    return publicUrl
  }

  // Handle attachment upload
  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return

    setUploadingAttachment(true)
    try {
      for (const file of Array.from(files)) {
        const campaignId = 'temp-' + Date.now()
        
        const response = await fetch('/api/upload-file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            campaignId,
            fileName: file.name,
            fileType: file.type,
            folder: 'attachments',
          }),
        })

        if (!response.ok) throw new Error('Failed to get upload URL')

        const { uploadUrl, fileKey, publicUrl } = await response.json()

        // Upload to S3
        await fetch(uploadUrl, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type },
        })

        setAttachments((prev) => [
          ...prev,
          {
            id: uuidv4(),
            fileName: file.name,
            fileSize: file.size,
            mimeType: file.type,
            s3Key: fileKey,
            s3Url: publicUrl,
          },
        ])
      }
    } catch (error) {
      console.error('Error uploading attachment:', error)
      alert('Error uploading attachment')
    } finally {
      setUploadingAttachment(false)
      // Reset file input so same file can be selected again
      if (attachmentInputRef.current) {
        attachmentInputRef.current.value = ''
      }
    }
  }

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  // Get merge tag options
  const getMergeTagOptions = () => {
    const tags = ['name', 'email']
    const customFieldKeys = new Set<string>()
    recipients.forEach((r) => {
      Object.keys(r.customFields).forEach((key) => customFieldKeys.add(key))
    })
    return [...tags, ...Array.from(customFieldKeys)]
  }

  // Preview email with merge tags replaced
  const getPreviewHtml = () => {
    if (recipients.length === 0) return bodyHtml

    const recipient = recipients[previewIndex]
    let html = bodyHtml

    html = html.replace(/\{\{email\}\}/gi, recipient.email)
    html = html.replace(/\{\{name\}\}/gi, recipient.name || '')

    Object.entries(recipient.customFields).forEach(([key, value]) => {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'gi')
      html = html.replace(regex, value)
    })

    return html
  }

  const getPreviewSubject = () => {
    if (recipients.length === 0) return subject

    const recipient = recipients[previewIndex]
    let subj = subject

    subj = subj.replace(/\{\{email\}\}/gi, recipient.email)
    subj = subj.replace(/\{\{name\}\}/gi, recipient.name || '')

    Object.entries(recipient.customFields).forEach(([key, value]) => {
      const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'gi')
      subj = subj.replace(regex, value)
    })

    return subj
  }

  // Send test email
  const handleSendTest = async () => {
    if (!testEmail || !validateEmail(testEmail)) {
      alert('Please enter a valid email address')
      return
    }

    setSendingTest(true)
    setTestResult(null)

    try {
      const response = await fetch('/api/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: testEmail,
          subject: `[TEST] ${getPreviewSubject()}`,
          bodyHtml: getPreviewHtml(),
          fromName,
          replyTo,
          attachments,
        }),
      })

      const result = await response.json()

      if (result.success) {
        setTestResult({ success: true, message: 'Test email sent successfully!' })
      } else {
        setTestResult({ success: false, message: result.error || 'Failed to send test email' })
      }
    } catch (error) {
      setTestResult({ success: false, message: 'Error sending test email' })
    } finally {
      setSendingTest(false)
    }
  }

  // Save template
  const handleSaveTemplate = async () => {
    if (!templateName.trim()) {
      alert('Please enter a template name')
      return
    }

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const { error } = await supabase.from('templates').insert({
        name: templateName,
        subject,
        body_html: bodyHtml,
        user_id: user.id,
      })

      if (error) throw error

      setShowSaveTemplate(false)
      setTemplateName('')
      alert('Template saved successfully!')
    } catch (error) {
      console.error('Error saving template:', error)
      alert('Error saving template')
    }
  }

  // Load templates
  const loadTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from('templates')
        .select('id, name, subject, body_html')
        .order('created_at', { ascending: false })

      if (error) throw error
      setTemplates(data || [])
    } catch (error) {
      console.error('Error loading templates:', error)
    }
  }

  const handleLoadTemplate = (template: typeof templates[0]) => {
    setSubject(template.subject)
    setBodyHtml(template.body_html)
  }

  // Create and send campaign
  const handleCreateCampaign = async () => {
    setIsSubmitting(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not authenticated')

      const validRecipients = recipients.filter((r) => r.valid)

      // Create campaign
      const { data: campaign, error: campaignError } = await supabase
        .from('campaigns')
        .insert({
          name: campaignName,
          subject,
          from_name: fromName,
          from_email: 'hello@bahrainnights.com',
          reply_to: replyTo || null,
          body_html: bodyHtml,
          status: 'draft',
          total_recipients: validRecipients.length,
          user_id: user.id,
        })
        .select()
        .single()

      if (campaignError) throw campaignError

      // Add recipients
      const recipientInserts = validRecipients.map((r) => ({
        campaign_id: campaign.id,
        email: r.email,
        name: r.name || null,
        custom_fields: r.customFields,
        status: 'pending' as const,
      }))

      const { error: recipientsError } = await supabase
        .from('recipients')
        .insert(recipientInserts)

      if (recipientsError) throw recipientsError

      // Add attachments
      if (attachments.length > 0) {
        const attachmentInserts = attachments.map((a) => ({
          campaign_id: campaign.id,
          file_name: a.fileName,
          s3_key: a.s3Key,
          s3_url: a.s3Url,
          file_size: a.fileSize,
          mime_type: a.mimeType,
        }))

        const { error: attachmentsError } = await supabase
          .from('attachments')
          .insert(attachmentInserts)

        if (attachmentsError) throw attachmentsError
      }

      // Start sending
      const sendResponse = await fetch(`/api/campaigns/${campaign.id}/send`, {
        method: 'POST',
      })

      if (!sendResponse.ok) {
        throw new Error('Failed to start sending')
      }

      router.push(`/campaigns/${campaign.id}`)
    } catch (error) {
      console.error('Error creating campaign:', error)
      alert('Error creating campaign')
    } finally {
      setIsSubmitting(false)
      setShowConfirmModal(false)
    }
  }

  // Validation
  const validRecipientCount = recipients.filter((r) => r.valid).length
  const invalidRecipientCount = recipients.filter((r) => !r.valid).length

  const canProceedToStep2 = validRecipientCount > 0
  const canProceedToStep3 = campaignName.trim() && subject.trim() && bodyHtml.trim()

  return (
    <div className="max-w-5xl mx-auto">
      {/* Progress Steps */}
      <nav className="mb-8">
        <ol className="flex items-center">
          {STEPS.map((step, index) => (
            <li
              key={step.id}
              className={`flex items-center ${index < STEPS.length - 1 ? 'flex-1' : ''}`}
            >
              <div
                className={`flex items-center gap-2 ${
                  currentStep >= step.id ? 'text-blue-600' : 'text-gray-400'
                }`}
              >
                <div
                  className={`flex items-center justify-center w-10 h-10 rounded-full border-2 ${
                    currentStep >= step.id
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-gray-300'
                  }`}
                >
                  <step.icon className="w-5 h-5" />
                </div>
                <span className="hidden sm:inline text-sm font-medium">{step.name}</span>
              </div>
              {index < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-4 ${
                    currentStep > step.id ? 'bg-blue-600' : 'bg-gray-200'
                  }`}
                />
              )}
            </li>
          ))}
        </ol>
      </nav>

      {/* Step 1: Upload Recipients */}
      {currentStep === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Upload Recipients</CardTitle>
            <CardDescription>
              Upload an Excel or CSV file with your recipient list
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <FileDropzone
              onFileAccepted={handleFileAccepted}
              currentFile={file}
              onRemove={handleRemoveFile}
            />

            {parsing && (
              <div className="flex items-center justify-center py-8">
                <Spinner size="lg" />
                <span className="ml-3">Parsing file...</span>
              </div>
            )}

            {recipients.length > 0 && !parsing && (
              <>
                {/* Column Mapping */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-gray-50 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Email Column *
                    </label>
                    <Select
                      value={emailColumn}
                      onChange={(e) => setEmailColumn(e.target.value)}
                    >
                      <option value="">Select column</option>
                      {columns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Name Column
                    </label>
                    <Select
                      value={nameColumn}
                      onChange={(e) => setNameColumn(e.target.value)}
                    >
                      <option value="">Select column (optional)</option>
                      {columns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="md:col-span-2">
                    <Button variant="outline" onClick={applyColumnMapping} disabled={!emailColumn}>
                      Apply Mapping
                    </Button>
                  </div>
                </div>

                {/* Summary */}
                <div className="flex items-center gap-4">
                  <Badge variant="success">{validRecipientCount} valid emails</Badge>
                  {invalidRecipientCount > 0 && (
                    <Badge variant="destructive">{invalidRecipientCount} invalid (skipped)</Badge>
                  )}
                </div>

                {/* Preview Table */}
                <div className="border rounded-lg overflow-hidden">
                  <div className="max-h-96 overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Email</TableHead>
                          <TableHead>Name</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {recipients.slice(0, 10).map((recipient) => (
                          <TableRow key={recipient.id}>
                            <TableCell>{recipient.email}</TableCell>
                            <TableCell>{recipient.name || '-'}</TableCell>
                            <TableCell>
                              <Badge variant={recipient.valid ? 'success' : 'destructive'}>
                                {recipient.valid ? 'Valid' : 'Invalid'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <button
                                onClick={() => removeRecipient(recipient.id)}
                                className="p-1 text-gray-400 hover:text-red-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  {recipients.length > 10 && (
                    <div className="p-2 text-center text-sm text-gray-500 border-t">
                      Showing 10 of {recipients.length} recipients
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 2: Compose Email */}
      {currentStep === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>Compose Email</CardTitle>
            <CardDescription>
              Write your email content with merge tags for personalization
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Campaign Name *
                </label>
                <Input
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g., March Newsletter"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  From Name
                </label>
                <Input
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder="Bahrain Nights"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Subject Line *
                </label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Hi {{name}}, check out our latest events!"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reply-To Email
                </label>
                <Input
                  type="email"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 mb-2">
              <label className="block text-sm font-medium text-gray-700">
                Email Body *
              </label>
              <div className="flex-1" />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  loadTemplates()
                  setShowSaveTemplate(false)
                }}
              >
                Load Template
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSaveTemplate(true)}
              >
                <Save className="h-4 w-4 mr-1" />
                Save as Template
              </Button>
            </div>

            {templates.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {templates.map((template) => (
                  <Button
                    key={template.id}
                    variant="ghost"
                    size="sm"
                    onClick={() => handleLoadTemplate(template)}
                    className="text-xs"
                  >
                    {template.name}
                  </Button>
                ))}
              </div>
            )}

            <TiptapEditor
              content={bodyHtml}
              onChange={setBodyHtml}
              onImageUpload={handleImageUpload}
              mergeTagOptions={getMergeTagOptions()}
            />

            {/* Attachments */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  File Attachments
                </label>
                <span className="text-xs text-gray-500">
                  💡 To embed images in the email body, use the image icon in the toolbar above
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-2">
                Files added here will be attached for recipients to download (PDFs, documents, etc.)
              </p>
              <div className="space-y-2">
                {attachments.map((attachment) => (
                  <div
                    key={attachment.id}
                    className="flex items-center justify-between p-2 bg-gray-50 rounded-md"
                  >
                    <div className="flex items-center gap-2">
                      <Paperclip className="h-4 w-4 text-gray-400" />
                      <span className="text-sm">{attachment.fileName}</span>
                      <span className="text-xs text-gray-500">
                        ({formatFileSize(attachment.fileSize)})
                      </span>
                    </div>
                    <button
                      onClick={() => removeAttachment(attachment.id)}
                      className="p-1 text-gray-400 hover:text-red-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <div>
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    multiple
                    onChange={handleAttachmentUpload}
                    className="hidden"
                    accept="*/*"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={uploadingAttachment}
                    onClick={() => attachmentInputRef.current?.click()}
                  >
                    {uploadingAttachment ? (
                      <>
                        <Spinner size="sm" className="mr-2" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <Paperclip className="h-4 w-4 mr-2" />
                        Add Attachment
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Preview & Send */}
      {currentStep === 3 && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Preview & Send</CardTitle>
              <CardDescription>
                Review your email before sending to {validRecipientCount} recipients
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Summary */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Recipients</p>
                  <p className="text-2xl font-bold">{validRecipientCount}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Attachments</p>
                  <p className="text-2xl font-bold">{attachments.length}</p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">Total Size</p>
                  <p className="text-2xl font-bold">
                    {formatFileSize(attachments.reduce((acc, a) => acc + a.fileSize, 0))}
                  </p>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-500">From</p>
                  <p className="text-lg font-medium truncate">{fromName}</p>
                </div>
              </div>

              {/* Preview selector */}
              {recipients.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">Preview for:</span>
                  <Select
                    value={String(previewIndex)}
                    onChange={(e) => setPreviewIndex(Number(e.target.value))}
                    className="w-64"
                  >
                    {recipients.filter((r) => r.valid).slice(0, 20).map((r, i) => (
                      <option key={r.id} value={i}>
                        {r.name || r.email}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {/* Email Preview */}
              <div className="border rounded-lg overflow-hidden">
                <div className="p-4 bg-gray-50 border-b">
                  <p className="text-sm text-gray-500">Subject:</p>
                  <p className="font-medium">{getPreviewSubject()}</p>
                </div>
                <div className="p-4">
                  <div
                    className="prose max-w-none"
                    dangerouslySetInnerHTML={{ __html: getPreviewHtml() }}
                  />
                </div>
              </div>

              {/* Send Test */}
              <div className="p-4 bg-gray-50 rounded-lg">
                <h3 className="font-medium mb-2">Send Test Email</h3>
                <div className="flex items-center gap-2">
                  <Input
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="test@example.com"
                    className="max-w-xs"
                  />
                  <Button
                    variant="outline"
                    onClick={handleSendTest}
                    disabled={sendingTest}
                  >
                    {sendingTest ? <Spinner size="sm" className="mr-2" /> : null}
                    Send Test
                  </Button>
                </div>
                {testResult && (
                  <div
                    className={`mt-2 text-sm ${
                      testResult.success ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {testResult.message}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between mt-6">
        <Button
          variant="outline"
          onClick={() => setCurrentStep((prev) => prev - 1)}
          disabled={currentStep === 1}
        >
          <ChevronLeft className="h-4 w-4 mr-2" />
          Back
        </Button>

        {currentStep < 3 ? (
          <Button
            onClick={() => setCurrentStep((prev) => prev + 1)}
            disabled={
              (currentStep === 1 && !canProceedToStep2) ||
              (currentStep === 2 && !canProceedToStep3)
            }
          >
            Next
            <ChevronRight className="h-4 w-4 ml-2" />
          </Button>
        ) : (
          <Button onClick={() => setShowConfirmModal(true)}>
            <Send className="h-4 w-4 mr-2" />
            Send Campaign
          </Button>
        )}
      </div>

      {/* Save Template Modal */}
      <Modal
        isOpen={showSaveTemplate}
        onClose={() => setShowSaveTemplate(false)}
        title="Save as Template"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Template Name
            </label>
            <Input
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="e.g., Event Announcement"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowSaveTemplate(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveTemplate}>Save Template</Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Send Modal */}
      <Modal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Send"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-4 bg-yellow-50 rounded-lg">
            <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
            <div>
              <p className="font-medium text-yellow-800">
                You are about to send to {validRecipientCount} recipients
              </p>
              <p className="text-sm text-yellow-700 mt-1">
                This action cannot be undone. Make sure you've tested your email first.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setShowConfirmModal(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleCreateCampaign} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Spinner size="sm" className="mr-2" />
                  Creating...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Now
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
