import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'
import { sendInterviewReportEmail } from '@/lib/email'
import OpenAI from 'openai'

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

// POST /api/interviews/:id/evaluate - Generate evaluation for interview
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
      job: {
        select: {
          userId: true,
          title: true,
          description: true,
          user: { select: { email: true } }
        }
      },
    },
  })

  if (!interview || interview.job.userId !== authUser.userId) {
    return NextResponse.json({ error: 'Interview not found' }, { status: 404 })
  }

  if (interview.status !== 'COMPLETED') {
    return NextResponse.json(
      { error: 'Interview must be completed before evaluation' },
      { status: 400 }
    )
  }

  if (interview.evaluation) {
    return NextResponse.json({ evaluation: interview.evaluation })
  }

  try {
    const transcript = interview.transcript as Array<{ role: string; text: string }> || []

    const prompt = `You are an expert interview evaluator. Analyze the following interview transcript for a "${interview.job.title}" position and provide a structured evaluation.

${interview.job.description ? `Job Description: ${interview.job.description}\n` : ''}

Interview Transcript:
${transcript.map(t => `${t.role.toUpperCase()}: ${t.text}`).join('\n\n')}

Provide your evaluation in the following JSON format:
{
  "overallScore": <number 1-10>,
  "summary": "<2-3 sentence overall assessment>",
  "questionScores": [
    {
      "questionNumber": <1-5>,
      "score": <number 1-10>,
      "feedback": "<specific feedback for this answer>"
    }
  ],
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "improvements": ["<area 1>", "<area 2>", "<area 3>"]
}

Respond ONLY with valid JSON, no additional text.`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
    })

    const evaluationText = response.choices[0]?.message?.content
    if (!evaluationText) {
      throw new Error('No evaluation generated')
    }

    const evaluation = JSON.parse(evaluationText)

    // Update interview with evaluation
    await prisma.interview.update({
      where: { id },
      data: {
        evaluation,
        status: 'EVALUATED',
      },
    })

    // Send interview report email
    try {
      const emailResult = await sendInterviewReportEmail(
        interview.job.user.email,
        evaluation,
        interview.job.title,
        id
      )
      if (emailResult.success) {
        console.log(`Interview report email sent to ${interview.job.user.email}`)
      } else {
        console.error('Failed to send interview report email:', emailResult.error)
      }
    } catch (emailError) {
      // Don't fail the evaluation if email fails
      console.error('Failed to send interview report email:', emailError)
    }

    return NextResponse.json({ evaluation })
  } catch (error) {
    console.error('Evaluation error:', error)
    return NextResponse.json(
      { error: 'Failed to generate evaluation' },
      { status: 500 }
    )
  }
}

