import type { CardCatalogEntry, RewardCurrency } from "./types"

export const CPP_BY_CURRENCY: Record<RewardCurrency, number> = {
  UR: 0.015,
  MR: 0.015,
  TYP: 0.013,
  C1: 0.013,
  CASHBACK: 0.01
}

export const TOP_20_CARDS: CardCatalogEntry[] = [
  {
    cardKey: "chase_sapphire_reserve",
    displayName: "Chase Sapphire Reserve",
    issuer: "chase",
    network: "visa",
    rewardCurrency: "UR",
    multipliers: { travel: 3, dining: 3, other: 1 }
  },
  {
    cardKey: "chase_sapphire_preferred",
    displayName: "Chase Sapphire Preferred",
    issuer: "chase",
    network: "visa",
    rewardCurrency: "UR",
    multipliers: { travel: 2, dining: 3, online_retail: 1, other: 1 }
  },
  {
    cardKey: "chase_freedom_unlimited",
    displayName: "Chase Freedom Unlimited",
    issuer: "chase",
    network: "visa",
    rewardCurrency: "UR",
    multipliers: { dining: 3, drugstore: 3, other: 1.5 }
  },
  {
    cardKey: "chase_freedom_flex",
    displayName: "Chase Freedom Flex",
    issuer: "chase",
    network: "mastercard",
    rewardCurrency: "UR",
    multipliers: { dining: 3, drugstore: 3, travel: 1, other: 1 }
  },
  {
    cardKey: "amex_gold",
    displayName: "American Express Gold",
    issuer: "amex",
    network: "amex",
    rewardCurrency: "MR",
    multipliers: { dining: 4, grocery: 4, other: 1 }
  },
  {
    cardKey: "amex_platinum",
    displayName: "American Express Platinum",
    issuer: "amex",
    network: "amex",
    rewardCurrency: "MR",
    multipliers: { travel: 5, other: 1 }
  },
  {
    cardKey: "amex_blue_cash_preferred",
    displayName: "Blue Cash Preferred",
    issuer: "amex",
    network: "amex",
    rewardCurrency: "CASHBACK",
    multipliers: { grocery: 6, gas: 3, other: 1 }
  },
  {
    cardKey: "amex_blue_cash_everyday",
    displayName: "Blue Cash Everyday",
    issuer: "amex",
    network: "amex",
    rewardCurrency: "CASHBACK",
    multipliers: { grocery: 3, gas: 3, online_retail: 3, other: 1 }
  },
  {
    cardKey: "capital_one_venture_x",
    displayName: "Capital One Venture X",
    issuer: "capital_one",
    network: "visa",
    rewardCurrency: "C1",
    multipliers: { travel: 2, other: 2 }
  },
  {
    cardKey: "capital_one_venture",
    displayName: "Capital One Venture Rewards",
    issuer: "capital_one",
    network: "visa",
    rewardCurrency: "C1",
    multipliers: { other: 2 }
  },
  {
    cardKey: "capital_one_savor",
    displayName: "Capital One Savor",
    issuer: "capital_one",
    network: "mastercard",
    rewardCurrency: "CASHBACK",
    multipliers: { dining: 3, grocery: 3, other: 1 }
  },
  {
    cardKey: "citi_strata_premier",
    displayName: "Citi Strata Premier",
    issuer: "citi",
    network: "mastercard",
    rewardCurrency: "TYP",
    multipliers: { travel: 3, dining: 3, grocery: 3, gas: 3, other: 1 }
  },
  {
    cardKey: "citi_double_cash",
    displayName: "Citi Double Cash",
    issuer: "citi",
    network: "mastercard",
    rewardCurrency: "TYP",
    multipliers: { other: 2 }
  },
  {
    cardKey: "citi_custom_cash",
    displayName: "Citi Custom Cash",
    issuer: "citi",
    network: "mastercard",
    rewardCurrency: "TYP",
    multipliers: { other: 1 }
  },
  {
    cardKey: "wells_fargo_autograph",
    displayName: "Wells Fargo Autograph",
    issuer: "other",
    network: "visa",
    rewardCurrency: "CASHBACK",
    multipliers: { travel: 3, dining: 3, gas: 3, other: 1 }
  },
  {
    cardKey: "wells_fargo_active_cash",
    displayName: "Wells Fargo Active Cash",
    issuer: "other",
    network: "visa",
    rewardCurrency: "CASHBACK",
    multipliers: { other: 2 }
  },
  {
    cardKey: "discover_it_cash_back",
    displayName: "Discover it Cash Back",
    issuer: "other",
    network: "discover",
    rewardCurrency: "CASHBACK",
    multipliers: { other: 1 }
  },
  {
    cardKey: "boa_customized_cash",
    displayName: "Bank of America Customized Cash Rewards",
    issuer: "other",
    network: "visa",
    rewardCurrency: "CASHBACK",
    multipliers: { online_retail: 3, gas: 3, dining: 2, other: 1 }
  },
  {
    cardKey: "boa_unlimited_cash",
    displayName: "Bank of America Unlimited Cash Rewards",
    issuer: "other",
    network: "visa",
    rewardCurrency: "CASHBACK",
    multipliers: { other: 1.5 }
  },
  {
    cardKey: "us_bank_altitude_reserve",
    displayName: "U.S. Bank Altitude Reserve",
    issuer: "other",
    network: "visa",
    rewardCurrency: "CASHBACK",
    multipliers: { travel: 3, other: 1 }
  }
]

export const CARD_CATALOG_BY_KEY = new Map(TOP_20_CARDS.map((card) => [card.cardKey, card]))
