'use client'

import { Suspense, useEffect, useState, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'

function VerifyEmailContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const token = searchParams.get('token')
    const verificationAttempted = useRef(false)

    const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
    const [message, setMessage] = useState('')

    useEffect(() => {
        if (!token) {
            setStatus('error')
            setMessage('No verification token provided')
            return
        }

        // Prevent duplicate calls in StrictMode
        if (verificationAttempted.current) return
        verificationAttempted.current = true

        async function verifyEmail() {
            try {
                const res = await fetch(`/api/auth/verify-email?token=${token}`)
                const data = await res.json()

                if (!res.ok) {
                    setStatus('error')
                    setMessage(data.error || 'Verification failed')
                    return
                }

                setStatus('success')
                setMessage('Email verified successfully!')

                // Redirect to dashboard after 2 seconds
                setTimeout(() => {
                    router.push('/dashboard')
                }, 2000)
            } catch {
                setStatus('error')
                setMessage('Something went wrong')
            }
        }

        verifyEmail()
    }, [token, router])

    return (
        <div className="card p-8 text-center">
            {status === 'loading' && (
                <>
                    <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-brand-100 flex items-center justify-center">
                        <svg className="w-8 h-8 animate-spin text-brand-600" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                    </div>
                    <h1 className="text-2xl font-bold text-surface-900 mb-2">Verifying your email...</h1>
                    <p className="text-surface-500">Please wait while we confirm your email address.</p>
                </>
            )}

            {status === 'success' && (
                <>
                    <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-success-100 flex items-center justify-center">
                        <svg className="w-8 h-8 text-success-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                    <h1 className="text-2xl font-bold text-surface-900 mb-2">Email Verified!</h1>
                    <p className="text-surface-500 mb-6">{message}</p>
                    <p className="text-sm text-surface-400">Redirecting to dashboard...</p>
                </>
            )}

            {status === 'error' && (
                <>
                    <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-error-100 flex items-center justify-center">
                        <svg className="w-8 h-8 text-error-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </div>
                    <h1 className="text-2xl font-bold text-surface-900 mb-2">Verification Failed</h1>
                    <p className="text-surface-500 mb-6">{message}</p>
                    <div className="space-y-3">
                        <Link href="/login" className="btn-primary w-full py-3 block text-center">
                            Go to Login
                        </Link>
                        <Link href="/signup" className="btn-secondary w-full py-3 block text-center">
                            Sign Up Again
                        </Link>
                    </div>
                </>
            )}
        </div>
    )
}

function LoadingFallback() {
    return (
        <div className="card p-8 text-center">
            <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-brand-100 flex items-center justify-center">
                <svg className="w-8 h-8 animate-spin text-brand-600" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
            </div>
            <h1 className="text-2xl font-bold text-surface-900 mb-2">Loading...</h1>
            <p className="text-surface-500">Please wait...</p>
        </div>
    )
}

export default function VerifyEmailPage() {
    return (
        <div className="min-h-screen gradient-hero flex items-center justify-center px-4 py-12 relative overflow-hidden">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-96 h-96 bg-brand-200/30 rounded-full blur-3xl" />
                <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-success-200/20 rounded-full blur-3xl" />
            </div>

            <div className="w-full max-w-md relative z-10 animate-fade-in">
                <Suspense fallback={<LoadingFallback />}>
                    <VerifyEmailContent />
                </Suspense>
            </div>
        </div>
    )
}
