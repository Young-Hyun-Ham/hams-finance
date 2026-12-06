import { loadFinanceData } from './loadFinanceData'
import { premiumRevenueAccount } from '../../features/finance/ledgerTypes'
import type { Account, Ledger, Voucher } from '../../features/finance/ledgerTypes'

export async function financeSeed(signal: AbortSignal): Promise<Ledger> {
  const { expenses, ...base } = await loadFinanceData(signal)
  const accounts: Account[] = [
    { id: 'CLM-EXP', name: '보험금 비용', type: 'expense', group: '비용', budgeted: false },
    { id: 'CLM-PAYABLE', name: '보험금 미지급금', type: 'liability', group: '유동부채', budgeted: false },
    { id: '101', name: '현금', type: 'asset', group: '유동자산', budgeted: false },
    { id: 'INS-RECEIVABLE', name: '보험료 미수금', type: 'asset', group: '유동자산', budgeted: false },
    { id: premiumRevenueAccount, name: '보험료 수익', type: 'revenue', group: '보험료 수익', budgeted: false },
    ...[...new Set(expenses.map(expense => expense.account))].map((name, index): Account =>
      ({ id: String(501 + index), name, type: 'expense', group: '비용', budgeted: true })),
  ]
  const vouchers: Voucher[] = expenses.map(({ id, postingDate, departmentId, account, description, amount }) => ({
    id, number: id, postingDate, departmentId, description,
    lines: [
      { id: '1', budgetSubjectId: account === '보험 모집 수수료' ? 'PROJECT' : 'OPERATING', accountId: accounts.find(item => item.name === account && item.budgeted)!.id, side: 'debit', amount },
      { id: '2', budgetSubjectId: null, accountId: '101', side: 'credit', amount },
    ],
  }))
  for (const [id, day, description, debit, credit, amount] of [
    ['PREMIUM-001', '02', '가상 재산보험 판매 · 보험료 청구', 'INS-RECEIVABLE', premiumRevenueAccount, 20000000],
    ['RECEIPT-001', '03', '가상 재산보험료 수납', '101', 'INS-RECEIVABLE', 18000000],
    ['CLAIM-001', '21', '가상 재산보험 보험금 승인', 'CLM-EXP', 'CLM-PAYABLE', 1200000],
    ['PAYMENT-001', '23', '가상 재산보험 보험금 부분 지급', 'CLM-PAYABLE', '101', 800000],
  ] as const) {
    vouchers.push({ id, number: id, postingDate: '2026-11-' + day, description, departmentId: 'OPS', lines: [
      { id: '1', budgetSubjectId: null, accountId: debit, side: 'debit', amount },
      { id: '2', budgetSubjectId: null, accountId: credit, side: 'credit', amount },
    ] })
  }
  return { ...base, schemaVersion: 4, revision: 0,
    accounts: accounts.map(account => ({
      ...account, active: true,
      budgetSubjectId: account.budgeted ? (account.name === '보험 모집 수수료' ? 'PROJECT' : 'OPERATING') : null,
    })), vouchers,
    budgetSubjects: [
      { id: 'OPERATING', name: '운영비', type: 'operating', active: true, parentId: null, budgetAmount: null },
      { id: 'PROJECT', name: '사업비', type: 'project', active: true, parentId: null, budgetAmount: null },
    ], openingBalances: {
    date: '2026-01-01', lines: [],
  } }
}
