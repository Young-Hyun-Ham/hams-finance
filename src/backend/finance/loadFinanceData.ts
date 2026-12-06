import type { Budget, Department, Expense, FinanceData } from '../../features/finance/financeTypes'

const periodPattern = /^\d{4}-(0[1-9]|1[0-2])$/
const datePattern = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isPeriod(value: unknown): value is string {
  return typeof value === 'string' && value.length === 7 && periodPattern.test(value)
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 10 || !datePattern.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isDepartment(value: unknown): value is Department {
  return isRecord(value) && isText(value.id) && isText(value.name)
}

function isBudget(value: unknown): value is Budget {
  return isRecord(value) && isPeriod(value.period) && isText(value.departmentId) && isAmount(value.amount)
}

function isExpense(value: unknown): value is Expense {
  return isRecord(value) && isText(value.id) && isDate(value.postingDate) &&
    isText(value.departmentId) && isText(value.account) &&
    typeof value.description === 'string' && isAmount(value.amount)
}

function invalidData(): never {
  throw new Error('Invalid finance sample data')
}

export function parseFinanceData(value: unknown): FinanceData {
  if (!isRecord(value) || value.currency !== 'KRW') invalidData()
  const { currency, periods, departments, budgets, expenses } = value
  if (!Array.isArray(periods) || !periods.length || !periods.every(isPeriod) ||
      !Array.isArray(departments) || !departments.every(isDepartment) ||
      !Array.isArray(budgets) || !budgets.every(isBudget) ||
      !Array.isArray(expenses) || !expenses.every(isExpense)) invalidData()

  const periodSet = new Set(periods)
  const departmentIds = new Set(departments.map(({ id }) => id))
  if (periodSet.size !== periods.length || departmentIds.size !== departments.length) invalidData()

  const budgetDepartments = new Map<string, Set<string>>()
  const budgetTotals = new Map<string, number>()
  for (const { period, departmentId, amount } of budgets) {
    if (!periodSet.has(period) || !departmentIds.has(departmentId)) invalidData()
    const ids = budgetDepartments.get(period) ?? new Set<string>()
    if (ids.has(departmentId)) invalidData()
    ids.add(departmentId)
    budgetDepartments.set(period, ids)
    addAmount(budgetTotals, period, amount)
  }

  const expenseIds = new Set<string>()
  const expenseTotals = new Map<string, number>()
  for (const { id, postingDate, departmentId, amount } of expenses) {
    const period = postingDate.slice(0, 7)
    if (expenseIds.has(id) || !budgetDepartments.get(period)?.has(departmentId)) invalidData()
    expenseIds.add(id)
    addAmount(expenseTotals, period, amount)
  }

  return { currency, periods: [...periods].sort().reverse(), departments, budgets, expenses }
}

function addAmount(totals: Map<string, number>, period: string, amount: number) {
  const total = (totals.get(period) ?? 0) + amount
  if (!Number.isSafeInteger(total)) invalidData()
  totals.set(period, total)
}

export async function loadFinanceData(signal: AbortSignal): Promise<FinanceData> {
  const response = await fetch(import.meta.env.BASE_URL + 'data/finance-sample.json', {
    signal,
    cache: 'no-cache',
  })
  if (!response.ok) throw new Error('Finance sample request failed')
  return parseFinanceData(await response.json())
}
