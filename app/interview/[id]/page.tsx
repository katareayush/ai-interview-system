'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'

interface Interview {
  id: string
  status: string
  questionIndex: number
  job: {
    id: string
    title: string
    description: string | null
  }
}

interface LiveSignal {
  confidence: number
  relevance: number
  clarity: number
}

export default function InterviewPage() {
  const router = useRouter()
  const params = useParams()
  const interviewId = params.id as string

  const [interview, setInterview] = useState<Interview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [connectionState, setConnectionState] = useState<'idle' | 'connecting' | 'connected' | 'ended'>('idle')
  const [isAISpeaking, setIsAISpeaking] = useState(false)
  const [questionNumber, setQuestionNumber] = useState(0)
  const [liveSignals, setLiveSignals] = useState<Record<number, LiveSignal>>({})
  const [transcript, setTranscript] = useState<Array<{ role: string; text: string }>>([])

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null)
  const dataChannelRef = useRef<RTCDataChannel | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunkIndexRef = useRef(0)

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

        if (data.interview.status === 'COMPLETED' || data.interview.status === 'EVALUATED') {
          router.push(`/evaluation/${interviewId}`)
        }
      } catch {
        setError('Failed to load interview')
      } finally {
        setLoading(false)
      }
    }
    fetchInterview()
  }, [interviewId, router])

  const handleDataChannelMessage = useCallback(async (event: MessageEvent) => {
    try {
      const message = JSON.parse(event.data)

      switch (message.type) {
        case 'response.audio.delta':
          setIsAISpeaking(true)
          break

        case 'response.audio.done':
          setIsAISpeaking(false)
          break

        case 'response.audio_transcript.delta':
          break

        case 'conversation.item.input_audio_transcription.completed':
          setTranscript(prev => [...prev, { role: 'user', text: message.transcript }])
          break

        case 'response.function_call_arguments.done':
          if (message.name === 'record_answer') {
            const args = JSON.parse(message.arguments)
            setQuestionNumber(args.questionNumber)
            setTranscript(prev => [...prev, { role: 'assistant', text: `Q${args.questionNumber}: ${args.questionText}` }])

            await fetch(`/api/interviews/${interviewId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                questionIndex: args.questionNumber,
                transcript: [...transcript, { role: 'assistant', text: `Q${args.questionNumber}: ${args.questionText}` }],
              }),
            })

            if (args.questionNumber >= 5) {
              setTimeout(() => endInterview(), 5000)
            }
          } else if (message.name === 'emit_live_signal') {
            const args = JSON.parse(message.arguments)
            setLiveSignals(prev => ({
              ...prev,
              [args.questionNumber]: {
                confidence: args.confidence,
                relevance: args.relevance,
                clarity: args.clarity,
              },
            }))
          }
          break

        case 'error':
          console.error('OpenAI error:', message.error)
          break
      }
    } catch (e) {
      console.error('Failed to parse message:', e)
    }
  }, [interviewId, transcript])

  async function startInterview() {
    setConnectionState('connecting')
    setError('')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      })
      mediaStreamRef.current = stream

      startRecording(stream)

      const sessionRes = await fetch(`/api/interviews/${interviewId}/session`, {
        method: 'POST',
      })

      if (!sessionRes.ok) {
        throw new Error('Failed to create session')
      }

      const { clientSecret } = await sessionRes.json()

      const pc = new RTCPeerConnection()
      peerConnectionRef.current = pc

      const audioTrack = stream.getAudioTracks()[0]
      pc.addTrack(audioTrack, stream)

      pc.ontrack = (event) => {
        if (audioRef.current) {
          audioRef.current.srcObject = event.streams[0]
        }
      }

      const dc = pc.createDataChannel('oai-events')
      dataChannelRef.current = dc

      dc.onopen = () => {
        setConnectionState('connected')
        dc.send(JSON.stringify({
          type: 'response.create',
        }))
      }

      dc.onmessage = handleDataChannelMessage

      dc.onerror = (e) => {
        console.error('Data channel error:', e)
      }

      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)

      const sdpRes = await fetch(
        `https://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${clientSecret.value}`,
            'Content-Type': 'application/sdp',
          },
          body: offer.sdp,
        }
      )

      if (!sdpRes.ok) {
        throw new Error('Failed to connect to OpenAI')
      }

      const answerSdp = await sdpRes.text()
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp })

    } catch (e) {
      console.error('Failed to start interview:', e)
      setError(e instanceof Error ? e.message : 'Failed to start interview')
      setConnectionState('idle')
      cleanup()
    }
  }

  function startRecording(stream: MediaStream) {
    const recorder = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp9,opus',
    })

    recorder.ondataavailable = async (event) => {
      if (event.data.size > 0) {
        const formData = new FormData()
        formData.append('chunk', event.data)
        formData.append('index', String(chunkIndexRef.current++))

        fetch(`/api/interviews/${interviewId}/chunks`, {
          method: 'POST',
          body: formData,
        }).catch(console.error)
      }
    }

    recorder.start(10000)
    mediaRecorderRef.current = recorder
  }

  async function endInterview() {
    setConnectionState('ended')

    await fetch(`/api/interviews/${interviewId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript,
        liveSignals,
      }),
    })

    cleanup()
    router.push(`/evaluation/${interviewId}`)
  }

  function cleanup() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop())
    }
    if (dataChannelRef.current) {
      dataChannelRef.current.close()
    }
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close()
    }
  }

  useEffect(() => {
    return () => cleanup()
  }, [])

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

  if (error && !interview) {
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

  return (
    <div className="min-h-screen bg-surface-50">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-surface-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="font-semibold text-surface-900">{interview?.job.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className={`w-8 h-1 rounded-full transition-all duration-300 ${n <= questionNumber ? 'bg-brand-600' : 'bg-surface-200'
                      }`}
                  />
                ))}
              </div>
              <span className="text-sm text-surface-500 ml-2">Question {questionNumber} of 5</span>
            </div>
          </div>
          <button
            onClick={endInterview}
            className="btn-danger"
            disabled={connectionState === 'idle'}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
            End Interview
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <div className="relative aspect-video max-w-lg mx-auto rounded-2xl overflow-hidden bg-surface-100 shadow-elevated border border-surface-200">
            <video
              ref={(el) => {
                if (el && mediaStreamRef.current) {
                  el.srcObject = mediaStreamRef.current
                }
              }}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            {connectionState === 'connected' && (
              <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-white/90 backdrop-blur-sm rounded-full px-3 py-1.5 text-sm shadow-soft">
                <span className={`w-2 h-2 rounded-full ${isAISpeaking ? 'bg-success-500 animate-pulse' : 'bg-surface-400'}`} />
                <span className="text-surface-700">{isAISpeaking ? 'AI speaking' : 'Listening'}</span>
              </div>
            )}
          </div>
        </div>

        <audio ref={audioRef} autoPlay />

        <div className="text-center mb-8">
          {connectionState === 'idle' && (
            <button onClick={startInterview} className="btn-success text-lg px-10 py-4 shadow-glow-success">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Start Interview
            </button>
          )}

          {connectionState === 'connecting' && (
            <div className="flex items-center justify-center gap-3 text-brand-600">
              <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span className="font-medium text-surface-700">Connecting to AI interviewer...</span>
            </div>
          )}

          {connectionState === 'ended' && (
            <div className="flex items-center justify-center gap-3 text-surface-500">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span className="font-medium">Interview ended. Redirecting...</span>
            </div>
          )}
        </div>

        {Object.keys(liveSignals).length > 0 && (
          <div className="card p-6 mb-6 animate-fade-in">
            <h3 className="text-sm font-medium text-surface-500 mb-4">Live Feedback</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {Object.entries(liveSignals).map(([qNum, signal]) => (
                <div key={qNum} className="bg-surface-50 rounded-xl p-4 border border-surface-100">
                  <p className="text-xs text-surface-500 mb-3 font-medium">Question {qNum}</p>
                  <div className="space-y-3">
                    <SignalBar label="Confidence" value={signal.confidence} />
                    <SignalBar label="Relevance" value={signal.relevance} />
                    <SignalBar label="Clarity" value={signal.clarity} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {transcript.length > 0 && (
          <div className="card p-6 animate-fade-in">
            <h3 className="text-sm font-medium text-surface-500 mb-4">Transcript</h3>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-2">
              {transcript.map((item, i) => (
                <div
                  key={i}
                  className={`p-4 rounded-xl text-sm ${item.role === 'user'
                    ? 'bg-brand-50 border border-brand-100'
                    : 'bg-surface-50 border border-surface-100'
                    }`}
                >
                  <span className={`font-medium ${item.role === 'user' ? 'text-brand-600' : 'text-surface-500'}`}>
                    {item.role === 'user' ? 'You' : 'AI Interviewer'}:
                  </span>{' '}
                  <span className="text-surface-700">{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-6 p-4 bg-error-50 border border-error-100 text-error-700 rounded-xl text-sm flex items-center gap-3">
            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {error}
          </div>
        )}
      </main>
    </div>
  )
}

function SignalBar({ label, value }: { label: string; value: number }) {
  const percentage = Math.round(value * 100)
  return (
    <div>
      <div className="flex justify-between text-xs text-surface-500 mb-1.5">
        <span>{label}</span>
        <span className="text-surface-700 font-medium">{percentage}%</span>
      </div>
      <div className="h-1.5 bg-surface-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-brand-500 to-brand-600 rounded-full transition-all duration-500"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  )
}
