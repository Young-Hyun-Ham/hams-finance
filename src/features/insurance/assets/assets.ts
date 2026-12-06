export const funds = [
  { id: 'bond', name: '가상 채권형 펀드', initialPrice: 1000 },
  { id: 'equity', name: '가상 주식형 펀드', initialPrice: 1000 },
] as const

export type FundId = typeof funds[number]['id']
export const fundNames = Object.fromEntries(funds.map(fund => [fund.id, fund.name])) as Record<FundId, string>
export const tradeNames = { deposit: '투자금 입금', buy: '펀드 매수', sell: '펀드 환매', withdraw: '현금 출금' } as const
export type TradeType = keyof typeof tradeNames
export interface FundPrice { fund: FundId; date: string; price: number }
export interface AssetTrade {
  id: string
  type: TradeType
  date: string
  amount: number
  units: number
  fund: FundId | ''
  price: number
}
export interface AssetAccount { id: string; code: string; trades: AssetTrade[] }
export interface AssetBook { accounts: AssetAccount[]; prices: FundPrice[] }
export const emptyAssetBook: AssetBook = { accounts: [], prices: [] }

export function priceAt(book: AssetBook, fund: FundId, date?: string) {
  return book.prices.findLast(row => row.fund === fund && (!date || row.date <= date))?.price ??
    funds.find(row => row.id === fund)!.initialPrice
}

function safe(value: bigint) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('현금 잔액·보유 좌수 또는 금액 범위를 확인하세요.')
  return Number(value)
}

export function assetBalance(account: AssetAccount) {
  let cash = 0
  const units: Record<FundId, number> = { bond: 0, equity: 0 }
  for (const trade of account.trades) {
    const incoming = trade.type === 'deposit' || trade.type === 'sell'
    cash = safe(BigInt(cash) + BigInt(trade.amount) * (incoming ? 1n : -1n))
    if (trade.fund) units[trade.fund] = safe(BigInt(units[trade.fund]) + BigInt(trade.units) * (trade.type === 'buy' ? 1n : -1n))
  }
  return { cash, units }
}

export function tradeAmount(units: number, price: number) {
  return safe(BigInt(units) * BigInt(price))
}

export function assetValue(book: AssetBook, account: AssetAccount) {
  const balance = assetBalance(account)
  const holdings = funds.map(fund => ({
    ...fund, units: balance.units[fund.id], price: priceAt(book, fund.id),
    value: tradeAmount(balance.units[fund.id], priceAt(book, fund.id)),
  }))
  return { ...balance, holdings, total: safe(holdings.reduce((sum, row) => sum + BigInt(row.value), BigInt(balance.cash))) }
}
