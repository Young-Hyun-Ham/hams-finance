import { validateLedger } from '../../features/finance/financeValidation'
import { legacyBudgetSubjectId } from '../../features/finance/ledgerTypes'
import type { Ledger } from '../../features/finance/ledgerTypes'

export function migrateLedger(value: unknown, version: 1 | 2 | 3): Ledger {
  if (version === 3) {
    const previous = validateLedger(value, 3)
    return validateLedger({ ...previous, schemaVersion: 4, revision: previous.revision + 1 })
  }
  const previous = version === 1 ? upgradeVersion1(value) : validateLedger(value, 2)
  const assignments = new Map<string, Set<string>>()
  const activeIds = new Set(previous.budgetSubjects.filter(subject => subject.active && subject.type !== 'unclassified').map(subject => subject.id))
  for (const voucher of previous.vouchers) {
    for (const line of voucher.lines) {
      if (!line.budgetSubjectId) continue
      const ids = assignments.get(line.accountId) ?? new Set<string>()
      ids.add(line.budgetSubjectId)
      assignments.set(line.accountId, ids)
    }
  }
  return validateLedger({
    ...previous, schemaVersion: 4, revision: previous.revision + 1,
    budgetSubjects: previous.budgetSubjects.map(subject => ({ ...subject, parentId: null, budgetAmount: null })),
    accounts: previous.accounts.map(account => {
      const ids = assignments.get(account.id)
      const [id] = ids ?? []
      return { ...account, budgetSubjectId: ids?.size === 1 && activeIds.has(id) ? id : null }
    }),
  })
}

function upgradeVersion1(value: unknown) {
  const legacy = validateLedger(value, 1)
  const budgeted = new Set(legacy.accounts.filter(account => account.budgeted).map(account => account.id))
  const vouchers = legacy.vouchers.map(voucher => ({
    ...voucher,
    lines: voucher.lines.map((line, index) => ({
      ...line, id: String(index + 1),
      budgetSubjectId: budgeted.has(line.accountId) ? legacyBudgetSubjectId : null,
    })),
  }))
  return validateLedger({
    ...legacy, schemaVersion: 2, vouchers,
    accounts: legacy.accounts.map(account => ({ ...account, active: true })),
    budgetSubjects: vouchers.some(voucher => voucher.lines.some(line => line.budgetSubjectId)) ? [
      { id: legacyBudgetSubjectId, name: '기존 집행(미분류)', type: 'unclassified', active: false },
    ] : [],
  }, 2)
}
