'use client';

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { UserMenu } from '@/components/user-menu'
import { AuthForm } from '@/components/auth-form'
import { useAuth } from '@/lib/auth-context'
import { CheckCircle, FileText, Zap, Target, Users, Star } from 'lucide-react'

export default function HomePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // If user is not authenticated, show auth form
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
        {/* Header */}
        <header className="px-4 lg:px-6 h-14 flex items-center border-b bg-white/80 backdrop-blur-sm">
          <Link className="flex items-center justify-center" href="/">
            <FileText className="h-6 w-6 text-blue-600" />
            <span className="ml-2 text-xl font-bold text-gray-900">TailorMyResume</span>
          </Link>
        </header>

        {/* Auth Section */}
        <div className="flex items-center justify-center min-h-[calc(100vh-3.5rem)] px-4">
          <div className="w-full max-w-md">
            <div className="text-center mb-8">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Welcome to TailorMyResume
              </h1>
              <p className="text-gray-600">
                Sign in or create an account to start tailoring your resume with AI
              </p>
            </div>
            <AuthForm />
          </div>
        </div>
      </div>
    );
  }

  // If user is authenticated, show the main landing page
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="px-4 lg:px-6 h-14 flex items-center border-b bg-white/80 backdrop-blur-sm">
        <Link className="flex items-center justify-center" href="/">
          <FileText className="h-6 w-6 text-blue-600" />
          <span className="ml-2 text-xl font-bold text-gray-900">TailorMyResume</span>
        </Link>
        <nav className="ml-auto flex gap-4 sm:gap-6 items-center">
          <Link
            className="text-sm font-medium hover:text-blue-600 transition-colors"
            href="/dashboard"
          >
            Dashboard
          </Link>
          <Link
            className="text-sm font-medium hover:text-blue-600 transition-colors"
            href="/tailor"
          >
            Tailor Resume
          </Link>
          <UserMenu />
        </nav>
      </header>

      {/* Hero Section */}
      <section className="w-full py-12 md:py-24 lg:py-32">
        <div className="container px-4 md:px-6 mx-auto">
          <div className="flex flex-col items-center space-y-4 text-center">
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl lg:text-6xl/none">
                Transform Your Resume with{' '}
                <span className="text-blue-600">AI-Powered Tailoring</span>
              </h1>
              <p className="mx-auto max-w-[700px] text-gray-500 md:text-xl">
                Upload your resume and job description. Our AI will perfectly tailor your resume to match the role, 
                highlighting relevant skills and optimizing keywords for ATS systems.
              </p>
            </div>
            <div className="space-x-4">
              <Button asChild size="lg" className="h-12 px-8">
                <Link href="/tailor">Get Started Free</Link>
              </Button>
              <Button variant="outline" size="lg" className="h-12 px-8">
                <Link href="/dashboard">View Examples</Link>
              </Button>
            </div>
            <div className="flex items-center space-x-2 text-sm text-gray-500">
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>No credit card required</span>
              <CheckCircle className="h-4 w-4 text-green-500" />
              <span>Results in under 30 seconds</span>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="w-full py-12 md:py-24 lg:py-32 bg-white">
        <div className="container px-4 md:px-6 mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
              Why Choose TailorMyResume?
            </h2>
            <p className="mx-auto max-w-[600px] text-gray-500 md:text-lg mt-4">
              Powered by advanced AI technology to give you the competitive edge in your job search.
            </p>
          </div>
          <div className="grid gap-6 lg:grid-cols-3 lg:gap-12">
            <Card>
              <CardHeader>
                <Zap className="h-10 w-10 text-blue-600 mb-2" />
                <CardTitle>Lightning Fast</CardTitle>
                <CardDescription>
                  Get your tailored resume in under 30 seconds. No more hours spent rewriting bullets.
                </CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <Target className="h-10 w-10 text-blue-600 mb-2" />
                <CardTitle>ATS Optimized</CardTitle>
                <CardDescription>
                  Keywords strategically placed to pass Applicant Tracking Systems and reach human recruiters.
                </CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <Star className="h-10 w-10 text-blue-600 mb-2" />
                <CardTitle>STAR Method</CardTitle>
                <CardDescription>
                  Bullet points rewritten using the proven STAR method for maximum impact and results.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="w-full py-12 md:py-24 lg:py-32 bg-gray-50">
        <div className="container px-4 md:px-6 mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
              How It Works
            </h2>
            <p className="mx-auto max-w-[600px] text-gray-500 md:text-lg mt-4">
              Three simple steps to your perfect resume
            </p>
          </div>
          <div className="grid gap-6 lg:grid-cols-3 lg:gap-12">
            <div className="flex flex-col items-center text-center">
              <div className="bg-blue-600 text-white rounded-full w-12 h-12 flex items-center justify-center text-lg font-bold mb-4">
                1
              </div>
              <h3 className="text-xl font-bold mb-2">Upload & Paste</h3>
              <p className="text-gray-500">
                Upload your current resume (PDF/DOCX) and paste the job description you're targeting.
              </p>
            </div>
            <div className="flex flex-col items-center text-center">
              <div className="bg-blue-600 text-white rounded-full w-12 h-12 flex items-center justify-center text-lg font-bold mb-4">
                2
              </div>
              <h3 className="text-xl font-bold mb-2">AI Analysis</h3>
              <p className="text-gray-500">
                Our AI analyzes both documents and identifies key skills, requirements, and optimization opportunities.
              </p>
            </div>
            <div className="flex flex-col items-center text-center">
              <div className="bg-blue-600 text-white rounded-full w-12 h-12 flex items-center justify-center text-lg font-bold mb-4">
                3
              </div>
              <h3 className="text-xl font-bold mb-2">Download Result</h3>
              <p className="text-gray-500">
                Download your perfectly tailored resume in professional DOCX format, ready to submit.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="w-full py-12 md:py-24 lg:py-32 bg-blue-600 text-white">
        <div className="container px-4 md:px-6 mx-auto">
          <div className="grid gap-6 lg:grid-cols-3 lg:gap-12 text-center">
            <div>
              <div className="text-4xl font-bold">10,000+</div>
              <div className="text-blue-100">Resumes Tailored</div>
            </div>
            <div>
              <div className="text-4xl font-bold">85%</div>
              <div className="text-blue-100">More Interview Calls</div>
            </div>
            <div>
              <div className="text-4xl font-bold">30s</div>
              <div className="text-blue-100">Average Processing Time</div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="w-full py-12 md:py-24 lg:py-32">
        <div className="container px-4 md:px-6 mx-auto">
          <div className="flex flex-col items-center space-y-4 text-center">
            <div className="space-y-2">
              <h2 className="text-3xl font-bold tracking-tighter sm:text-4xl md:text-5xl">
                Ready to Land Your Dream Job?
              </h2>
              <p className="mx-auto max-w-[600px] text-gray-500 md:text-xl">
                Join thousands of professionals who've boosted their job search success with AI-tailored resumes.
              </p>
            </div>
            <div className="space-x-4">
              <Button asChild size="lg" className="h-12 px-8">
                <Link href="/tailor">Tailor My Resume Now</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="flex flex-col gap-2 sm:flex-row py-6 w-full shrink-0 items-center px-4 md:px-6 border-t bg-gray-50">
        <p className="text-xs text-gray-500">
          © 2025 TailorMyResume. All rights reserved.
        </p>
        <nav className="sm:ml-auto flex gap-4 sm:gap-6">
          <Link className="text-xs hover:underline underline-offset-4" href="#">
            Privacy Policy
          </Link>
          <Link className="text-xs hover:underline underline-offset-4" href="#">
            Terms of Service
          </Link>
          <Link className="text-xs hover:underline underline-offset-4" href="#">
            Contact
          </Link>
        </nav>
      </footer>
    </div>
  );
}
