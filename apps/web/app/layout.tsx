import type { Metadata } from "next"
import "./styles.css"

export const metadata: Metadata = {
  title: "CardPilot",
  description: "CardPilot helps shoppers optimize their credit cards at checkout."
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
