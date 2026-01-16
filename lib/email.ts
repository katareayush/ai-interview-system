import nodemailer from 'nodemailer';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
const FROM_EMAIL = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
    if (!transporter) {
        const user = process.env.SMTP_USER;
        const pass = process.env.SMTP_PASS;

        if (!user || !pass) {
            console.warn('SMTP credentials not configured - emails will not be sent');
            return null;
        }

        transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user,
                pass,
            },
        });
    }
    return transporter;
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
    const transport = getTransporter();

    if (!transport) {
        console.log(`[DEV] Verification email would be sent to: ${email}`);
        console.log(`[DEV] Verification URL: ${verificationUrl}`);
        return { success: true };
    }

    try {
        await transport.sendMail({
            from: `"AI Interview System" <${FROM_EMAIL}>`,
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
    const transport = getTransporter();

    if (!transport) {
        console.log(`[DEV] Interview report email would be sent to: ${email}`);
        console.log(`[DEV] Report URL: ${reportUrl}`);
        return { success: true };
    }

    const scoreColor = evaluation.overallScore >= 7 ? '#22c55e' :
        evaluation.overallScore >= 5 ? '#eab308' : '#ef4444';

    try {
        await transport.sendMail({
            from: `"AI Interview System" <${FROM_EMAIL}>`,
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
                <h2 style="color: #0f172a; font-size: 16px; margin: 0 0 12px 0;">Strengths</h2>
                <ul style="color: #475569; font-size: 14px; line-height: 1.8; margin: 0; padding-left: 20px;">
                  ${evaluation.strengths.map(s => `<li>${s}</li>`).join('')}
                </ul>
              </div>

              <!-- Areas for Improvement -->
              <div style="margin-bottom: 32px;">
                <h2 style="color: #0f172a; font-size: 16px; margin: 0 0 12px 0;">Areas for Improvement</h2>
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
