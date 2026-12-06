import type { AccountingEvent, Bom } from '../bom/bomTypes'
import { money, requireValid } from '../bom/bomValidation'

export function journal(data: Bom, event: AccountingEvent) {
  const settlement = data.settlements.find(row => row.id === event.source)
  const target = data.targets.find(row => row.id === settlement?.target)
  const mapped = {
    charge: ['보험료 미수금', '보험료 수익'],
    receipt: ['현금', '보험료 미수금'],
    refund: settlement ? ['보험료 환급 미지급금', '현금'] : ['보험료 수익', '보험료 환급 미지급금'],
    adjustment: target?.type === 'refund' ? ['현금', '보험료 환급 미지급금'] : ['보험료 미수금', '현금'],
  }[event.type]
  return { mapping: mapped ? '보험 샘플 v1' : '', debit: mapped?.[0], credit: mapped?.[1], amount: event.amount }
}

export function review(data: Bom, event: AccountingEvent) {
  const candidate = journal(data, event)
  requireValid(candidate.mapping && candidate.debit && candidate.credit && money(candidate.amount), '계정 매핑과 차대 금액을 확인하세요.')
  return { ...event, reviewed: true }
}
