import type { Ledger } from './ledgerTypes'
import { safeAmount } from './financeValidation'
import type { Budget, Expense } from './financeTypes'

const numberFormat = new Intl.NumberFormat('ko-KR')
const percentFormat = new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: 1 })

export function formatAmount(value: number) {
  return numberFormat.format(value) + '원'
}

export function summarize(budgets: Budget[], expenses: Expense[]) {
  const budget = budgets.reduce((total, row) => total + row.amount, 0)
  const spent = safeAmount(expenses.reduce((total, row) => total + BigInt(row.amount), 0n))
  return {
    budget,
    spent,
    remaining: safeAmount(BigInt(budget) - BigInt(spent)),
    rate: budget === 0 ? '—' : percentFormat.format(spent / budget),
  }
}

export function expenseRows(ledger: Ledger, period: string, department: string, all = false): Expense[] {
  const accounts = new Map(ledger.accounts.map(account => [account.id, account]))
  return ledger.vouchers.filter(voucher =>
    voucher.postingDate.startsWith(period) && (!department || voucher.departmentId === department),
  ).flatMap(voucher => {
    const budgetLines = voucher.lines.filter(line => accounts.get(line.accountId)?.budgeted)
    if (!all && !budgetLines.length) return []
    const lines = all ? voucher.lines : budgetLines
    const amount = lines.reduce((sum, line) => {
      if (line.side === 'debit') return sum + line.amount
      return all ? sum : sum - line.amount
    }, 0)
    return [{ id: voucher.id, postingDate: voucher.postingDate, departmentId: voucher.departmentId,
      description: voucher.description, account: [...new Set(lines.map(line => accounts.get(line.accountId)?.name))].join(', '), amount }]
  })
}