import { checkPosting, findPosting, postingResult } from './claimPosting'
import { validateLedger } from '../../features/finance/financeValidation'
import { budgetActive, legacyBudgetSubjectId } from '../../features/finance/ledgerTypes'
import type { Ledger, Voucher, VoucherInput } from '../../features/finance/ledgerTypes'
import { financeSeed } from './financeSeed'
import { migrateLedger } from './financeMigration'
import type { FinanceRepository, MasterChange } from './financeRepository'

const key = 'hams-finance:ledger'

function readRaw() {
  try { return localStorage.getItem(key) }
  catch { throw new Error('브라우저 저장소에 접근할 수 없습니다.') }
}

function read() {
  for (;;) {
    const raw = readRaw()
    if (raw === null) return null
    const value = parse(raw)
    if (typeof value !== 'object' || value === null || !('schemaVersion' in value) ||
        (value.schemaVersion !== 1 && value.schemaVersion !== 2 && value.schemaVersion !== 3)) {
      return validateLedger(value)
    }
    const migrated = migrateLedger(value, value.schemaVersion)
    if (readRaw() === raw) return write(migrated)
  }
}

function parse(raw: string) {
  let value: unknown
  try { value = JSON.parse(raw) }
  catch { throw new Error('저장된 원장 JSON을 읽을 수 없습니다.') }
  return value
}

function write(ledger: Ledger) {
  validateLedger(ledger)
  try { localStorage.setItem(key, JSON.stringify(ledger)) }
  catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      throw new Error('브라우저 저장 공간이 부족합니다.', { cause: error })
    }
    throw new Error('브라우저 저장소에 쓸 수 없습니다.', { cause: error })
  }
  return ledger
}

function change(revision: number, update: (ledger: Ledger) => Ledger) {
  const ledger = read()
  if (!ledger || ledger.revision !== revision) throw new Error('원장이 변경되었습니다. 최신 데이터를 확인한 뒤 다시 편집하세요.')
  const updated = update(ledger)
  const { vouchers } = updated
  const periods = [...new Set([...ledger.periods, ...vouchers.map(item => item.postingDate.slice(0, 7))])].sort().reverse()
  return write({ ...updated, periods, revision: revision + 1 })
}

function existing(ledger: Ledger, id: string) {
  const voucher = ledger.vouchers.find(item => item.id === id)
  if (!voucher) throw new Error('선택한 전표를 찾을 수 없습니다.')
  if (voucher.insurance) throw new Error('보험 전표는 수정하거나 삭제할 수 없습니다.')
  return voucher
}

function checkActiveLines(ledger: Ledger, input: VoucherInput, original?: Voucher) {
  const originalLines = new Map(original?.lines.map(line => [line.id, line]))
  input.lines.forEach((line, index) => {
    const account = ledger.accounts.find(item => item.id === line.accountId)
    const subject = ledger.budgetSubjects.find(item => item.id === line.budgetSubjectId)
    if (account?.active !== false && (!subject || budgetActive(ledger.budgetSubjects, subject))) return
    const old = originalLines.get(line.id)
    if (old && original?.postingDate === input.postingDate && original.departmentId === input.departmentId &&
        old.accountId === line.accountId && old.budgetSubjectId === line.budgetSubjectId &&
        old.side === line.side && old.amount === line.amount) return
    throw new Error(`분개 ${index + 1}행의 사용 중지 과목을 활성 과목으로 변경하세요.`)
  })
}

export function masterReferenced(ledger: Ledger, kind: MasterChange['kind'], id: string) {
  return kind === 'accounts'
    ? ledger.openingBalances.lines.some(line => line.accountId === id) ||
      ledger.vouchers.some(voucher => voucher.lines.some(line => line.accountId === id))
    : ledger.vouchers.some(voucher => voucher.lines.some(line => line.budgetSubjectId === id)) ||
      ledger.accounts.some(account => account.budgetSubjectId === id) ||
      ledger.budgetSubjects.some(subject => subject.parentId === id)
}

function changeMaster(ledger: Ledger, { kind, id, item }: MasterChange): Ledger {
  const current = ledger[kind].find(subject => subject.id === id)
  if (id !== undefined && !current) throw new Error('선택한 과목을 찾을 수 없습니다.')
  const referenced = id !== undefined && masterReferenced(ledger, kind, id)
  if (!item) {
    if (referenced) throw new Error('참조 중인 과목입니다. 사용 중지로 변경하세요.')
    return kind === 'accounts'
      ? { ...ledger, accounts: ledger.accounts.filter(subject => subject.id !== id) }
      : { ...ledger, budgetSubjects: ledger.budgetSubjects.filter(subject => subject.id !== id) }
  }

  const code = id ?? item.id.trim()
  const name = item.name.trim()
  if (!code || !name) throw new Error('코드와 이름을 입력하세요.')
  if (id === undefined && ledger[kind].some(subject => subject.id.trim().toUpperCase() === code.toUpperCase())) {
    throw new Error('이미 등록된 과목 코드입니다.')
  }
  if (referenced && current && (item.type !== current.type ||
      ('group' in item && 'group' in current &&
        (item.group !== current.group || item.budgeted !== current.budgeted)) ||
      ('parentId' in item && 'parentId' in current && item.parentId !== current.parentId))) {
    throw new Error('참조 중인 과목의 분류는 변경할 수 없습니다.')
  }
  if (kind === 'accounts' && 'group' in item) {
    const subject = ledger.budgetSubjects.find(subject => subject.id === item.budgetSubjectId)
    if (item.budgeted && (!subject || (item.active && !budgetActive(ledger.budgetSubjects, subject)))) {
      throw new Error('예산 집행 대상 계정에 사용할 예산과목을 선택하세요.')
    }
    const group = referenced && current && 'group' in current ? current.group : item.group.trim()
    if (!group && (!current || ('group' in current && current.group !== group))) {
      throw new Error('재무제표 표시 그룹을 입력하세요.')
    }
    const account = { ...item, id: code, name, group }
    return { ...ledger, accounts: [...ledger.accounts.filter(subject => subject.id !== id), account] }
  }
  if (kind === 'budgetSubjects' && !('group' in item)) {
    if (item.budgetAmount === null && (!current || !('parentId' in current) || current.budgetAmount !== null)) {
      throw new Error('예산액을 입력하세요.')
    }
    if (code.toUpperCase() === legacyBudgetSubjectId && (!current || item.active)) {
      throw new Error('미분류 이관 코드는 예약되어 있으며 활성화할 수 없습니다.')
    }
    if (item.type === 'unclassified' && code !== legacyBudgetSubjectId) {
      throw new Error('미분류 유형은 이관 과목에만 사용할 수 있습니다.')
    }
    return { ...ledger, budgetSubjects: [...ledger.budgetSubjects.filter(subject => subject.id !== id), { ...item, id: code, name }] }
  }
  throw new Error('과목 형식이 올바르지 않습니다.')
}

function nextNumber(ledger: Ledger) {
  let sequence = ledger.revision + 1
  let number = 'V-' + String(sequence).padStart(5, '0')
  while (ledger.vouchers.some(row => row.id === number || row.number === number)) {
    number = 'V-' + String(++sequence).padStart(5, '0')
  }
  return number
}

function isOriginalSample(ledger: Ledger) {
  return ledger.revision === 0 && ledger.vouchers.length === 5 &&
    ledger.vouchers.some(row => row.id === 'REV-001' && row.description === '샘플 매출') &&
    ledger.vouchers.some(row => row.id === 'LOAN-001' && row.description === '샘플 단기 차입')
}

export const financeRepository: FinanceRepository = {
  async load(signal) {
    const stored = read()
    if (stored && !isOriginalSample(stored)) return stored
    const seed = await financeSeed(signal)
    signal.throwIfAborted()
    const current = read()
    if (!current) return write(seed)
    if (isOriginalSample(current)) return write({ ...seed, revision: current.revision + 1 })
    return current
  },
  createVoucher(input, revision) {
    return change(revision, ledger => {
      checkActiveLines(ledger, input)
      const number = nextNumber(ledger)
      return { ...ledger, vouchers: [...ledger.vouchers, { ...input, id: number, number }] }
    })
  },
  updateVoucher(id, input, revision) {
    return change(revision, ledger => {
      const original = existing(ledger, id)
      checkActiveLines(ledger, input, original)
      return { ...ledger, vouchers: ledger.vouchers.map(item => item.id === id ? { ...original, ...input } : item) }
    })
  },
  deleteVoucher(id, revision) {
    return change(revision, ledger => {
      existing(ledger, id)
      return { ...ledger, vouchers: ledger.vouchers.filter(item => item.id !== id) }
    })
  },
  changeMaster(input, revision) {
    return change(revision, ledger => changeMaster(ledger, input))
  },
  lookupClaim(eventId) {
    const ledger = read()
    if (!ledger) throw new Error('재무 원장을 불러온 뒤 전기하세요.')
    const voucher = findPosting(ledger, eventId)
    return voucher ? postingResult(voucher) : undefined
  },
  postClaim(request) {
    const ledger = read()
    if (!ledger) throw new Error('재무 원장을 불러온 뒤 전기하세요.')
    const { existing, original } = checkPosting(ledger, request)
    if (existing) return { ledger, result: postingResult(existing) }
    const number = nextNumber(ledger)
    const voucher: Voucher = { id: number, number, insurance: request,
      ...(original ? { originalVoucherId: original.id } : {}), postingDate: request.postingDate,
      departmentId: request.departmentId, description: '보험금 ' + request.type + ' · ' + request.claimId,
      lines: (['debit', 'credit'] as const).map(side => ({ id: side, side, accountId: request[side],
        amount: request.amount, budgetSubjectId: null })) }
    const saved = change(ledger.revision, current => ({ ...current, vouchers: [...current.vouchers, voucher] }))
    return { ledger: saved, result: postingResult(voucher) }
  },
  subscribe(listener) {
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) listener()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  },
}
