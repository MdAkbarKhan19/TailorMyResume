'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Upload, FileText, ArrowRight, AlertCircle } from 'lucide-react'
import { ProtectedRoute } from '@/components/protected-route'
import { apiClient } from '@/lib/api'

export default function TailorPage() {
  const [step, setStep] = useState(1)
  const [jobDescription, setJobDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) {
      // Validate file type
      const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
      if (!allowedTypes.includes(selectedFile.type)) {
        setError('Please upload a PDF or Word document (.pdf, .docx)')
        return
      }
      
      // Validate file size (5MB limit)
      if (selectedFile.size > 5 * 1024 * 1024) {
        setError('File size must be less than 5MB')
        return
      }
      
      setFile(selectedFile)
      setError('')
    }
  }

  const handleSubmit = async () => {
    if (!jobDescription.trim()) {
      setError('Please enter a job description')
      return
    }
    
    if (!file) {
      setError('Please select a resume file')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      // Step 1: Create tailor job and get upload URL
      const { jobId, uploadUrl } = await apiClient.createTailorJob({
        jdText: jobDescription,
        fileName: file.name,
        contentType: file.type,
      });

      // Step 2: Upload file to S3
      const uploadResponse = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type,
        },
        body: file,
      })

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file')
      }

      // Step 3: Redirect to status page
      router.push(`/tailor/status/${jobId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <ProtectedRoute>
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Tailor Your Resume</h1>
          <p className="text-gray-600">
            Upload your resume and job description to create a perfectly tailored version
          </p>
      </div>

      {/* Progress Steps */}
      <div className="flex items-center justify-center mb-8">
        <div className="flex items-center space-x-4">
          <div className={`flex items-center justify-center w-8 h-8 rounded-full ${
            step >= 1 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
          }`}>
            1
          </div>
          <div className={`w-16 h-0.5 ${step >= 2 ? 'bg-blue-600' : 'bg-gray-200'}`}></div>
          <div className={`flex items-center justify-center w-8 h-8 rounded-full ${
            step >= 2 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
          }`}>
            2
          </div>
          <div className={`w-16 h-0.5 ${step >= 3 ? 'bg-blue-600' : 'bg-gray-200'}`}></div>
          <div className={`flex items-center justify-center w-8 h-8 rounded-full ${
            step >= 3 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-600'
          }`}>
            3
          </div>
        </div>
      </div>

      {/* Step 1: Job Description */}
      {step === 1 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <h2 className="text-xl font-semibold mb-4">Step 1: Job Description</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="jobDescription" className="block text-sm font-medium text-gray-700 mb-2">
                Paste the job description here
              </label>
              <textarea
                id="jobDescription"
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the complete job description including requirements, responsibilities, and qualifications..."
                className="w-full h-64 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                maxLength={20000}
              />
              <div className="text-sm text-gray-500 mt-1">
                {jobDescription.length}/20,000 characters
                {jobDescription.length < 100 && (
                  <span className="text-amber-600 ml-2">
                    • Job description should be at least 100 characters
                  </span>
                )}
              </div>
            </div>
            
            {error && (
              <div className="flex items-center gap-2 text-red-600 text-sm">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}
            
            <div className="flex justify-end">
              <button
                onClick={() => {
                  if (jobDescription.length >= 100) {
                    setStep(2)
                    setError('')
                  } else {
                    setError('Job description must be at least 100 characters')
                  }
                }}
                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={jobDescription.length < 100}
              >
                Next Step
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: File Upload */}
      {step === 2 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <h2 className="text-xl font-semibold mb-4">Step 2: Upload Resume</h2>
          <div className="space-y-4">
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-400 transition-colors">
              <input
                type="file"
                accept=".pdf,.docx"
                onChange={handleFileChange}
                className="hidden"
                id="fileInput"
              />
              <label htmlFor="fileInput" className="cursor-pointer">
                {file ? (
                  <div className="flex items-center justify-center gap-2 text-green-600">
                    <FileText className="w-8 h-8" />
                    <div>
                      <p className="text-lg font-medium">{file.name}</p>
                      <p className="text-sm text-gray-500">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="text-gray-600">
                    <Upload className="w-12 h-12 mx-auto mb-4" />
                    <p className="text-lg font-medium mb-2">Click to upload your resume</p>
                    <p className="text-sm">Support for PDF and Word documents (.pdf, .docx)</p>
                    <p className="text-sm text-gray-400">Maximum file size: 5MB</p>
                  </div>
                )}
              </label>
            </div>
            
            {error && (
              <div className="flex items-center gap-2 text-red-600 text-sm">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}
            
            <div className="flex justify-between">
              <button
                onClick={() => setStep(1)}
                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                Back
              </button>
              <button
                onClick={() => {
                  if (file) {
                    setStep(3)
                    setError('')
                  } else {
                    setError('Please select a resume file')
                  }
                }}
                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!file}
              >
                Next Step
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step 3: Review and Generate */}
      {step === 3 && (
        <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
          <h2 className="text-xl font-semibold mb-4">Step 3: Review and Generate</h2>
          <div className="space-y-6">
            <div>
              <h3 className="font-medium text-gray-900 mb-2">Job Description</h3>
              <div className="bg-gray-50 rounded-md p-4 max-h-32 overflow-y-auto">
                <p className="text-sm text-gray-700">
                  {jobDescription.substring(0, 300)}
                  {jobDescription.length > 300 && '...'}
                </p>
              </div>
            </div>
            
            <div>
              <h3 className="font-medium text-gray-900 mb-2">Resume File</h3>
              <div className="flex items-center gap-2 text-gray-700">
                <FileText className="w-5 h-5" />
                <span>{file?.name}</span>
                <span className="text-sm text-gray-500">
                  ({file && (file.size / 1024 / 1024).toFixed(2)} MB)
                </span>
              </div>
            </div>
            
            {error && (
              <div className="flex items-center gap-2 text-red-600 text-sm">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}
            
            <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
              <h4 className="font-medium text-blue-900 mb-2">What happens next?</h4>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>• AI will analyze your resume and the job description</li>
                <li>• Your experience will be rewritten using STAR methodology</li>
                <li>• Relevant keywords will be naturally integrated</li>
                <li>• A new tailored resume will be generated in Word format</li>
              </ul>
            </div>
            
            <div className="flex justify-between">
              <button
                onClick={() => setStep(2)}
                className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                disabled={isLoading}
              >
                Back
              </button>
              <button
                onClick={handleSubmit}
                className="flex items-center gap-2 bg-blue-600 text-white px-8 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Processing...
                  </>
                ) : (
                  <>
                    Generate Tailored Resume
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </ProtectedRoute>
  )
}
