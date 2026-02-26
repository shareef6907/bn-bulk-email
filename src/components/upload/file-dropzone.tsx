'use client'

import { useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Upload, FileSpreadsheet, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface FileDropzoneProps {
  onFileAccepted: (file: File) => void
  accept?: Record<string, string[]>
  maxSize?: number
  currentFile?: File | null
  onRemove?: () => void
  className?: string
  disabled?: boolean
}

export function FileDropzone({
  onFileAccepted,
  accept = {
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
    'application/vnd.ms-excel': ['.xls'],
    'text/csv': ['.csv'],
  },
  maxSize = 10 * 1024 * 1024, // 10MB
  currentFile,
  onRemove,
  className,
  disabled = false,
}: FileDropzoneProps) {
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        onFileAccepted(acceptedFiles[0])
      }
    },
    [onFileAccepted]
  )

  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    onDrop,
    accept,
    maxSize,
    multiple: false,
    disabled,
  })

  if (currentFile) {
    return (
      <div className={cn('border border-gray-300 rounded-lg p-4', className)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-8 w-8 text-green-600" />
            <div>
              <p className="font-medium">{currentFile.name}</p>
              <p className="text-sm text-gray-500">
                {(currentFile.size / 1024).toFixed(1)} KB
              </p>
            </div>
          </div>
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <X className="h-5 w-5 text-gray-500" />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className={className}>
      <div
        {...getRootProps()}
        className={cn(
          'border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
          isDragActive
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 hover:border-gray-400',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        <input {...getInputProps()} />
        <Upload className="mx-auto h-12 w-12 text-gray-400" />
        <p className="mt-4 text-sm text-gray-600">
          {isDragActive
            ? 'Drop your file here...'
            : 'Drag & drop your Excel or CSV file here, or click to browse'}
        </p>
        <p className="mt-2 text-xs text-gray-500">
          Supported formats: .xlsx, .xls, .csv (max 10MB)
        </p>
      </div>
      {fileRejections.length > 0 && (
        <p className="mt-2 text-sm text-red-600">
          {fileRejections[0].errors[0].message}
        </p>
      )}
    </div>
  )
}
