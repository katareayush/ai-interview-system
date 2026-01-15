'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter, useParams } from 'next/navigation'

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

  // Fetch interview details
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

  // Handle data channel messages from OpenAI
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
          // AI is speaking - we could show this
          break

        case 'conversation.item.input_audio_transcription.completed':
          // User speech transcribed
          setTranscript(prev => [...prev, { role: 'user', text: message.transcript }])
          break

        case 'response.function_call_arguments.done':
          // Tool call completed
          if (message.name === 'record_answer') {
            const args = JSON.parse(message.arguments)
            setQuestionNumber(args.questionNumber)
            setTranscript(prev => [...prev, { role: 'assistant', text: `Q${args.questionNumber}: ${args.questionText}` }])

            // Update interview in DB
            await fetch(`/api/interviews/${interviewId}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                questionIndex: args.questionNumber,
                transcript: [...transcript, { role: 'assistant', text: `Q${args.questionNumber}: ${args.questionText}` }],
              }),
            })

            // Check if this was the 5th question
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

  // Start the interview
  async function startInterview() {
    setConnectionState('connecting')
    setError('')

    try {
      // Get user media
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      })
      mediaStreamRef.current = stream

      // Start recording
      startRecording(stream)

      // Get OpenAI session
      const sessionRes = await fetch(`/api/interviews/${interviewId}/session`, {
        method: 'POST',
      })

      if (!sessionRes.ok) {
        throw new Error('Failed to create session')
      }

      const { clientSecret } = await sessionRes.json()

      // Create peer connection
      const pc = new RTCPeerConnection()
      peerConnectionRef.current = pc

      // Add audio track to send to OpenAI
      const audioTrack = stream.getAudioTracks()[0]
      pc.addTrack(audioTrack, stream)

      // Handle incoming audio from OpenAI
      pc.ontrack = (event) => {
        if (audioRef.current) {
          audioRef.current.srcObject = event.streams[0]
        }
      }

      // Create data channel for events
      const dc = pc.createDataChannel('oai-events')
      dataChannelRef.current = dc

      dc.onopen = () => {
        setConnectionState('connected')
        // Send initial response.create to start the AI
        dc.send(JSON.stringify({
          type: 'response.create',
        }))
      }

      dc.onmessage = handleDataChannelMessage

      dc.onerror = (e) => {
        console.error('Data channel error:', e)
      }

      // Create and set local offer
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)

      // Send offer to OpenAI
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
        // Upload chunk (fire and forget)
        const formData = new FormData()
        formData.append('chunk', event.data)
        formData.append('index', String(chunkIndexRef.current++))

        fetch(`/api/interviews/${interviewId}/chunks`, {
          method: 'POST',
          body: formData,
        }).catch(console.error)
      }
    }

    // Record in 10 second chunks
    recorder.start(10000)
    mediaRecorderRef.current = recorder
  }

  async function endInterview() {
    setConnectionState('ended')

    // Complete interview and trigger evaluation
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

  // Cleanup on unmount
  useEffect(() => {
    return () => cleanup()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">Loading...</p>
      </div>
    )
  }

  if (error && !interview) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error}</p>
          <button
            onClick={() => router.push('/dashboard')}
            className="px-4 py-2 bg-blue-600 text-white rounded-md"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="bg-gray-800 px-4 py-3 flex justify-between items-center">
        <div>
          <h1 className="font-semibold">{interview?.job.title}</h1>
          <p className="text-sm text-gray-400">Question {questionNumber} of 5</p>
        </div>
        <button
          onClick={endInterview}
          className="px-4 py-2 bg-red-600 text-white text-sm rounded-md hover:bg-red-700"
          disabled={connectionState === 'idle'}
        >
          End Interview
        </button>
      </header>

      {/* Main content */}
      <main className="max-w-4xl mx-auto p-6">
        {/* Video preview */}
        <div className="mb-6">
          <video
            ref={(el) => {
              if (el && mediaStreamRef.current) {
                el.srcObject = mediaStreamRef.current
              }
            }}
            autoPlay
            muted
            playsInline
            className="w-full max-w-md mx-auto rounded-lg bg-gray-800"
          />
        </div>

        {/* AI Audio output */}
        <audio ref={audioRef} autoPlay />

        {/* Status and controls */}
        <div className="text-center mb-8">
          {connectionState === 'idle' && (
            <button
              onClick={startInterview}
              className="px-8 py-4 bg-green-600 text-white text-lg rounded-lg hover:bg-green-700"
            >
              Start Interview
            </button>
          )}

          {connectionState === 'connecting' && (
            <p className="text-yellow-400">Connecting to AI interviewer...</p>
          )}

          {connectionState === 'connected' && (
            <div className="flex items-center justify-center gap-2">
              <div
                className={`w-3 h-3 rounded-full ${isAISpeaking ? 'bg-green-500 animate-pulse' : 'bg-gray-500'}`}
              />
              <p>{isAISpeaking ? 'AI is speaking...' : 'Listening...'}</p>
            </div>
          )}

          {connectionState === 'ended' && (
            <p className="text-gray-400">Interview ended. Redirecting...</p>
          )}
        </div>

        {/* Live signals */}
        {Object.keys(liveSignals).length > 0 && (
          <div className="bg-gray-800 rounded-lg p-4 mb-6">
            <h3 className="text-sm font-medium text-gray-400 mb-3">Live Feedback</h3>
            <div className="grid grid-cols-3 gap-4">
              {Object.entries(liveSignals).map(([qNum, signal]) => (
                <div key={qNum} className="text-center">
                  <p className="text-xs text-gray-500 mb-1">Q{qNum}</p>
                  <div className="space-y-1">
                    <SignalBar label="Confidence" value={signal.confidence} />
                    <SignalBar label="Relevance" value={signal.relevance} />
                    <SignalBar label="Clarity" value={signal.clarity} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Transcript */}
        {transcript.length > 0 && (
          <div className="bg-gray-800 rounded-lg p-4">
            <h3 className="text-sm font-medium text-gray-400 mb-3">Transcript</h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {transcript.map((item, i) => (
                <p key={i} className={`text-sm ${item.role === 'user' ? 'text-blue-300' : 'text-gray-300'}`}>
                  <span className="font-medium">{item.role === 'user' ? 'You: ' : 'AI: '}</span>
                  {item.text}
                </p>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-3 bg-red-900/50 text-red-300 rounded-md text-sm">
            {error}
          </div>
        )}
      </main>
    </div>
  )
}

function SignalBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-500 mb-1">
        <span>{label}</span>
        <span>{Math.round(value * 100)}%</span>
      </div>
      <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-green-500 rounded-full transition-all"
          style={{ width: `${value * 100}%` }}
        />
      </div>
    </div>
  )
}
