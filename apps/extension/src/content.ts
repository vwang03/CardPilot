import {
  CARD_CATALOG_BY_KEY,
  CPP_BY_CURRENCY,
  classifyCategoryWithAi,
  generateExplanationWithAi,
  recommendCards,
  type CardCategory,
  type CategoryPrediction,
  type UserCard
} from "@cardpilot/shared"
import { getAuthConfig, getStoredSession } from "./supabase"

const WIDGET_ID = "cardpilot-widget"
let cleanupWidgetRuntime: (() => void) | null = null

const demoCards: UserCard[] = [
  { cardKey: "chase_sapphire_reserve" },
  { cardKey: "chase_freedom_unlimited" },
  { cardKey: "amex_gold" }
]

const CATEGORY_OPTIONS: Array<{ value: CardCategory; label: string }> = [
  { value: "travel", label: "Travel" },
  { value: "dining", label: "Dining" },
  { value: "grocery", label: "Grocery" },
  { value: "gas", label: "Gas" },
  { value: "online_retail", label: "Online retail" },
  { value: "other", label: "Other" }
]

async function loadUserCards(): Promise<UserCard[]> {
  const data = await chrome.storage.sync.get("userCards")
  const cards = data.userCards
  if (!Array.isArray(cards) || cards.length === 0) return demoCards

  return cards
    .filter((card): card is UserCard => Boolean(card?.cardKey))
    .map((card) => ({
      cardKey: card.cardKey,
      nickname: card.nickname,
      customMultipliers: card.customMultipliers
    }))
}

function hasCheckoutForm(): boolean {
  const fields = Array.from(document.querySelectorAll("input"))
  let hasCardNumber = false
  let hasExp = false
  let hasCvv = false

  for (const field of fields) {
    const key = `${field.name} ${field.id} ${field.getAttribute("autocomplete") ?? ""} ${field.getAttribute("placeholder") ?? ""}`.toLowerCase()
    if (/(card|cc|number)/.test(key)) hasCardNumber = true
    if (/(exp|mm\/yy|expiry|expiration|month|year)/.test(key)) hasExp = true
    if (/(cvv|cvc|security|verification)/.test(key)) hasCvv = true
  }

  const strictCardFormDetected = hasCardNumber && hasExp && hasCvv
  if (strictCardFormDetected) return true

  const checkoutPathSignal = /(checkout|payment|billing|pay|cart)/.test(window.location.pathname.toLowerCase())
  const checkoutBodySignal = /(checkout|payment method|billing address|place order|complete purchase|credit card|debit card)/.test(
    document.body.innerText.slice(0, 12000).toLowerCase()
  )
  const paymentIframeSignal = Array.from(document.querySelectorAll("iframe")).some((frame) => {
    const src = (frame.getAttribute("src") ?? "").toLowerCase()
    const title = (frame.getAttribute("title") ?? "").toLowerCase()
    const name = (frame.getAttribute("name") ?? "").toLowerCase()
    const combined = `${src} ${title} ${name}`
    return /(payment|card|checkout|stripe|adyen|braintree|paypal|klarna)/.test(combined)
  })

  return Boolean(paymentIframeSignal || (checkoutPathSignal && checkoutBodySignal))
}

function detectMerchantName(): string | undefined {
  const ogSite = document.querySelector('meta[property="og:site_name"]')?.getAttribute("content")?.trim()
  if (ogSite) return ogSite
  const title = document.title?.trim()
  if (!title) return undefined
  return title.split("|")[0]?.trim()
}

function extractUsdAmounts(text: string): number[] {
  const matches = text.match(/\$\s?([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{2})?)/g) ?? []
  return matches
    .map((token) => Number(token.replace(/[^0-9.]/g, "")))
    .filter((value) => Number.isFinite(value) && value > 0)
}

function maxAmountFromText(text: string): number | undefined {
  const amounts = extractUsdAmounts(text)
  if (amounts.length === 0) return undefined
  return Math.max(...amounts)
}

function collectScopedTotalCandidates(): number[] {
  const candidates: number[] = []

  const summarySelectors = [
    '[aria-label*="total" i]',
    '[data-testid*="total" i]',
    '[class*="total" i]',
    '[id*="total" i]',
    '[class*="summary" i]',
    '[id*="summary" i]'
  ]

  for (const selector of summarySelectors) {
    for (const node of Array.from(document.querySelectorAll(selector)).slice(0, 40)) {
      const amount = maxAmountFromText(node.textContent ?? "")
      if (typeof amount === "number") candidates.push(amount)
    }
  }

  const labelRegex = /^(order total|grand total|total|amount due|total due)$/i
  const labelNodes = Array.from(document.querySelectorAll("div, span, p, dt, dd, strong, h1, h2, h3, h4")).slice(0, 500)
  for (const node of labelNodes) {
    const text = (node.textContent ?? "").trim()
    if (!labelRegex.test(text)) continue

    const siblingText = `${(node.nextElementSibling?.textContent ?? "").trim()} ${(node.previousElementSibling?.textContent ?? "").trim()}`
    const siblingAmount = maxAmountFromText(siblingText)
    if (typeof siblingAmount === "number") {
      candidates.push(siblingAmount)
    }

    const parentAmount = maxAmountFromText(node.parentElement?.textContent ?? "")
    if (typeof parentAmount === "number") {
      candidates.push(parentAmount)
    }
  }

  return candidates
}

function detectAmount(): number | undefined {
  const scopedCandidates = collectScopedTotalCandidates()
  if (scopedCandidates.length > 0) {
    return Math.max(...scopedCandidates)
  }

  const pageMax = maxAmountFromText(document.body.innerText.slice(0, 30_000))
  return pageMax
}

function makeWidgetContainer(): { host: HTMLElement; panel: HTMLElement } {
  const host = document.createElement("div")
  host.id = WIDGET_ID
  host.style.all = "initial"
  host.style.display = "block"
  host.style.boxSizing = "border-box"

  const shadowRoot = host.attachShadow({ mode: "open" })
  const panel = document.createElement("div")
  panel.style.all = "initial"
  panel.style.display = "block"
  panel.style.fontFamily = "Avenir Next, Segoe UI, sans-serif"
  panel.style.lineHeight = "1.4"
  panel.style.fontSize = "14px"
  panel.style.color = "#2f2a24"
  panel.style.boxSizing = "border-box"
  panel.style.width = "100%"
  panel.style.height = "100%"
  shadowRoot.appendChild(panel)
  return { host, panel }
}

function applyWidgetLayout(host: HTMLElement, panel: HTMLElement, minimized: boolean) {
  host.style.position = "fixed"
  host.style.zIndex = "2147483647"
  panel.style.background = "#fffdf8"
  panel.style.border = "1px solid #e5dccf"
  panel.style.boxShadow = "0 10px 24px rgba(0,0,0,0.12)"

  if (minimized) {
    host.style.right = "0"
    host.style.bottom = "20px"
    host.style.width = "auto"
    host.style.maxWidth = "90vw"
    panel.style.borderRadius = "10px 0 0 10px"
    panel.style.padding = "8px 10px"
    return
  }

  host.style.right = "20px"
  host.style.bottom = "20px"
  host.style.width = "320px"
  host.style.maxWidth = "calc(100vw - 32px)"
  panel.style.borderRadius = "12px"
  panel.style.padding = "14px"
}

function formatRewardValue(cardKey: string, estimatedPoints: number, estimatedValueUsd: number): string {
  const rewardCurrency = CARD_CATALOG_BY_KEY.get(cardKey)?.rewardCurrency
  if (rewardCurrency && rewardCurrency !== "CASHBACK") {
    return `${estimatedPoints.toFixed(0)} pts (~$${estimatedValueUsd.toFixed(2)})`
  }
  return `$${estimatedValueUsd.toFixed(2)}`
}

function debugLogCardValues(cards: UserCard[], category: CardCategory, amount: number) {
  const rows = cards
    .map((userCard) => {
      const catalog = CARD_CATALOG_BY_KEY.get(userCard.cardKey)
      if (!catalog) return null

      const multiplier =
        userCard.customMultipliers?.[category] ??
        catalog.multipliers[category] ??
        userCard.customMultipliers?.other ??
        catalog.multipliers.other ??
        1
      const estimatedPoints = amount * multiplier
      const estimatedValueUsd = estimatedPoints * CPP_BY_CURRENCY[catalog.rewardCurrency]

      return {
        card: userCard.nickname || catalog.displayName,
        cardKey: userCard.cardKey,
        multiplier,
        estimatedPoints: Number(estimatedPoints.toFixed(2)),
        estimatedValueUsd: Number(estimatedValueUsd.toFixed(2))
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.estimatedValueUsd - a.estimatedValueUsd)

  console.groupCollapsed(
    `[CardPilot] Card value debug | domain=${window.location.hostname} | category=${category} | amount=$${amount.toFixed(2)}`
  )
  console.table(rows)
  console.groupEnd()
}

function renderCategoryChoices(container: HTMLElement, onConfirm: (category: CardCategory) => void) {
  const chooser = container.querySelector("#cardpilot-category-choices")
  if (!chooser) return

  for (const option of CATEGORY_OPTIONS) {
    const button = document.createElement("button")
    button.type = "button"
    button.textContent = option.label
    button.dataset.category = option.value
    button.style.border = "1px solid #d9d0c4"
    button.style.borderRadius = "999px"
    button.style.padding = "4px 8px"
    button.style.background = "#fff"
    button.style.cursor = "pointer"
    button.style.fontSize = "12px"
    button.addEventListener("click", () => onConfirm(option.value))
    chooser.appendChild(button)
  }
}

async function createWidget() {
  if (cleanupWidgetRuntime) {
    cleanupWidgetRuntime()
    cleanupWidgetRuntime = null
  }

  const existing = document.getElementById(WIDGET_ID)
  if (existing) existing.remove()

  const { host, panel } = makeWidgetContainer()
  panel.innerHTML = "<strong>CardPilot</strong><p style='margin-top:10px'>Analyzing checkout...</p>"
  document.documentElement.appendChild(host)

  const domain = window.location.hostname
  const cards = await loadUserCards()
  const pageText = document.body.innerText.slice(0, 5000)
  const basePrediction = await resolveCategory(domain, pageText)
  let isMinimized = false
  let activePrediction: CategoryPrediction = basePrediction
  let activeConfirmedCategory: CardCategory | undefined
  let lastDetectedAmount: number | null = null
  let renderInFlight = false
  let rerenderQueued = false
  let destroyed = false
  let amountWatcherInterval: number | null = null
  let mutationCheckTimer: number | null = null
  let amountMutationObserver: MutationObserver | null = null

  const queueRecommendation = (prediction: CategoryPrediction, confirmedCategory?: CardCategory) => {
    activePrediction = prediction
    activeConfirmedCategory = confirmedCategory

    if (renderInFlight) {
      rerenderQueued = true
      return
    }

    void runRecommendation(prediction, confirmedCategory)
  }

  const runRecommendation = async (prediction: CategoryPrediction, confirmedCategory?: CardCategory) => {
    if (destroyed) return
    renderInFlight = true
    try {
      const detectedAmount = detectAmount()
      if (typeof detectedAmount === "number") {
        lastDetectedAmount = detectedAmount
      }
      const amount = typeof detectedAmount === "number" ? detectedAmount : 1

      const recommendation = recommendCards({
        category: prediction.category,
        confidence: prediction.confidence,
        amount,
        cards
      })
      debugLogCardValues(cards, prediction.category, amount)

      const explanation = await generateExplanationWithAi({
        recommendation,
        category: prediction.category,
        confidence: prediction.confidence
      })

      const lowConfidence = prediction.confidence < 0.8
      const badge = lowConfidence
        ? `<span style="background:#fff1c8;color:#5f4d00;padding:2px 8px;border-radius:999px;font-size:12px;">Low confidence (${Math.round(prediction.confidence * 100)}%)</span>`
        : `<span style="background:#dff6e4;color:#0b5d31;padding:2px 8px;border-radius:999px;font-size:12px;">High confidence</span>`

      const alternativesMarkup = recommendation.alternatives
        .map((alt) => `<li>${alt.displayName}: ${formatRewardValue(alt.cardKey, alt.estimatedPoints, alt.estimatedValueUsd)}</li>`)
        .join("")

      const confirmedText = confirmedCategory
        ? `<div style="margin-top:8px;font-size:12px;color:#0b5d31;">Category confirmed: <strong>${confirmedCategory.replace("_", " ")}</strong></div>`
        : ""

      const showChoices = prediction.confidence < 0.6 && !confirmedCategory
      applyWidgetLayout(host, panel, isMinimized)

      if (isMinimized) {
        panel.innerHTML = `
          <button id="cardpilot-expand" type="button" style="border:none;background:transparent;color:#3b3328;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;gap:6px;">
            <span style="font-size:14px;">◀</span>
            <span>CardPilot</span>
          </button>
        `
        const expandButton = panel.querySelector("#cardpilot-expand")
        expandButton?.addEventListener("click", () => {
          isMinimized = false
          queueRecommendation(activePrediction, activeConfirmedCategory)
        })
        return
      }

      panel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:16px;">CardPilot</strong>
          <div style="display:flex;align-items:center;gap:6px;">
            ${badge}
            <button id="cardpilot-minimize" type="button" aria-label="Minimize CardPilot widget" style="border:1px solid #d9d0c4;background:#fff;border-radius:6px;padding:0 6px;height:22px;cursor:pointer;color:#6e6658;font-size:14px;line-height:1;">−</button>
          </div>
        </div>
        <div style="margin-top:10px;padding:10px;border:1px solid #d8ccb8;border-radius:10px;background:#fff7e8;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#6e6658;">Top card</div>
          <div style="margin-top:4px;font-size:17px;line-height:1.2;font-weight:700;color:#2a241d;">${recommendation.top.displayName}</div>
          <div style="margin-top:4px;font-size:13px;color:#5a5247;">Estimated rewards: <strong>${formatRewardValue(
            recommendation.top.cardKey,
            recommendation.top.estimatedPoints,
            recommendation.top.estimatedValueUsd
          )}</strong></div>
        </div>
        <p style="margin:10px 0 6px;font-size:14px;line-height:1.35;">${explanation}</p>
        ${recommendation.alternatives.length > 0 ? `<div style="margin-top:8px;font-size:13px;"><strong>Also strong:</strong><ul style="margin:6px 0 0 18px;padding:0;">${alternativesMarkup}</ul></div>` : ""}
        ${showChoices ? `<div style="margin-top:10px;"><div style="font-size:12px;margin-bottom:6px;color:#6e6658;">Confirm purchase category</div><div id="cardpilot-category-choices" style="display:flex;flex-wrap:wrap;gap:6px;"></div></div>` : ""}
        ${confirmedText}
      `

      const minimizeButton = panel.querySelector("#cardpilot-minimize")
      minimizeButton?.addEventListener("click", () => {
        isMinimized = true
        queueRecommendation(activePrediction, activeConfirmedCategory)
      })

      if (showChoices) {
        renderCategoryChoices(panel, (category) => {
          queueRecommendation({ category, confidence: 1, source: "ai" }, category)
        })
      }

      chrome.runtime.sendMessage({
        type: "log_recommendation_event",
        payload: {
          merchantName: detectMerchantName(),
          merchantDomain: domain,
          detectedCategory: confirmedCategory ?? prediction.category,
          confidence: prediction.confidence,
          recommendedCardKey: recommendation.top.cardKey,
          alternatives: recommendation.alternatives.map((card) => card.cardKey)
        }
      })
    } catch {
      panel.innerHTML = "<strong>CardPilot</strong><p style='margin-top:10px'>Unable to refresh recommendation right now.</p>"
    } finally {
      renderInFlight = false
      if (rerenderQueued && !destroyed) {
        rerenderQueued = false
        queueRecommendation(activePrediction, activeConfirmedCategory)
      }
    }
  }

  const maybeRefreshForAmountChange = () => {
    if (destroyed) return
    const nextAmount = detectAmount()
    if (typeof nextAmount !== "number") return
    if (lastDetectedAmount === null || Math.abs(nextAmount - lastDetectedAmount) >= 0.01) {
      queueRecommendation(activePrediction, activeConfirmedCategory)
    }
  }

  amountWatcherInterval = window.setInterval(() => {
    maybeRefreshForAmountChange()
  }, 1500)

  amountMutationObserver = new MutationObserver(() => {
    if (mutationCheckTimer !== null) return
    mutationCheckTimer = window.setTimeout(() => {
      mutationCheckTimer = null
      maybeRefreshForAmountChange()
    }, 250)
  })
  amountMutationObserver.observe(document.body, { childList: true, subtree: true, characterData: true })

  cleanupWidgetRuntime = () => {
    destroyed = true
    if (mutationCheckTimer !== null) {
      window.clearTimeout(mutationCheckTimer)
      mutationCheckTimer = null
    }
    if (amountWatcherInterval !== null) {
      window.clearInterval(amountWatcherInterval)
      amountWatcherInterval = null
    }
    if (amountMutationObserver) {
      amountMutationObserver.disconnect()
      amountMutationObserver = null
    }
  }

  queueRecommendation(basePrediction)
}

async function resolveCategory(domain: string, pageText: string): Promise<CategoryPrediction> {
  const [config, session] = await Promise.all([getAuthConfig(), getStoredSession()])
  if (config?.appUrl) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" }
      if (session?.accessToken) {
        headers.Authorization = `Bearer ${session.accessToken}`
      }

      const response = await fetch(`${config.appUrl.replace(/\/$/, "")}/api/category-resolve`, {
        method: "POST",
        headers,
        body: JSON.stringify({ domain, pageText })
      })
      if (response.ok) {
        const prediction = (await response.json()) as CategoryPrediction
        if (prediction.category && typeof prediction.confidence === "number") {
          return prediction
        }
      }
    } catch {
      // Fallback to local classifier.
    }
  }

  return classifyCategoryWithAi({ domain, pageText })
}

function init() {
  if (!hasCheckoutForm()) return
  void createWidget()
}

init()

const observer = new MutationObserver(() => {
  if (!document.getElementById(WIDGET_ID) && hasCheckoutForm()) {
    void createWidget()
  }
})

observer.observe(document.documentElement, { childList: true, subtree: true })
