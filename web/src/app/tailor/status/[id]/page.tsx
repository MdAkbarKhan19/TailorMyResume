'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle, Clock, XCircle, Download, ArrowLeft, RefreshCw } from 'lucide-react'
import { apiClient } from '@/lib/api'

type JobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

interface StatusResponse {
  status: JobStatus
  errorMessage?: string
}

interface ResultResponse {
  downloadUrl: string
}

export default function StatusPage() {
  const params = useParams()
  const router = useRouter()
  const jobId = params.id as string
  
  const [status, setStatus] = useState<JobStatus>('PENDING')
  const [error, setError] = useState('')
  const [downloadUrl, setDownloadUrl] = useState('')
  const [isPolling, setIsPolling] = useState(true)

  // Poll for status updates
  useEffect(() => {
    if (!jobId || !isPolling) return

    const pollStatus = async () => {
      try {
        const data = await apiClient.getJobStatus(jobId)
        setStatus(data.status)

        if (data.status === 'COMPLETED') {
          setIsPolling(false)
          // Fetch download URL
          await fetchDownloadUrl()
        } else if (data.status === 'FAILED') {
          setIsPolling(false)
          setError(data.errorMessage || 'Processing failed')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch status')
        setIsPolling(false)
      }
    }

    const interval = setInterval(pollStatus, 3000) // Poll every 3 seconds
    pollStatus() // Initial call

    return () => clearInterval(interval)
  }, [jobId, isPolling])

  const fetchDownloadUrl = async () => {
    try {
      const data = await apiClient.getJobResult(jobId)
      setDownloadUrl(data.downloadUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get download URL')
    }
  }

  const handleDownload = () => {
    if (downloadUrl) {
      window.open(downloadUrl, '_blank')
    }
  }

  const getStatusIcon = () => {
    switch (status) {
      case 'PENDING':
      case 'PROCESSING':
        return <Clock className="w-8 h-8 text-blue-600 animate-pulse" />
      case 'COMPLETED':
        return <CheckCircle className="w-8 h-8 text-green-600" />
      case 'FAILED':
        return <XCircle className="w-8 h-8 text-red-600" />
      default:
        return <Clock className="w-8 h-8 text-gray-400" />
    }
  }

  const getStatusMessage = () => {
    switch (status) {
      case 'PENDING':
        return 'Your resume is in the queue...'
      case 'PROCESSING':
        return 'AI is analyzing and tailoring your resume...'
      case 'COMPLETED':
        return 'Your tailored resume is ready!'
      case 'FAILED':
        return 'Something went wrong while processing your resume.'
      default:
        return 'Checking status...'
    }
  }

  const getProgressSteps = () => {
    const steps = [
      { label: 'Parsing Document', completed: ['PROCESSING', 'COMPLETED'].includes(status) },
      { label: 'Extracting Information', completed: ['PROCESSING', 'COMPLETED'].includes(status) },
      { label: 'Generating Resume', completed: ['PROCESSING', 'COMPLETED'].includes(status) },
      { label: 'Finalizing', completed: status === 'COMPLETED' },
    ]

    return steps
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="mb-6">
        <Link 
          href="/dashboard" 
          className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-700 text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-8">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            {getStatusIcon()}
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Resume Processing Status
          </h1>
          <p className="text-gray-600">Job ID: {jobId}</p>
        </div>

        <div className="text-center mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-2">
            {getStatusMessage()}
          </h2>
          {status === 'PROCESSING' && (
            <p className="text-sm text-gray-500">
              This usually takes 1-3 minutes. You can safely close this page and return later.
            </p>
          )}
        </div>

        {/* Progress Steps */}
        {status === 'PROCESSING' && (
          <div className="mb-8">
            <h3 className="text-sm font-medium text-gray-700 mb-4">Processing Steps:</h3>
            <div className="space-y-3">
              {getProgressSteps().map((step, index) => (
                <div key={index} className="flex items-center gap-3">
                  <div className={`w-4 h-4 rounded-full ${
                    step.completed 
                      ? 'bg-green-500' 
                      : index === 0 && status === 'PROCESSING'
                        ? 'bg-blue-500 animate-pulse'
                        : 'bg-gray-200'
                  }`}></div>
                  <span className={`text-sm ${
                    step.completed ? 'text-green-700' : 'text-gray-500'
                  }`}>
                    {step.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md">
            <div className="flex items-center gap-2 text-red-600">
              <XCircle className="w-5 h-5" />
              <span className="font-medium">Error</span>
            </div>
            <p className="text-red-600 text-sm mt-1">{error}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-center gap-4">
          {status === 'COMPLETED' && downloadUrl && (
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 bg-green-600 text-white px-6 py-3 rounded-md hover:bg-green-700 font-medium"
            >
              <Download className="w-5 h-5" />
              Download Tailored Resume
            </button>
          )}

          {status === 'FAILED' && (
            <button
              onClick={() => router.push('/tailor')}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-md hover:bg-blue-700 font-medium"
            >
              <RefreshCw className="w-5 h-5" />
              Try Again
            </button>
          )}

          {(status === 'PENDING' || status === 'PROCESSING') && (
            <button
              onClick={() => {
                setIsPolling(true)
                setError('')
              }}
              disabled={isPolling}
              className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-md hover:bg-blue-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-5 h-5 ${isPolling ? 'animate-spin' : ''}`} />
              {isPolling ? 'Checking...' : 'Refresh Status'}
            </button>
          )}
        </div>

        {/* Tips */}
        <div className="mt-8 p-4 bg-blue-50 border border-blue-200 rounded-md">
          <h4 className="font-medium text-blue-900 mb-2">💡 Pro Tips</h4>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• Review the tailored resume carefully before applying</li>
            <li>• Check that all dates and company names are accurate</li>
            <li>• Consider customizing the summary section further</li>
            <li>• Save a copy for future applications to similar roles</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
