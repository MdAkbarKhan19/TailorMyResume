// API client for the TailorMyResume backend
import { fetchAuthSession } from 'aws-amplify/auth';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.example.com'

// Debug logging
console.log('API_BASE_URL:', API_BASE_URL);
console.log('NEXT_PUBLIC_API_URL:', process.env.NEXT_PUBLIC_API_URL);

class ApiClient {
  private async getHeaders(): Promise<HeadersInit> {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    }

    // Add authorization header when user is authenticated
    const token = await this.getAuthToken()
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    return headers
  }

  private async getAuthToken(): Promise<string | null> {
    try {
      const session = await fetchAuthSession();
      return session.tokens?.accessToken?.toString() || null;
    } catch (error) {
      console.error('Error getting auth token:', error);
      return null;
    }
  }

  async createTailorJob(data: {
    jdText: string
    fileName: string
    contentType: string
  }): Promise<{ jobId: string; uploadUrl: string }> {
    const headers = await this.getHeaders();
    const url = `${API_BASE_URL}/api/tailor/generate`;
    console.log('Making request to:', url);
    
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }

    return response.json()
  }

  async getJobStatus(jobId: string): Promise<{
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
    errorMessage?: string
  }> {
    const headers = await this.getHeaders();
    const response = await fetch(`${API_BASE_URL}/api/tailor/status/${jobId}`, {
      headers,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }

    return response.json()
  }

  async getJobResult(jobId: string): Promise<{ downloadUrl: string }> {
    const headers = await this.getHeaders();
    const response = await fetch(`${API_BASE_URL}/api/tailor/result/${jobId}`, {
      headers,
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }))
      throw new Error(error.error || `HTTP ${response.status}`)
    }

    return response.json()
  }

  async uploadFile(uploadUrl: string, file: File): Promise<void> {
    const response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type,
      },
      body: file,
    })

    if (!response.ok) {
      throw new Error(`Failed to upload file: HTTP ${response.status}`)
    }
  }

  // Mock data for development/testing
  async getDashboardJobs(): Promise<Array<{
    id: string
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
    jobTitle: string
    company: string
    createdAt: string
    fileName: string
  }>> {
    // This would be replaced with a real API call
    return [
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
  }
}

export const apiClient = new ApiClient()
export default apiClient
