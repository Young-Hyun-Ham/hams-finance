import { isDate, parseFinanceData } from '../../backend/finance/loadFinanceData'
import { accountTypes, budgetSubjectTypes, legacyBudgetSubjectId } from './ledgerTypes'
import type { BudgetSubject, Entry, Ledger } from './ledgerTypes'

export const signedAmount = ({ side, amount }: Entry) => BigInt(amount) * (side === 'debit' ? 1n : -1n)

export function safeAmount(total: bigint) {
  const amount = Number(total)
  if (!Number.isSafeInteger(amount)) throw new Error('계산 금액이 안전한 정수 범위를 초과했습니다.')
  return amount
}

export type LegacyLedger = Omit<Ledger, 'schemaVersion' | 'budgetSubjects' | 'accounts' | 'vouchers'> & {
  schemaVersion: 1
  accounts: import('./ledgerTypes').Account[]
  vouchers: (Omit<Ledger['vouchers'][number], 'lines'> & { lines: Entry[] })[]
}

type Version2Ledger = Omit<Ledger, 'schemaVersion' | 'budgetSubjects' | 'accounts'> & {
  schemaVersion: 2
  budgetSubjects: Omit<BudgetSubject, 'parentId' | 'budgetAmount'>[]
  accounts: Omit<Ledger['accounts'][number], 'budgetSubjectId'>[]
}

export function validateLedger(value: unknown): Ledger
export function validateLedger(value: unknown, version: 1): LegacyLedger
export function validateLedger(value: unknown, version: 2): Version2Ledger
export function validateLedger(value: unknown, version: 3): Ledger
export function validateLedger(value: unknown, version: 1 | 2 | 3 | 4 = 4): Ledger | LegacyLedger | Version2Ledger {
  if (!value || typeof value !== 'object') throw new Error('저장된 원장 형식이 올바르지 않습니다.')
  const ledger = value as Ledger
  if ((value as { schemaVersion?: unknown }).schemaVersion !== version) throw new Error('지원하지 않는 원장 저장 버전입니다.')
  parseFinanceData({ ...ledger, expenses: [] })
  const { accounts, openingBalances, vouchers } = ledger
  if (!Number.isSafeInteger(ledger.revision) || ledger.revision < 0 ||
      !Array.isArray(accounts) || !Array.isArray(vouchers) || !isDate(openingBalances?.date)) {
    throw new Error('원장 데이터가 올바르지 않습니다.')
  }
  const accountMap = new Map(accounts.map(account => {
    if (!account || typeof account.id !== 'string' || !account.id ||
        typeof account.name !== 'string' || !account.name || typeof account.group !== 'string' ||
        !accountTypes.includes(account.type) || typeof account.budgeted !== 'boolean' ||
        (account.budgeted && account.type !== 'expense')) throw new Error('계정 정보가 올바르지 않습니다.')
    if (version >= 2 && typeof account.active !== 'boolean') throw new Error('계정 사용 상태를 확인하세요.')
    return [account.id, account]
  }))
  if (accountMap.size !== accounts.length) throw new Error('중복된 계정 코드가 있습니다.')

  const subjects = new Set<string>()
  if (version >= 2) {
    if (!Array.isArray(ledger.budgetSubjects)) throw new Error('예산과목 목록을 확인하세요.')
    for (const subject of ledger.budgetSubjects) {
      if (!subject || typeof subject.id !== 'string' || !subject.id.trim() ||
          typeof subject.name !== 'string' || !subject.name.trim() ||
          typeof subject.active !== 'boolean' || !budgetSubjectTypes.includes(subject.type) ||
          (subject.id === legacyBudgetSubjectId && (subject.active || subject.type !== 'unclassified')) ||
          subjects.has(subject.id)) throw new Error('예산과목 정보를 확인하세요.')
      subjects.add(subject.id)
    }
  }
  if (version >= 3) {
    const byId = new Map(ledger.budgetSubjects.map(subject => [subject.id, subject]))
    for (const subject of ledger.budgetSubjects) {
      if (subject.budgetAmount !== null && (!Number.isSafeInteger(subject.budgetAmount) || subject.budgetAmount < 0)) {
        throw new Error('예산액은 0원 이상의 원 단위 정수여야 합니다.')
      }
      if (subject.parentId === null) continue
      const parent = byId.get(subject.parentId)
      const root = parent?.parentId === null ? parent : byId.get(parent?.parentId ?? '')
      if (!parent || !root || root.parentId !== null || parent.type !== subject.type ||
          subject.type === 'unclassified') {
        throw new Error('같은 유형의 예산과목, 세목, 세세목 순서로 분류하세요.')
      }
    }
    for (const account of accounts) {
      if (account.budgetSubjectId !== null && (!account.budgeted || !subjects.has(account.budgetSubjectId) ||
          byId.get(account.budgetSubjectId)?.type === 'unclassified')) {
        throw new Error('계정과목에 연결된 예산과목을 확인하세요.')
      }
    }
  }

  function validateLines(lines: Entry[], opening: boolean) {
    if (!Array.isArray(lines) || (!opening && lines.length < 2)) throw new Error('분개를 두 행 이상 입력하세요.')
    let debit = 0n
    let credit = 0n
    let budgeted = false
    for (const line of lines) {
      const account = accountMap.get(line?.accountId)
      if (!account || (opening && (account.type === 'expense' || account.type === 'revenue'))) {
        throw new Error('분개의 계정을 확인하세요.')
      }
      if (!Number.isSafeInteger(line.amount) || line.amount <= 0) throw new Error('금액은 0원보다 큰 원 단위 정수여야 합니다.')
      if (line.side === 'debit') debit += BigInt(line.amount)
      else if (line.side === 'credit') credit += BigInt(line.amount)
      else throw new Error('차변 또는 대변을 지정하세요.')
      budgeted ||= account.budgeted
    }
    if (debit !== credit) throw new Error('차변과 대변의 합계가 다릅니다.')
    safeAmount(debit)
    return budgeted
  }

  validateLines(openingBalances.lines, true)
  const ids = new Set<string>()
  const numbers = new Set<string>()
  const departments = new Set(ledger.departments.map(item => item.id))
  for (const voucher of vouchers) {
    if (!voucher || typeof voucher.id !== 'string' || !voucher.id.trim() ||
        typeof voucher.number !== 'string' || !voucher.number.trim() ||
        ids.has(voucher.id) || numbers.has(voucher.number)) throw new Error('전표번호 또는 식별자가 올바르지 않습니다.')
    if (!isDate(voucher.postingDate) || voucher.postingDate < openingBalances.date ||
        !ledger.periods.includes(voucher.postingDate.slice(0, 7))) throw new Error('원장 적용일 이후의 유효한 전기일을 입력하세요.')
    if (typeof voucher.description !== 'string' || typeof voucher.departmentId !== 'string' ||
        (voucher.departmentId && !departments.has(voucher.departmentId))) throw new Error('전표의 부서와 적요를 확인하세요.')
    if (validateLines(voucher.lines, false) && !voucher.departmentId) throw new Error('집행 비용 전표의 부서를 선택하세요.')
    if (version >= 2) {
      const lineIds = new Set<string>()
      voucher.lines.forEach((line, index) => {
        if (typeof line.id !== 'string' || !line.id.trim() || lineIds.has(line.id)) {
          throw new Error('중복되거나 유효하지 않은 분개 행입니다.')
        }
        if (accountMap.get(line.accountId)?.budgeted
          ? !subjects.has(line.budgetSubjectId ?? '')
          : line.budgetSubjectId !== null) {
          throw new Error(`분개 ${index + 1}행의 예산과목을 확인하세요.`)
        }
        lineIds.add(line.id)
      })
    }
    ids.add(voucher.id)
    numbers.add(voucher.number)
  }
  if (version === 4) validateInsuranceVouchers(ledger)
  return ledger
}

function validateInsuranceVouchers(ledger: Ledger) {
  const events = new Map<string, Ledger['vouchers'][number]>()
  const last = new Map<string, string>()
  for (const voucher of ledger.vouchers) {
    const request = voucher.insurance
    if (!request) {
      if (voucher.originalVoucherId !== undefined) throw new Error('전표 출처가 없습니다.')
      continue
    }
    const original = events.get(request.original)
    const approval = events.get(request.approval)
    if (events.has(request.eventId) || request.eventId !== request.sourceId + ':' + request.type || !request.claimId ||
      !['claimApproval', 'claimPayment', 'claimReversal'].includes(request.type) || request.mapping !== 1 || request.currency !== 'KRW' ||
      request.previous !== (last.get(request.claimId) ?? '') || !isDate(request.businessDate) ||
      request.postingDate < request.businessDate || request.postingDate !== voucher.postingDate ||
      request.departmentId !== voucher.departmentId || !request.departmentId || voucher.lines.length !== 2 ||
      !voucher.lines.some(line => line.side === 'debit' && line.accountId === request.debit && line.amount === request.amount) ||
      !voucher.lines.some(line => line.side === 'credit' && line.accountId === request.credit && line.amount === request.amount) ||
      (request.type === 'claimApproval' ? !!request.previous || !!request.approval : approval?.insurance?.claimId !== request.claimId ||
        approval.insurance.type !== 'claimApproval') ||
      (request.type === 'claimReversal' ? !original || original.id !== voucher.originalVoucherId ||
        original.insurance?.type !== 'claimPayment' || original.insurance.claimId !== request.claimId :
        !!request.original || voucher.originalVoucherId !== undefined)) throw new Error('보험 전표 출처를 확인하세요.')
    events.set(request.eventId, voucher)
    last.set(request.claimId, request.eventId)
  }
}
