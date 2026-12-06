import type { Bom } from '../bom/bomTypes'
import { dateValid, money, requireValid } from '../bom/bomValidation'
import { sameRequest } from '../accounting/postingTypes'
import type { ClaimEvent } from './claims'

export function validateClaims(data: Bom, existing: string[]) {
  const all = [data.claims, data.assessments, data.payments, data.claimEvents]
  requireValid(all.every(Array.isArray), '보험금 저장 형식을 확인하세요.')
  const ids = [...existing, ...all.flatMap(rows => rows.map(row => row.id))]
  requireValid(ids.every(id => typeof id === 'string' && id) && new Set(ids).size === ids.length, '보험금 객체 ID가 중복됩니다.')
  const events = new Map<string, Omit<ClaimEvent, 'id'>>()
  for (const claim of data.claims) {
    const policy = data.contracts.find(row => row.id === claim.policy)
    requireValid(policy?.status === 'confirmed' && policy.code === claim.contract &&
      policy.snapshot.some(row => row.coverage === claim.coverage) && dateValid(claim.accident) &&
      dateValid(claim.date) && claim.accident <= claim.date && claim.description && claim.code &&
      typeof claim.confirmed === 'boolean' && !data.claims.some(row => row.id !== claim.id && row.code === claim.code),
    '사고 접수 데이터를 확인하세요.')
  }
  for (const row of data.assessments) {
    const claim = data.claims.find(item => item.id === row.claim)
    const basis = row.basis
    requireValid(claim?.confirmed && dateValid(row.date) && row.date >= claim.date &&
      money(row.loss, 0) && money(row.amount, 0) && typeof row.confirmed === 'boolean' &&
      basis?.rule === 1 && money(basis.insured) && money(basis.limit) && money(basis.deductible, 0) &&
      basis.eligible === Math.max(0, Math.min(row.loss, basis.insured, basis.limit) - basis.deductible) &&
      (!row.confirmed || (row.amount <= basis.eligible && ((row.amount > 0 && row.amount === basis.eligible) || row.reason) &&
        !data.assessments.some(a => a.id !== row.id && a.claim === row.claim && a.confirmed))), '심사 데이터를 확인하세요.')
    if (row.confirmed && row.amount) events.set(row.id, { source: row.id, claim: row.claim, date: row.date, amount: row.amount, type: 'claimApproval' })
  }
  for (const row of data.payments) {
    const approval = data.assessments.find(item => item.id === row.assessment)
    const original = data.payments.find(item => item.id === row.original)
    requireValid(approval?.confirmed && approval.amount && row.claim === approval.claim && dateValid(row.date) &&
      row.date >= approval.date && money(row.amount) && typeof row.confirmed === 'boolean' && row.reference &&
      !data.payments.some(item => item.id !== row.id && item.reference === row.reference) &&
      (!row.original || (original?.confirmed && !original.original && original.assessment === row.assessment &&
        row.date >= original.date && row.amount === original.amount && row.reason)), '지급 데이터를 확인하세요.')
    if (row.confirmed) events.set(row.id, { source: row.id, claim: row.claim, date: row.date, amount: row.amount,
      type: row.original ? 'claimReversal' : 'claimPayment' })
  }
  const balances = new Map<string, bigint>()
  const cancelled = new Set<string>()
  const processed = new Set<string>()
  const last = new Map<string, string>()
  for (const event of data.claimEvents) {
    const expected = events.get(event.source)
    requireValid(expected && event.id === event.source + ':' + event.type &&
      event.claim === expected.claim && event.amount === expected.amount && event.date === expected.date &&
      event.type === expected.type, '보험금 이벤트의 출처를 확인하세요.')
    events.delete(event.source)
    const payment = data.payments.find(row => row.id === event.source)
    const approval = payment?.assessment ?? event.source
    const balance = balances.get(approval)
    if (!payment) balances.set(approval, BigInt(event.amount))
    else {
      requireValid(balance !== undefined, '지급보다 승인이 먼저 확정되어야 합니다.')
      const amount = BigInt(event.amount)
      if (payment.original) {
        requireValid(processed.has(payment.original) && !cancelled.has(payment.original), '원 지급 및 취소 중복을 확인하세요.')
        cancelled.add(payment.original)
        balances.set(approval, balance + amount)
      } else {
        requireValid(amount <= balance, '승인 잔액을 초과했습니다.')
        balances.set(approval, balance - amount)
      }
    }
    const request = event.request
    const original = payment?.original ? payment.original + ':claimPayment' : ''
    requireValid(!request || (request.eventId === event.id && request.claimId === event.claim && request.sourceId === event.source &&
      request.type === event.type && request.businessDate === event.date && request.amount === event.amount &&
      request.currency === 'KRW' && request.mapping === 1 && request.previous === (last.get(event.claim) ?? '') &&
      request.approval === (payment ? approval + ':claimApproval' : '') && request.original === original &&
      dateValid(request.postingDate) && request.postingDate >= event.date && request.debit && request.credit && request.departmentId),
    '보험금 전기 요청이 올바르지 않습니다.')
    requireValid(!event.result || (request && event.result.id && event.result.number &&
      sameRequest(request, event.result.request)), '보험금 전기 결과가 올바르지 않습니다.')
    processed.add(event.source)
    last.set(event.claim, event.id)
  }
  requireValid(events.size === 0, '확정 업무에 대응하는 회계 이벤트가 누락되었습니다.')
}
