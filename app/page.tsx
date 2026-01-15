import Link from 'next/link'

export default function Home() {
  return (
    <main className="min-h-screen gradient-hero flex flex-col items-center justify-center p-8 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-brand-200/30 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-success-200/30 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 text-center max-w-2xl mx-auto animate-fade-in">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/60 backdrop-blur-sm rounded-full text-sm font-medium text-surface-600 mb-8 border border-surface-200/50">
          <span className="w-2 h-2 bg-success-500 rounded-full animate-pulse-soft" />
          AI-Powered Interviews
        </div>

        <h1 className="text-5xl md:text-6xl font-bold text-surface-900 mb-6 tracking-tight text-balance">
          AI Interview System
        </h1>

        <p className="text-lg md:text-xl text-surface-600 mb-12 max-w-lg mx-auto leading-relaxed">
          Conduct intelligent interviews with real-time AI analysis and comprehensive evaluation feedback.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/login" className="btn-primary text-base px-8 py-3.5 shadow-glow">
            Login
          </Link>
          <Link href="/signup" className="btn-secondary text-base px-8 py-3.5">
            Sign Up
          </Link>
        </div>
      </div>

      <div className="absolute bottom-8 left-0 right-0 text-center">
        <p className="text-sm text-surface-400">Trusted by forward-thinking teams</p>
      </div>
    </main>
  )
}
