import { dateValid, money, requireValid } from '../bom/bomValidation'
import { assetValue, funds, priceAt, tradeAmount } from './assets'
import type { AssetBook } from './assets'

export function validateAssets(book: AssetBook | undefined) {
  if (book === undefined) return
  requireValid(book && Array.isArray(book.accounts) && Array.isArray(book.prices), '자산관리 저장 형식을 확인하세요.')
  const validFund = (id: string) => funds.some(fund => fund.id === id)
  const lastPrice = new Map<string, string>()
  for (const price of book.prices) {
    requireValid(validFund(price.fund) && dateValid(price.date) && money(price.price) &&
      price.date > (lastPrice.get(price.fund) ?? ''), '펀드 기준가는 날짜별로 한 번씩 시간순으로 등록하세요.')
    lastPrice.set(price.fund, price.date)
  }
  const codes = new Set<string>()
  const ids = new Set<string>()
  for (const account of book.accounts) {
    requireValid(typeof account.id === 'string' && account.id && typeof account.code === 'string' && account.code.trim() &&
      !ids.has(account.id) && !codes.has(account.code) && Array.isArray(account.trades), '가상 계약번호와 자산 계좌를 확인하세요.')
    ids.add(account.id)
    codes.add(account.code)
    let lastDate = ''
    for (const trade of account.trades) {
      requireValid(typeof trade.id === 'string' && trade.id && !ids.has(trade.id) && dateValid(trade.date) &&
        trade.date >= lastDate && money(trade.amount), '거래일은 마지막 거래일 이후 또는 같은 날이어야 합니다.')
      if (trade.type === 'buy' || trade.type === 'sell') {
        requireValid(trade.fund && validFund(trade.fund) && money(trade.units) &&
          trade.price === priceAt(book, trade.fund, trade.date) && trade.amount === tradeAmount(trade.units, trade.price),
        '펀드, 거래 좌수와 적용 기준가를 확인하세요.')
      } else {
        requireValid((trade.type === 'deposit' || trade.type === 'withdraw') && trade.fund === '' &&
          trade.price === 0 && trade.units === 0, '현금 거래 유형을 확인하세요.')
      }
      ids.add(trade.id)
      lastDate = trade.date
    }
    assetValue(book, account)
  }
}
