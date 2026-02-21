"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { getSupabaseClient } from "../../lib/supabase"

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)

  async function onEmailLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const supabase = getSupabaseClient()
    if (!supabase) {
      setError("Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.")
      return
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (signInError) {
      setError(signInError.message)
      return
    }

    router.push("/dashboard")
  }

  async function onGoogleLogin() {
    setError(null)
    const supabase = getSupabaseClient()
    if (!supabase) {
      setError("Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.")
      return
    }
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/dashboard`
      }
    })

    if (oauthError) {
      setError(oauthError.message)
    }
  }

  return (
    <main className="container">
      <h1>Sign in</h1>
      <p className="muted">Use email/password or Google to connect your cards across web and extension.</p>
      <button className="button" type="button" onClick={onGoogleLogin}>Continue with Google</button>
      <form className="grid" style={{ gridTemplateColumns: "1fr", marginTop: "14px" }} onSubmit={onEmailLogin}>
        <label>
          Email
          <input type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          Password
          <input type="password" placeholder="********" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="button primary" type="submit">Sign in</button>
      </form>
      {error ? <p style={{ color: "#a33131" }}>{error}</p> : null}
    </main>
  )
}
