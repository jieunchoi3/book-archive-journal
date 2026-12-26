import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'

const field =
  'mt-1.5 w-full rounded-[14px] border border-[#d2d2d7] bg-white px-4 py-3 text-[17px] outline-none focus:border-[#0071e3]'
const button =
  'mt-6 min-h-12 w-full rounded-full bg-[#1d1d1f] text-[17px] font-medium text-white transition active:scale-[0.98] disabled:opacity-50'

export function SignInForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth
      .signInWithPassword({ email: email.trim(), password })
      .catch((err: unknown) => ({ error: err as Error }))
    setBusy(false)
    if (failed)
      setError(
        /credentials/i.test(failed.message)
          ? 'That email and password don’t match.'
          : 'Could not sign in. Check your connection and try again.',
      )
  }

  return (
    <div className="mailbox-page flex min-h-screen items-center justify-center px-6">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-[360px]">
        <h1 className="text-[32px] font-bold tracking-[-0.02em]">Planner</h1>
        <p className="mt-1 text-[17px] text-[#6e6e73]">Sign in once on this device.</p>
        <label className="mt-8 block text-[14px] text-[#6e6e73]">
          Email
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${field} text-[#1d1d1f]`}
          />
        </label>
        <label className="mt-4 block text-[14px] text-[#6e6e73]">
          Password
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} text-[#1d1d1f]`}
          />
        </label>
        {error && (
          <p role="alert" className="mt-4 text-[15px] text-[#d70015]">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={button}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}

/** Replaces the old password, which shipped inside the app where anyone could use it. */
export function MakePrivate() {
  const { user } = useAuth()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 10) return setError('Use at least 10 characters.')
    if (password !== again) return setError('The two passwords don’t match.')
    setBusy(true)
    setError(null)
    const { error: failed } = await supabase.auth
      .updateUser({ password, data: { planner_private: true } })
      .catch((err: unknown) => ({ error: err as Error }))
    if (failed) {
      setError(failed.message)
      setBusy(false)
      return
    }
    // Anyone who got in with the old password is signed out.
    await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
    setBusy(false)
  }

  return (
    <section className="mx-auto max-w-[440px] rounded-[28px] bg-white px-6 py-8 sm:px-9 sm:py-10">
      <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.018em]">
        First, make it private
      </h2>
      <p className="mt-3 text-[17px] leading-relaxed text-[#6e6e73]">
        This page holds other people’s details, so your planner needs its own password. You’ll enter
        it once on each device.
      </p>
      <form onSubmit={(e) => void submit(e)}>
        <label className="mt-6 block text-[14px] text-[#6e6e73]">
          Your sign-in email
          <input
            type="email"
            readOnly
            autoComplete="username"
            value={user.email ?? ''}
            className={`${field} bg-[#f5f5f7] text-[#1d1d1f]`}
          />
        </label>
        <label className="mt-4 block text-[14px] text-[#6e6e73]">
          New password
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${field} text-[#1d1d1f]`}
          />
        </label>
        <label className="mt-4 block text-[14px] text-[#6e6e73]">
          Type it again
          <input
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            className={`${field} text-[#1d1d1f]`}
          />
        </label>
        {error && (
          <p role="alert" className="mt-4 text-[15px] text-[#d70015]">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={button}>
          {busy ? 'Saving…' : 'Set password'}
        </button>
      </form>
    </section>
  )
}
