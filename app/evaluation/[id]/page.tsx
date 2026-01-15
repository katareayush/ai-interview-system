'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'

interface Evaluation {
  overallScore: number
  summary: string
  questionScores: Array<{
    questionNumber: number
    score: number
    feedback: string
  }>
  strengths: string[]
  improvements: string[]
}

interface Interview {
  id: string
  status: string
  transcript: Array<{ role: string; text: string }>
  evaluation: Evaluation | null
  mediaUrl: string | null
  job: {
    title: string
  }
  createdAt: string
}

export default function EvaluationPage() {
  const router = useRouter()
  const params = useParams()
  const interviewId = params.id as string

  const [interview, setInterview] = useState<Interview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function fetchInterview() {
      try {
        const res = await fetch(`/api/interviews/${interviewId}`)
        if (res.status === 401) {
          router.push('/login')
          return
        }
        if (!res.ok) {
          setError('Interview not found')
          return
        }
        const data = await res.json()
        setInterview(data.interview)
      } catch {
        setError('Failed to load interview')
      } finally {
        setLoading(false)
      }
    }
    fetchInterview()

    const interval = setInterval(async () => {
      const res = await fetch(`/api/interviews/${interviewId}`)
      if (res.ok) {
        const data = await res.json()
        setInterview(data.interview)
        if (data.interview.status === 'EVALUATED') {
          clearInterval(interval)
        }
      }
    }, 5000)

    return () => clearInterval(interval)
  }, [interviewId, router])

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

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="text-center card p-8 max-w-md">
          <div className="w-12 h-12 bg-error-100 rounded-xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-6 h-6 text-error-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-error-600 font-medium mb-4">{error}</p>
          <Link href="/dashboard" className="btn-primary">
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const isProcessing = interview?.status === 'COMPLETED' && !interview?.evaluation

  function getScoreColor(score: number) {
    if (score >= 8) return 'text-success-600'
    if (score >= 6) return 'text-brand-600'
    if (score >= 4) return 'text-warning-600'
    return 'text-error-600'
  }

  function getScoreBackground(score: number) {
    if (score >= 8) return 'bg-success-50 border-success-100'
    if (score >= 6) return 'bg-brand-50 border-brand-100'
    if (score >= 4) return 'bg-warning-50 border-warning-100'
    return 'bg-error-50 border-error-100'
  }

  return (
    <div className="min-h-screen bg-surface-50">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-surface-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="font-semibold text-surface-900">{interview?.job.title}</h1>
            <p className="text-sm text-surface-500">
              Interview from {interview ? new Date(interview.createdAt).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              }) : ''}
            </p>
          </div>
          <Link href="/dashboard" className="btn-ghost text-sm">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isProcessing ? (
          <div className="card p-12 text-center animate-fade-in">
            <div className="w-16 h-16 mx-auto mb-6 relative">
              <div className="w-16 h-16 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-8 h-8 bg-brand-100 rounded-full" />
              </div>
            </div>
            <h2 className="text-xl font-semibold text-surface-900 mb-2">Processing Your Interview</h2>
            <p className="text-surface-500 max-w-sm mx-auto">
              We&apos;re analyzing your responses. This usually takes 1-2 minutes.
            </p>
          </div>
        ) : interview?.evaluation ? (
          <div className="space-y-6 animate-fade-in">
            <div className="card p-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div>
                  <p className="text-sm font-medium text-surface-500 mb-1">Overall Score</p>
                  <h2 className="text-xl font-semibold text-surface-900">Interview Performance</h2>
                </div>
                <div className={`flex items-center justify-center w-24 h-24 rounded-2xl border-2 ${getScoreBackground(interview.evaluation.overallScore)}`}>
                  <div className="text-center">
                    <span className={`text-3xl font-bold ${getScoreColor(interview.evaluation.overallScore)}`}>
                      {interview.evaluation.overallScore}
                    </span>
                    <span className="text-surface-400 text-lg">/10</span>
                  </div>
                </div>
              </div>
              <p className="mt-6 text-surface-600 leading-relaxed">{interview.evaluation.summary}</p>
            </div>

            <div className="card p-8">
              <h2 className="text-lg font-semibold text-surface-900 mb-6">Question Breakdown</h2>
              <div className="space-y-6">
                {interview.evaluation.questionScores.map((qs, index) => (
                  <div
                    key={qs.questionNumber}
                    className={`${index !== interview.evaluation!.questionScores.length - 1 ? 'pb-6 border-b border-surface-100' : ''}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-medium text-surface-900">Question {qs.questionNumber}</span>
                      <span className={`font-semibold ${getScoreColor(qs.score)}`}>{qs.score}/10</span>
                    </div>
                    <div className="h-2 bg-surface-100 rounded-full overflow-hidden mb-3">
                      <div
                        className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-700"
                        style={{ width: `${qs.score * 10}%` }}
                      />
                    </div>
                    <p className="text-sm text-surface-600">{qs.feedback}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="card p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-success-100 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-success-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="font-semibold text-surface-900">Strengths</h3>
                </div>
                <ul className="space-y-3">
                  {interview.evaluation.strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <span className="w-5 h-5 bg-success-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="w-1.5 h-1.5 bg-success-500 rounded-full" />
                      </span>
                      <span className="text-surface-600">{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-warning-100 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-warning-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                  </div>
                  <h3 className="font-semibold text-surface-900">Areas for Improvement</h3>
                </div>
                <ul className="space-y-3">
                  {interview.evaluation.improvements.map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <span className="w-5 h-5 bg-warning-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                        <span className="w-1.5 h-1.5 bg-warning-500 rounded-full" />
                      </span>
                      <span className="text-surface-600">{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {interview.mediaUrl && (
              <div className="card p-6">
                <h2 className="text-lg font-semibold text-surface-900 mb-4">Recording</h2>
                <video
                  src={interview.mediaUrl}
                  controls
                  className="w-full rounded-xl bg-surface-900"
                />
              </div>
            )}

            {interview.transcript && interview.transcript.length > 0 && (
              <div className="card p-6">
                <h2 className="text-lg font-semibold text-surface-900 mb-4">Transcript</h2>
                <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                  {interview.transcript.map((item, i) => (
                    <div
                      key={i}
                      className={`p-4 rounded-xl ${item.role === 'user'
                          ? 'bg-brand-50 border border-brand-100'
                          : 'bg-surface-50 border border-surface-100'
                        }`}
                    >
                      <p className={`text-xs font-medium mb-1.5 ${item.role === 'user' ? 'text-brand-600' : 'text-surface-500'
                        }`}>
                        {item.role === 'user' ? 'You' : 'AI Interviewer'}
                      </p>
                      <p className="text-sm text-surface-700">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="card p-12 text-center animate-fade-in">
            <div className="w-16 h-16 bg-surface-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <svg className="w-8 h-8 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-surface-900 mb-2">No Evaluation Available</h3>
            <p className="text-surface-500">The evaluation for this interview is not available yet.</p>
          </div>
        )}
      </main>
    </div>
  )
}
