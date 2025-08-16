'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ProtectedRoute } from '@/components/protected-route'
import { FileText, Plus, Clock, CheckCircle, XCircle, Download } from 'lucide-react'

// Mock data - replace with actual API calls
const mockJobs = [
  {
    id: '1',
    status: 'COMPLETED',
    jobTitle: 'Senior Software Engineer',
    company: 'TechCorp',
    createdAt: '2024-08-10T10:30:00Z',
    fileName: 'resume.pdf'
  },
  {
    id: '2',
    status: 'PROCESSING',
    jobTitle: 'Full Stack Developer',
    company: 'StartupXYZ',
    createdAt: '2024-08-11T14:15:00Z',
    fileName: 'my_resume.docx'
  },
  {
    id: '3',
    status: 'FAILED',
    jobTitle: 'Frontend Developer',
    company: 'BigCorp',
    createdAt: '2024-08-12T09:45:00Z',
    fileName: 'resume_v2.pdf'
  }
]

const StatusBadge = ({ status }: { status: string }) => {
  const statusConfig = {
    PENDING: { color: 'bg-yellow-100 text-yellow-800', icon: Clock },
    PROCESSING: { color: 'bg-blue-100 text-blue-800', icon: Clock },
    COMPLETED: { color: 'bg-green-100 text-green-800', icon: CheckCircle },
    FAILED: { color: 'bg-red-100 text-red-800', icon: XCircle }
  }
  
  const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.PENDING
  const Icon = config.icon

  return (
    <Badge className={`${config.color} flex items-center gap-1`}>
      <Icon className="w-3 h-3" />
      {status}
    </Badge>
  )
}

export default function DashboardPage() {
  const [jobs, setJobs] = useState(mockJobs)

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  return (
    <ProtectedRoute>
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-2">Manage your tailored resumes and track progress</p>
          </div>
          <Button asChild>
            <Link href="/tailor" className="flex items-center gap-2">
              <Plus className="w-4 h-4" />
            New Resume
          </Link>
        </Button>
      </div>

      {jobs.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <FileText className="w-16 h-16 mx-auto text-gray-400 mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No resumes yet</h3>
            <p className="text-gray-600 mb-6">
              Get started by tailoring your first resume to a job description
            </p>
            <Button asChild>
              <Link href="/tailor">Create Your First Resume</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6">
          {jobs.map((job) => (
            <Card key={job.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg">{job.jobTitle}</CardTitle>
                    <CardDescription className="mt-1">
                      {job.company} • {job.fileName}
                    </CardDescription>
                  </div>
                  <StatusBadge status={job.status} />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">
                    Created {formatDate(job.createdAt)}
                  </span>
                  <div className="flex gap-2">
                    {job.status === 'PROCESSING' && (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/tailor/status/${job.id}`}>
                          View Status
                        </Link>
                      </Button>
                    )}
                    {job.status === 'COMPLETED' && (
                      <Button size="sm" className="flex items-center gap-2">
                        <Download className="w-4 h-4" />
                        Download
                      </Button>
                    )}
                    {job.status === 'FAILED' && (
                      <Button variant="outline" size="sm">
                        Retry
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      </div>
    </ProtectedRoute>
  )
}
