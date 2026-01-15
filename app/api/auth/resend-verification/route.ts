import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { sendVerificationEmail } from '@/lib/email'
import crypto from 'crypto'

function generateVerificationToken(): string {
    return crypto.randomBytes(32).toString('hex')
}

export async function POST(request: NextRequest) {
    try {
        const { email } = await request.json()

        if (!email) {
            return NextResponse.json(
                { error: 'Email is required' },
                { status: 400 }
            )
        }

        const user = await prisma.user.findUnique({
            where: { email },
        })

        if (!user) {
            // Don't reveal if email exists
            return NextResponse.json({
                success: true,
                message: 'If the email exists, a verification link has been sent',
            })
        }

        if (user.emailVerified) {
            return NextResponse.json(
                { error: 'Email is already verified' },
                { status: 400 }
            )
        }

        // Generate new token
        const verificationToken = generateVerificationToken()
        const verificationTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours

        await prisma.user.update({
            where: { id: user.id },
            data: {
                verificationToken,
                verificationTokenExpiry,
            },
        })

        // Send verification email
        const emailResult = await sendVerificationEmail(email, verificationToken)

        if (!emailResult.success) {
            console.error('Failed to send verification email:', emailResult.error)
            return NextResponse.json(
                { error: 'Failed to send verification email' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Verification email sent',
        })
    } catch (error) {
        console.error('Resend verification error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
