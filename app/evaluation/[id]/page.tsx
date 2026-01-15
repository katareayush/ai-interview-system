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

    // Poll for evaluation if not yet available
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
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Loading...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error}</p>
          <Link href="/dashboard" className="px-4 py-2 bg-blue-600 text-white rounded-md">
            Back to Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const isProcessing = interview?.status === 'COMPLETED' && !interview?.evaluation

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <div>
            <h1 className="font-semibold">{interview?.job.title}</h1>
            <p className="text-sm text-gray-500">
              Interview from {interview ? new Date(interview.createdAt).toLocaleDateString() : ''}
            </p>
          </div>
          <Link href="/dashboard" className="text-sm text-blue-600 hover:underline">
            Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {isProcessing ? (
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <div className="animate-spin w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Processing Your Interview</h2>
            <p className="text-gray-600">
              We&apos;re analyzing your responses. This usually takes 1-2 minutes.
            </p>
          </div>
        ) : interview?.evaluation ? (
          <div className="space-y-6">
            {/* Overall Score */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold">Overall Score</h2>
                <div className="text-4xl font-bold text-blue-600">
                  {interview.evaluation.overallScore}/10
                </div>
              </div>
              <p className="mt-4 text-gray-600">{interview.evaluation.summary}</p>
            </div>

            {/* Question Scores */}
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-xl font-semibold mb-4">Question Breakdown</h2>
              <div className="space-y-4">
                {interview.evaluation.questionScores.map((qs) => (
                  <div key={qs.questionNumber} className="border-b pb-4 last:border-0">
                    <div className="flex justify-between items-center mb-2">
                      <span className="font-medium">Question {qs.questionNumber}</span>
                      <span className="text-blue-600 font-semibold">{qs.score}/10</span>
                    </div>
                    <p className="text-sm text-gray-600">{qs.feedback}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Strengths & Improvements */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="font-semibold text-green-700 mb-3">Strengths</h3>
                <ul className="space-y-2">
                  {interview.evaluation.strengths.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <span className="text-green-500 mt-0.5">+</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="font-semibold text-orange-700 mb-3">Areas for Improvement</h3>
                <ul className="space-y-2">
                  {interview.evaluation.improvements.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <span className="text-orange-500 mt-0.5">-</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Video Playback */}
            {interview.mediaUrl && (
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-xl font-semibold mb-4">Recording</h2>
                <video
                  src={interview.mediaUrl}
                  controls
                  className="w-full rounded-lg"
                />
              </div>
            )}

            {/* Transcript */}
            {interview.transcript && interview.transcript.length > 0 && (
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-xl font-semibold mb-4">Transcript</h2>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {interview.transcript.map((item, i) => (
                    <div key={i} className={`p-3 rounded-lg ${item.role === 'user' ? 'bg-blue-50' : 'bg-gray-50'}`}>
                      <p className="text-xs font-medium text-gray-500 mb-1">
                        {item.role === 'user' ? 'You' : 'AI Interviewer'}
                      </p>
                      <p className="text-sm">{item.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow p-8 text-center">
            <p className="text-gray-600">No evaluation available yet.</p>
          </div>
        )}
      </main>
    </div>
  )
}
