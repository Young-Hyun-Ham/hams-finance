import type { Bom } from '../bom/bomTypes'
import { dateValid, money, requireValid } from '../bom/bomValidation'
import { field } from '../bom/commands'
import type { ClaimEventType, PostingRequest, PostingResult } from '../accounting/postingTypes'

export const claimSections = { claims: '사고 접수', assessments: '심사', payments: '보험금 지급' } as const
export type ClaimSection = keyof typeof claimSections

export interface Claim {
  id: string
  code: string
  contract: string
  policy: string
  coverage: string
  accident: string
  date: string
  description: string
  confirmed: boolean
}
export interface Assessment {
  id: string
  claim: string
  date: string
  loss: number
  amount: number
  reason: string
  confirmed: boolean
  basis: { insured: number; limit: number; deductible: number; eligible: number; rule: 1 }
}
export interface Payment {
  id: string
  claim: string
  assessment: string
  date: string
  amount: number
  reference: string
  original: string
  reason: string
  confirmed: boolean
}
export interface ClaimEvent {
  id: string
  source: string
  claim: string
  date: string
  amount: number
  type: ClaimEventType
  request?: PostingRequest
  result?: PostingResult
}
export interface Claims {
  claims: Claim[]
  assessments: Assessment[]
  payments: Payment[]
  claimEvents: ClaimEvent[]
}

export function policyAt(data: Bom, code: string, date: string) {
  const row = data.contracts.filter(policy => policy.code === code && policy.status !== 'draft' &&
    (policy.cancellationDate ?? policy.date) <= date)
    .sort((a, b) => (b.cancellationDate ?? b.date).localeCompare(a.cancellationDate ?? a.date) || b.revision - a.revision)[0]
  return row?.status === 'confirmed' && date < row.end ? row : undefined
}

export function remaining(data: Bom, row: Assessment) {
  return Number(data.payments.filter(payment => payment.confirmed && payment.assessment === row.id)
    .reduce((total, payment) => total + BigInt(payment.amount) * (payment.original ? 1n : -1n), BigInt(row.amount)))
}

function replace<T extends { id: string }>(rows: T[], row: T) {
  return [...rows.filter(item => item.id !== row.id), row]
}

export function saveClaim(data: Bom, form: FormData, id: string, confirm: boolean) {
  const old = data.claims.find(row => row.id === id)
  const reason = field(form, 'reason')
  requireValid(!old?.confirmed || (reason && !data.assessments.some(a => a.claim === id && a.confirmed)),
    '확정 접수를 정정하려면 사유가 필요하며 심사 확정 전이어야 합니다.')
  const code = field(form, 'code').toUpperCase()
  const accident = field(form, 'accident')
  const date = field(form, 'date')
  const contract = field(form, 'contract')
  const coverage = field(form, 'coverage')
  const description = field(form, 'description')
  const policy = policyAt(data, contract, accident)
  requireValid(code && description && dateValid(accident) && dateValid(date) && date >= accident &&
    !data.claims.some(row => row.id !== id && row.code === code), '사고번호, 개요, 사고일과 접수일을 확인하세요.')
  requireValid(policy && policy.snapshot.some(row => row.coverage === coverage), '사고일에 유효한 계약과 가입 담보를 선택하세요.')
  requireValid(!old?.confirmed || data.assessments.every(row => row.claim !== id || row.date >= date), '심사일보다 늦은 접수일입니다.')
  return { ...data, claims: replace(data.claims, { id, code, contract, coverage, accident, date, description,
    policy: policy.id, confirmed: confirm || !!old?.confirmed }) }
}

export function assessmentBasis(data: Bom, claim: Claim, loss: number) {
  const policy = policyAt(data, claim.contract, claim.accident)
  const insured = policy?.snapshot.find(row => row.coverage === claim.coverage)?.amount
  const coverage = data.coverages.find(row => row.id === claim.coverage)
  requireValid(policy?.id === claim.policy && insured && coverage, '유효 차수 또는 가입 담보가 변경되었습니다. 사고 접수를 정정하세요.')
  return { insured, limit: coverage.limit, deductible: coverage.deductible,
    eligible: Math.max(0, Math.min(loss, insured, coverage.limit) - coverage.deductible), rule: 1 as const }
}

function addEvent(data: Bom, row: Assessment | Payment, type: ClaimEventType): Bom {
  return { ...data, claimEvents: [...data.claimEvents, {
    id: row.id + ':' + type, source: row.id, claim: row.claim, date: row.date, amount: row.amount, type,
  }] }
}

export function saveAssessment(data: Bom, claim: Claim, form: FormData, id: string, confirm: boolean) {
  requireValid(claim.confirmed && !data.assessments.some(row => row.claim === claim.id && row.confirmed), '접수 또는 심사 상태를 확인하세요.')
  const date = field(form, 'date')
  const loss = Number(field(form, 'loss'))
  const amount = Number(field(form, 'amount'))
  const reason = field(form, 'reason')
  requireValid(dateValid(date) && date >= claim.date && money(loss, 0) && money(amount, 0), '심사일과 금액을 확인하세요.')
  const basis = assessmentBasis(data, claim, loss)
  requireValid(!confirm || (amount <= basis.eligible && ((amount > 0 && amount === basis.eligible) || reason)),
    '승인 한도와 감액·부지급 사유를 확인하세요.')
  const row = { id, claim: claim.id, date, loss, amount, reason, basis, confirmed: confirm }
  const next = { ...data, assessments: replace(data.assessments, row) }
  return confirm && amount > 0 ? addEvent(next, row, 'claimApproval') : next
}

export function savePayment(data: Bom, assessment: Assessment, form: FormData, id: string, confirm: boolean) {
  requireValid(assessment.confirmed && assessment.amount > 0 && !data.payments.find(row => row.id === id)?.confirmed,
    '승인된 심사의 지급 초안만 처리할 수 있습니다.')
  const date = field(form, 'date')
  const reference = field(form, 'reference')
  const reason = field(form, 'reason')
  const original = field(form, 'original')
  const prior = data.payments.find(row => row.id === original)
  const amount = original ? prior?.amount : Number(field(form, 'amount'))
  requireValid(dateValid(date) && date >= assessment.date && reference && amount !== undefined && money(amount) &&
    !data.payments.some(row => row.id !== id && row.reference === reference), '지급일, 참조번호 및 금액을 확인하세요.')
  requireValid(original ? prior?.confirmed && !prior.original && prior.assessment === assessment.id && date >= prior.date && reason &&
    !data.payments.some(row => row.original === original && row.confirmed) : !confirm || amount <= remaining(data, assessment),
    '지급 잔액 또는 원 지급 및 취소 사유를 확인하세요.')
  const row = { id, claim: assessment.claim, assessment: assessment.id, date, amount, reference, reason, original, confirmed: confirm }
  const next = { ...data, payments: replace(data.payments, row) }
  return confirm ? addEvent(next, row, original ? 'claimReversal' : 'claimPayment') : next
}
