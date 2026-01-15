'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

interface Interview {
  id: string
  status: string
  createdAt: string
}

interface Job {
  id: string
  title: string
  description: string | null
  createdAt: string
  interviews: Interview[]
  _count: { interviews: number }
}

export default function DashboardPage() {
  const router = useRouter()
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newJobTitle, setNewJobTitle] = useState('')
  const [newJobDescription, setNewJobDescription] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    fetchJobs()
  }, [])

  async function fetchJobs() {
    try {
      const res = await fetch('/api/jobs')
      if (res.status === 401) {
        router.push('/login')
        return
      }
      const data = await res.json()
      setJobs(data.jobs || [])
    } catch (error) {
      console.error('Failed to fetch jobs:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateJob(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)

    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newJobTitle,
          description: newJobDescription || null,
        }),
      })

      if (res.ok) {
        setNewJobTitle('')
        setNewJobDescription('')
        setShowCreateModal(false)
        fetchJobs()
      }
    } catch (error) {
      console.error('Failed to create job:', error)
    } finally {
      setCreating(false)
    }
  }

  async function handleStartInterview(jobId: string) {
    try {
      const res = await fetch('/api/interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId }),
      })

      if (res.ok) {
        const data = await res.json()
        router.push(`/interview/${data.interview.id}`)
      }
    } catch (error) {
      console.error('Failed to start interview:', error)
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
  }

  function getStatusBadgeClass(status: string) {
    const styles: Record<string, string> = {
      PENDING: 'badge-pending',
      LIVE: 'badge-live',
      COMPLETED: 'badge-completed',
      EVALUATED: 'badge-evaluated',
      FAILED: 'badge-failed',
    }
    return styles[status] || 'badge-completed'
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-surface-500 font-medium">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-surface-50">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-surface-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-brand-600 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h1 className="text-lg font-semibold text-surface-900">AI Interview System</h1>
          </div>
          <button onClick={handleLogout} className="btn-ghost text-sm">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold text-surface-900">Your Jobs</h2>
            <p className="text-surface-500 mt-1">Manage your interview positions</p>
          </div>
          <button onClick={() => setShowCreateModal(true)} className="btn-primary">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create Job
          </button>
        </div>

        {jobs.length === 0 ? (
          <div className="card p-12 text-center animate-fade-in">
            <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <svg className="w-8 h-8 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 13.255A23.193 23.193 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-surface-900 mb-2">No jobs yet</h3>
            <p className="text-surface-500 mb-6 max-w-sm mx-auto">Create your first job to get started with AI-powered interviews.</p>
            <button onClick={() => setShowCreateModal(true)} className="btn-primary">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create Job
            </button>
          </div>
        ) : (
          <div className="grid gap-4 animate-fade-in">
            {jobs.map((job, index) => (
              <div
                key={job.id}
                className="card-elevated p-6"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-semibold text-surface-900 truncate">{job.title}</h3>
                    {job.description && (
                      <p className="text-surface-500 text-sm mt-1 line-clamp-2">{job.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleStartInterview(job.id)}
                    className="btn-success flex-shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Start Interview
                  </button>
                </div>

                {job.interviews.length > 0 && (
                  <div className="pt-4 border-t border-surface-100">
                    <p className="text-sm text-surface-500 mb-3">
                      {job._count.interviews} interview{job._count.interviews !== 1 ? 's' : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {job.interviews.map((interview) => (
                        <Link
                          key={interview.id}
                          href={
                            interview.status === 'EVALUATED'
                              ? `/evaluation/${interview.id}`
                              : interview.status === 'LIVE' || interview.status === 'PENDING'
                                ? `/interview/${interview.id}`
                                : '#'
                          }
                          className={`badge ${getStatusBadgeClass(interview.status)} hover:opacity-80 transition-opacity`}
                        >
                          <span className="capitalize">{interview.status.toLowerCase()}</span>
                          <span className="text-surface-400">
                            {new Date(interview.createdAt).toLocaleDateString()}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-surface-900/60 backdrop-blur-sm"
            onClick={() => setShowCreateModal(false)}
          />
          <div className="card relative w-full max-w-md p-6 animate-scale-in">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-surface-900">Create New Job</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-100 transition-colors"
              >
                <svg className="w-5 h-5 text-surface-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleCreateJob} className="space-y-5">
              <div>
                <label htmlFor="title" className="input-label">
                  Job Title
                </label>
                <input
                  id="title"
                  type="text"
                  value={newJobTitle}
                  onChange={(e) => setNewJobTitle(e.target.value)}
                  className="input-field"
                  placeholder="e.g., Senior Software Engineer"
                  required
                />
              </div>
              <div>
                <label htmlFor="description" className="input-label">
                  Description <span className="text-surface-400 font-normal">(optional)</span>
                </label>
                <textarea
                  id="description"
                  value={newJobDescription}
                  onChange={(e) => setNewJobDescription(e.target.value)}
                  className="input-field resize-none"
                  rows={3}
                  placeholder="Describe the role and key requirements..."
                />
              </div>
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-ghost"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn-primary">
                  {creating ? (
                    <span className="flex items-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Creating...
                    </span>
                  ) : (
                    'Create Job'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
