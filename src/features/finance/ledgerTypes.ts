import type { PostingRequest } from '../insurance/accounting/postingTypes'
import type { FinanceData } from './financeTypes'

export const premiumRevenueAccount = 'INS-PREMIUM'

export const accountTypes = ['asset', 'liability', 'equity', 'revenue', 'expense'] as const
export type AccountType = typeof accountTypes[number]
export const accountTypeLabels: Record<AccountType, string> = {
  asset: '자산', liability: '부채', equity: '자본', revenue: '수익', expense: '비용',
}
export const budgetSubjectTypes = ['operating', 'project', 'unclassified'] as const
export const budgetSubjectLabels = { operating: '운영', project: '사업', unclassified: '미분류' }
export const legacyBudgetSubjectId = 'LEGACY-UNCLASSIFIED'

export interface BudgetSubject {
  id: string
  name: string
  type: typeof budgetSubjectTypes[number]
  active: boolean
  parentId: string | null
  budgetAmount: number | null
}

export const budgetLevels = ['예산과목', '세목', '세세목'] as const

export function budgetPath(subjects: BudgetSubject[], subject: BudgetSubject) {
  const parent = subjects.find(item => item.id === subject.parentId)
  const root = parent && subjects.find(item => item.id === parent.parentId)
  return root ? [root, parent, subject] : parent ? [parent, subject] : [subject]
}

export function budgetLabel(subjects: BudgetSubject[], subject: BudgetSubject) {
  return budgetPath(subjects, subject).map(item => item.name).join(' › ') + ` (${subject.id})`
}

export function budgetActive(subjects: BudgetSubject[], subject: BudgetSubject) {
  return budgetPath(subjects, subject).every(item => item.active)
}

export interface Account {
  id: string
  name: string
  type: AccountType
  group: string
  budgeted: boolean
}
export interface Entry {
  accountId: string
  side: 'debit' | 'credit'
  amount: number
}
export interface VoucherEntry extends Entry {
  id: string
  budgetSubjectId: string | null
}
export interface VoucherInput {
  postingDate: string
  departmentId: string
  description: string
  lines: VoucherEntry[]
}
export interface Voucher extends VoucherInput {
  id: string
  number: string
  insurance?: PostingRequest
  originalVoucherId?: string
}
export interface Ledger extends Omit<FinanceData, 'expenses'> {
  schemaVersion: 4
  revision: number
  budgetSubjects: BudgetSubject[]
  accounts: (Account & { active: boolean, budgetSubjectId: string | null })[]
  openingBalances: { date: string, lines: Entry[] }
  vouchers: Voucher[]
}
