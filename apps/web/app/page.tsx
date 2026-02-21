import Link from "next/link"

export default function HomePage() {
  return (
    <main className="container">
      <h1>CardPilot</h1>
      <p>CardPilot helps shoppers optimize their credit cards at checkout.</p>
      <div className="cta-row">
        <Link href="/login" className="button primary">Continue with Google</Link>
        <Link href="/login" className="button">Email login</Link>
      </div>
      <p className="muted">Set up your cards in the dashboard, then use the Chrome extension at checkout.</p>
      <Link href="/dashboard" className="link">Go to dashboard</Link>
    </main>
  )
}
