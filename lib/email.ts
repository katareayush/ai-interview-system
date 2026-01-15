import { Resend } from 'resend';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
// Use Resend's test email for development, or your verified domain in production
const FROM_EMAIL = process.env.FROM_EMAIL || 'onboarding@resend.dev';

// Lazy-initialized Resend client
let resend: Resend | null = null;

function getResendClient(): Resend | null {
    if (!resend) {
        const apiKey = process.env.RESEND_API_KEY;
        if (!apiKey) {
            console.warn('RESEND_API_KEY is not configured - emails will not be sent');
            return null;
        }
        resend = new Resend(apiKey);
    }
    return resend;
}

export interface EmailResult {
    success: boolean;
    error?: string;
}

export async function sendVerificationEmail(
    email: string,
    token: string
): Promise<EmailResult> {
    const verificationUrl = `${APP_URL}/verify-email?token=${token}`;
    const client = getResendClient();

    if (!client) {
        console.log(`[DEV] Verification email would be sent to: ${email}`);
        console.log(`[DEV] Verification URL: ${verificationUrl}`);
        return { success: true }; // Return success in dev mode without email
    }

    try {
        const { data, error } = await client.emails.send({
            from: FROM_EMAIL,
            to: email,
            subject: 'Verify your email address',
            html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc;">
          <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <div style="background: white; border-radius: 16px; padding: 40px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
              <div style="text-align: center; margin-bottom: 32px;">
                <h1 style="color: #0f172a; font-size: 24px; margin: 0;">Welcome to AI Interview System</h1>
              </div>

              <p style="color: #475569; font-size: 16px; line-height: 1.6; margin-bottom: 24px;">
                Thanks for signing up! Please verify your email address by clicking the button below.
              </p>

              <div style="text-align: center; margin: 32px 0;">
                <a href="${verificationUrl}"
                   style="display: inline-block; background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%); color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                  Verify Email Address
                </a>
              </div>

              <p style="color: #94a3b8; font-size: 14px; line-height: 1.6;">
                If you didn't create an account, you can safely ignore this email.
              </p>

              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 32px 0;">

              <p style="color: #94a3b8; font-size: 12px; text-align: center;">
                This link will expire in 24 hours.
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
        });

        if (error) {
            console.error('Resend API error:', error);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        console.error('Failed to send verification email:', error);
        return { success: false, error: 'Failed to send verification email' };
    }
}

export interface InterviewEvaluation {
    overallScore: number;
    summary: string;
    questionScores: Array<{
        questionNumber: number;
        score: number;
        feedback: string;
    }>;
    strengths: string[];
    improvements: string[];
}

export async function sendInterviewReportEmail(
    email: string,
    evaluation: InterviewEvaluation,
    jobTitle: string,
    interviewId: string
): Promise<EmailResult> {
    const reportUrl = `${APP_URL}/evaluation/${interviewId}`;
    const client = getResendClient();

    if (!client) {
        console.log(`[DEV] Interview report email would be sent to: ${email}`);
        console.log(`[DEV] Report URL: ${reportUrl}`);
        return { success: true }; // Return success in dev mode without email
    }

    const scoreColor = evaluation.overallScore >= 7 ? '#22c55e' :
        evaluation.overallScore >= 5 ? '#eab308' : '#ef4444';

    try {
        await client.emails.send({
            from: FROM_EMAIL,
            to: email,
            subject: `Interview Report: ${jobTitle}`,
            html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc;">
          <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <div style="background: white; border-radius: 16px; padding: 40px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
              <div style="text-align: center; margin-bottom: 32px;">
                <h1 style="color: #0f172a; font-size: 24px; margin: 0 0 8px 0;">Interview Report</h1>
                <p style="color: #64748b; font-size: 16px; margin: 0;">${jobTitle}</p>
              </div>
              
              <!-- Overall Score -->
              <div style="text-align: center; margin: 32px 0; padding: 24px; background: #f8fafc; border-radius: 12px;">
                <div style="font-size: 48px; font-weight: 700; color: ${scoreColor}; margin-bottom: 8px;">
                  ${evaluation.overallScore}/10
                </div>
                <p style="color: #64748b; font-size: 14px; margin: 0;">Overall Score</p>
              </div>
              
              <!-- Summary -->
              <div style="margin-bottom: 24px;">
                <h2 style="color: #0f172a; font-size: 16px; margin: 0 0 12px 0;">Summary</h2>
                <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0;">
                  ${evaluation.summary}
                </p>
              </div>
              
              <!-- Strengths -->
              <div style="margin-bottom: 24px;">
                <h2 style="color: #0f172a; font-size: 16px; margin: 0 0 12px 0;">✅ Strengths</h2>
                <ul style="color: #475569; font-size: 14px; line-height: 1.8; margin: 0; padding-left: 20px;">
                  ${evaluation.strengths.map(s => `<li>${s}</li>`).join('')}
                </ul>
              </div>
              
              <!-- Areas for Improvement -->
              <div style="margin-bottom: 32px;">
                <h2 style="color: #0f172a; font-size: 16px; margin: 0 0 12px 0;">📈 Areas for Improvement</h2>
                <ul style="color: #475569; font-size: 14px; line-height: 1.8; margin: 0; padding-left: 20px;">
                  ${evaluation.improvements.map(i => `<li>${i}</li>`).join('')}
                </ul>
              </div>
              
              <div style="text-align: center;">
                <a href="${reportUrl}" 
                   style="display: inline-block; background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%); color: white; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                  View Full Report
                </a>
              </div>
              
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 32px 0;">
              
              <p style="color: #94a3b8; font-size: 12px; text-align: center;">
                AI Interview System - Automated Interview Evaluation
              </p>
            </div>
          </div>
        </body>
        </html>
      `,
        });

        return { success: true };
    } catch (error) {
        console.error('Failed to send interview report email:', error);
        return { success: false, error: 'Failed to send interview report email' };
    }
}
