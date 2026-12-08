import { ArrowLeft, ArrowRight, CircleAlert, ListOrdered } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { authRedirectFailed, googleSignInEnabled, supabase } from '../lib/supabase'
import { QueuePreview } from '../components/QueuePreview'

const errors: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match. Please try again.',
  email_not_confirmed: 'Please confirm your email before logging in.',
  weak_password: 'Choose a stronger password and try again.',
  user_already_exists: 'You already have an account. Try logging in.',
  over_email_send_rate_limit: 'Too many emails were requested. Wait a moment and try again.',
  validation_failed: 'Check your email and password and try again.',
}

export function AuthPage({ signup }: { signup: boolean }) {
  const [error, setError] = useState(authRedirectFailed ? 'We couldn’t complete sign-in. Please try again.' : '')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || pending) return
    const fields = new FormData(event.currentTarget)
    const credentials = { email: String(fields.get('email')).trim(), password: String(fields.get('password')) }
    setPending(true)
    setError('')
    setNotice('')
    try {
      const result = signup
        ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: new URL('/login', window.location.origin).href } })
        : await supabase.auth.signInWithPassword(credentials)
      if (result.error) {
        setError(errors[result.error.code ?? ''] ?? 'We couldn’t finish signing you in. Please try again.')
      } else if (signup && !result.data.session) {
        setNotice('Check your inbox for a confirmation link to finish creating your account.')
      }
    } catch {
      setError('Turnly couldn’t reach the sign-in service. Please try again.')
    } finally {
      setPending(false)
    }
  }

  async function signInWithGoogle() {
    if (!supabase || pending) return
    setError('')
    setNotice('')
    setPending(true)
    try {
      if (!await googleSignInEnabled()) {
        setError('Google sign-in is unavailable right now. You can continue with your email.')
        setPending(false)
        return
      }
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + (signup ? '/signup' : '/login') },
      })
      if (!oauthError) return
    } catch {
      // Show the same message for provider and network failures.
    }
    setError('Google sign-in is unavailable right now. Try again or use your email.')
    setPending(false)
  }

  return (
    <main className="auth-layout">
      <section className="auth-main">
        <Link className="wordmark public-wordmark" to="/"><span className="logo"><ListOrdered size={20} aria-hidden="true" /></span>Turnly</Link>
        <div className="auth-form">
          <Link className="back-link" to="/"><ArrowLeft size={16} /> Home</Link>
          <h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
          <p>{signup ? 'Set up your first location and start welcoming guests.' : 'Log in to manage your locations and queues.'}</p>
          {(!supabase || error) && <div className="notice form-notice" role="alert"><CircleAlert size={18} />{supabase ? error : 'Sign-in is unavailable until Supabase is configured.'}</div>}
          {notice && <div className="notice form-notice" role="status">{notice}</div>}
          <button className="button button-secondary google-button" type="button" disabled={!supabase || pending} onClick={signInWithGoogle}>
            <span className="google-mark" aria-hidden="true">G</span> Continue with Google
          </button>
          <div className="auth-divider">or use your email</div>
          <form onSubmit={signIn} className="form-stack">
            <label>Email address<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label>
            <label>Password<input type="password" name="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 6 : undefined} required /></label>
            <button className="button button-primary" disabled={!supabase || pending}>{pending ? 'Please wait…' : signup ? 'Create account' : 'Log in'}<ArrowRight size={17} /></button>
          </form>
          <p className="auth-switch">{signup ? 'Already have an account?' : 'New to Turnly?'} <Link to={signup ? '/login' : '/signup'}>{signup ? 'Log in' : 'Sign up'}</Link></p>
        </div>
      </section>
      <aside className="auth-visual" aria-hidden="true">
        <QueuePreview />
        <h2>Give guests their time back.</h2>
        <p>One workspace for every guest and every location.</p>
      </aside>
    </main>
  )
}
