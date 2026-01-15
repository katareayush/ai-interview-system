import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'

// POST /api/interviews/:id/session - Create OpenAI Realtime session
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authUser = await getAuthUser()

  if (!authUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const interview = await prisma.interview.findFirst({
    where: { id },
    include: {
      job: { select: { userId: true, title: true, description: true } },
    },
  })

  if (!interview || interview.job.userId !== authUser.userId) {
    return NextResponse.json({ error: 'Interview not found' }, { status: 404 })
  }

  if (interview.status !== 'PENDING' && interview.status !== 'LIVE') {
    return NextResponse.json(
      { error: 'Interview already completed' },
      { status: 400 }
    )
  }

  try {
    // Create OpenAI Realtime session with ephemeral token
    const response = await fetch('https://api.openai.com/v1/realtime/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-realtime-preview-2024-12-17',
        voice: 'verse',
        instructions: buildInterviewPrompt(interview.job.title, interview.job.description),
        tools: getInterviewTools(),
        tool_choice: 'auto',
        input_audio_transcription: {
          model: 'whisper-1',
        },
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 1000,
        },
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error('OpenAI session error:', error)
      return NextResponse.json(
        { error: 'Failed to create AI session' },
        { status: 500 }
      )
    }

    const session = await response.json()

    // Update interview status to LIVE
    await prisma.interview.update({
      where: { id },
      data: { status: 'LIVE' },
    })

    return NextResponse.json({
      sessionId: session.id,
      clientSecret: session.client_secret,
      expiresAt: session.expires_at,
    })
  } catch (error) {
    console.error('Session creation error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

function buildInterviewPrompt(jobTitle: string, jobDescription: string | null): string {
  return `You are a professional AI interviewer conducting a structured job interview.

JOB POSITION: ${jobTitle}
${jobDescription ? `JOB DESCRIPTION: ${jobDescription}` : ''}

CRITICAL RULES - YOU MUST FOLLOW THESE EXACTLY:
1. Ask EXACTLY 5 questions total - no more, no less
2. Ask ONE question at a time, then wait for the candidate's response
3. After the candidate answers each question, call the "record_answer" tool
4. After recording each answer, provide brief feedback and emit a live signal using "emit_live_signal"
5. Questions should be relevant to the job position
6. After the 5th question is answered and recorded, thank the candidate and end the interview

QUESTION FLOW:
- Question 1: Introduction and background
- Question 2: Technical/skill-based question relevant to the role
- Question 3: Behavioral/situational question
- Question 4: Problem-solving or case question
- Question 5: Questions about goals/motivations

START by greeting the candidate and asking your first question.`
}

function getInterviewTools() {
  return [
    {
      type: 'function',
      name: 'record_answer',
      description: 'Record the candidate answer after they finish speaking. Call this after each answer.',
      parameters: {
        type: 'object',
        properties: {
          questionNumber: {
            type: 'integer',
            description: 'The question number (1-5)',
          },
          questionText: {
            type: 'string',
            description: 'The question that was asked',
          },
          answerSummary: {
            type: 'string',
            description: 'A brief summary of the candidate answer',
          },
        },
        required: ['questionNumber', 'questionText', 'answerSummary'],
      },
    },
    {
      type: 'function',
      name: 'emit_live_signal',
      description: 'Emit real-time feedback signals about the answer quality. Call after recording each answer.',
      parameters: {
        type: 'object',
        properties: {
          questionNumber: {
            type: 'integer',
            description: 'The question number (1-5)',
          },
          confidence: {
            type: 'number',
            description: 'How confident the candidate seemed (0-1)',
          },
          relevance: {
            type: 'number',
            description: 'How relevant the answer was to the question (0-1)',
          },
          clarity: {
            type: 'number',
            description: 'How clear and well-structured the answer was (0-1)',
          },
        },
        required: ['questionNumber', 'confidence', 'relevance', 'clarity'],
      },
    },
  ]
}
