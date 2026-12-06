import type { AccountType, Entry, Ledger } from './ledgerTypes'
import { safeAmount, signedAmount } from './financeValidation'

export function monthEnd(period: string) {
  const [year, month] = period.split('-').map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year, month, 0)
  return period + '-' + date.getUTCDate()
}

function balances(ledger: Ledger, lines: Entry[]) {
  const amounts = new Map<string, bigint>()
  for (const line of lines) amounts.set(line.accountId, (amounts.get(line.accountId) ?? 0n) + signedAmount(line))
  return ledger.accounts.map(account => ({
    ...account, amount: (amounts.get(account.id) ?? 0n) * (account.type === 'asset' || account.type === 'expense' ? 1n : -1n),
  }))
}

type Rows = ReturnType<typeof balances>
function total(rows: Rows, type: AccountType) {
  return rows.reduce((sum, row) => sum + (row.type === type ? row.amount : 0n), 0n)
}
function profit(rows: Rows) {
  return total(rows, 'revenue') - total(rows, 'expense')
}
function section(rows: Rows, type: AccountType) {
  return { rows: rows.filter(row => row.type === type).map(row => ({ ...row, amount: safeAmount(row.amount) })),
    total: safeAmount(total(rows, type)) }
}

export function incomeStatement(ledger: Ledger, period: string, department: string) {
  const vouchers = ledger.vouchers.filter(item => item.postingDate.startsWith(period) && (!department || item.departmentId === department))
  const rows = balances(ledger, vouchers.flatMap(item => item.lines))
  return { revenue: section(rows, 'revenue'), expense: section(rows, 'expense'), profit: safeAmount(profit(rows)), empty: !vouchers.length }
}

export function balanceSheet(ledger: Ledger, date: string) {
  if (date < ledger.openingBalances.date) return null
  const yearStart = date.slice(0, 4) + '-01-01'
  const vouchers = ledger.vouchers.filter(item => item.postingDate <= date)
  const current = profit(balances(ledger, vouchers.filter(item => item.postingDate >= yearStart).flatMap(item => item.lines)))
  const prior = profit(balances(ledger, vouchers.filter(item => item.postingDate < yearStart).flatMap(item => item.lines)))
  const rows = balances(ledger, [...ledger.openingBalances.lines, ...vouchers.flatMap(item => item.lines)])
  const equity = total(rows, 'equity') + prior + current
  return {
    asset: section(rows, 'asset'), liability: section(rows, 'liability'), equity: section(rows, 'equity'),
    liabilityEquityTotal: safeAmount(total(rows, 'liability') + equity),
    equityTotal: safeAmount(equity), prior: safeAmount(prior), current: safeAmount(current),
    difference: safeAmount(total(rows, 'asset') - total(rows, 'liability') - equity),
  }
}
