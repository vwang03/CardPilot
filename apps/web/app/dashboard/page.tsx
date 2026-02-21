"use client"

import { TOP_20_CARDS } from "@cardpilot/shared"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { getSupabaseClient } from "../../lib/supabase"

type CatalogRow = {
  id: string
  card_key: string
}

type UserCardRow = {
  card_catalog_id: string
}

export default function DashboardPage() {
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [status, setStatus] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(true)
  const router = useRouter()

  const cardKeys = useMemo(() => TOP_20_CARDS.map((card) => card.cardKey), [])

  useEffect(() => {
    async function bootstrap() {
      const supabase = getSupabaseClient()
      if (!supabase) {
        setStatus("Missing Supabase env vars.")
        setLoading(false)
        return
      }
      const { data: sessionData } = await supabase.auth.getSession()
      const userId = sessionData.session?.user.id

      if (!userId) {
        router.push("/login")
        return
      }

      const [{ data: catalogRows }, { data: userRows }] = await Promise.all([
        supabase.from("cards_catalog").select("id, card_key").in("card_key", cardKeys),
        supabase.from("user_cards").select("card_catalog_id").eq("user_id", userId)
      ])

      const catalogById = new Map((catalogRows as CatalogRow[] | null ?? []).map((row) => [row.id, row.card_key]))
      const nextSelected: Record<string, boolean> = {}

      for (const row of userRows as UserCardRow[] | null ?? []) {
        const cardKey = catalogById.get(row.card_catalog_id)
        if (cardKey) nextSelected[cardKey] = true
      }

      setSelected(nextSelected)
      setLoading(false)
    }

    void bootstrap()
  }, [cardKeys, router])

  async function saveCards() {
    setStatus("Saving...")
    const supabase = getSupabaseClient()
    if (!supabase) {
      setStatus("Missing Supabase env vars.")
      return
    }

    const { data: sessionData } = await supabase.auth.getSession()
    const userId = sessionData.session?.user.id
    if (!userId) {
      router.push("/login")
      return
    }

    const { data: catalogRows } = await supabase
      .from("cards_catalog")
      .select("id, card_key")
      .in("card_key", cardKeys)

    const catalog = catalogRows as CatalogRow[] | null
    if (!catalog) {
      setStatus("Unable to load card catalog from Supabase.")
      return
    }

    const selectedIds = catalog
      .filter((row) => selected[row.card_key])
      .map((row) => row.id)

    const { error: deleteError } = await supabase
      .from("user_cards")
      .delete()
      .eq("user_id", userId)

    if (deleteError) {
      setStatus(`Failed to clear existing cards: ${deleteError.message}`)
      return
    }

    if (selectedIds.length > 0) {
      const { error: insertError } = await supabase
        .from("user_cards")
        .insert(selectedIds.map((id) => ({ user_id: userId, card_catalog_id: id })) as never)

      if (insertError) {
        setStatus(`Failed to save cards: ${insertError.message}`)
        return
      }
    }

    const { error: profileError } = await supabase
      .from("profiles")
      .upsert(
        {
          id: userId,
          email: sessionData.session?.user.email ?? null,
          profile_version: Date.now()
        } as never,
        { onConflict: "id" }
      )

    if (profileError) {
      setStatus(`Cards saved, but profile version update failed: ${profileError.message}`)
      return
    }

    setStatus("Cards saved. Open the extension popup and click Sync now to refresh immediately.")
  }

  return (
    <main className="container">
      <h1>Your Cards</h1>
      <p className="muted">Select the cards you own. This data syncs with the extension.</p>
      {loading ? <p>Loading cards...</p> : null}
      <div className="grid">
        {TOP_20_CARDS.map((card) => (
          <label className="card" key={card.cardKey}>
            <input
              type="checkbox"
              checked={Boolean(selected[card.cardKey])}
              onChange={(event) => {
                const checked = event.target.checked
                setSelected((prev) => ({ ...prev, [card.cardKey]: checked }))
              }}
            />
            <span>{card.displayName}</span>
          </label>
        ))}
      </div>
      <button className="button primary" onClick={saveCards} type="button">Save cards</button>
      {status ? <p className="muted">{status}</p> : null}
    </main>
  )
}
