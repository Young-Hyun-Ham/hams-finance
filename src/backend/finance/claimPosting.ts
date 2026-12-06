import { sameRequest } from '../../features/insurance/accounting/postingTypes'
import type { PostingRequest } from '../../features/insurance/accounting/postingTypes'
import type { Ledger, Voucher } from '../../features/finance/ledgerTypes'
import { isDate } from './loadFinanceData'

export function findPosting(ledger: Ledger, eventId: string) {
  return ledger.vouchers.find(row => row.insurance?.eventId === eventId)
}

export function checkPosting(ledger: Ledger, request: PostingRequest) {
  const existing = findPosting(ledger, request.eventId)
  if (existing) {
    if (!sameRequest(existing.insurance!, request)) throw new Error('같은 이벤트의 전기 요청이 원장과 다릅니다.')
    return { existing }
  }
  const previous = ledger.vouchers.filter(row => row.insurance?.claimId === request.claimId).at(-1)
  const approval = findPosting(ledger, request.approval)
  const original = findPosting(ledger, request.original)
  const type = request.type
  if (!['claimApproval', 'claimPayment', 'claimReversal'].includes(type) || !request.claimId || !request.sourceId ||
    request.eventId !== request.sourceId + ':' + type || request.currency !== 'KRW' || request.mapping !== 1 ||
    request.previous !== (previous?.insurance?.eventId ?? '') ||
    (type === 'claimApproval' ? previous || request.approval || request.original :
      !previous || approval?.insurance?.type !== 'claimApproval' || approval.insurance.claimId !== request.claimId ||
      approval.departmentId !== request.departmentId)) throw new Error('승인 또는 직전 전표를 확인하세요.')
  if (type === 'claimPayment' && (request.debit !== approval?.insurance?.credit || request.original))
    throw new Error('승인 미지급금 계정을 사용하세요.')
  if (type === 'claimReversal' && (original?.insurance?.type !== 'claimPayment' ||
    original.insurance.claimId !== request.claimId || original.insurance.approval !== request.approval ||
    original.insurance.amount !== request.amount || original.insurance.debit !== request.credit ||
    original.insurance.credit !== request.debit || original.departmentId !== request.departmentId ||
    ledger.vouchers.some(row => row.originalVoucherId === original.id))) throw new Error('취소할 원 지급 전표를 확인하세요.')
  if (type === 'claimPayment') {
    const balance = ledger.vouchers.filter(row => row.insurance?.claimId === request.claimId)
      .reduce((sum, row) => sum + BigInt(row.insurance!.amount) * (row.insurance!.type === 'claimPayment' ? -1n : 1n), 0n)
    if (Number.isSafeInteger(request.amount) && BigInt(request.amount) > balance) throw new Error('원장의 미지급금 잔액을 초과했습니다.')
  }
  const [debit, credit] = type === 'claimApproval' ? ['expense', 'liability'] :
    type === 'claimPayment' ? ['liability', 'asset'] : ['asset', 'liability']
  if (![[request.debit, debit], [request.credit, credit]].every(([id, kind]) =>
    ledger.accounts.some(account => account.id === id && account.active && !account.budgeted && account.type === kind)))
    throw new Error('활성 비예산 계정과 계정 유형을 확인하세요.')
  if (!ledger.departments.some(row => row.id === request.departmentId) ||
    !isDate(request.businessDate) || !isDate(request.postingDate) || request.postingDate < request.businessDate ||
    (previous && request.postingDate < previous.postingDate) || !Number.isSafeInteger(request.amount) || request.amount <= 0)
    throw new Error('전기일, 부서 및 금액을 확인하세요.')
  return { original }
}

export function postingResult(voucher: Voucher) {
  return { id: voucher.id, number: voucher.number, request: voucher.insurance!, originalId: voucher.originalVoucherId }
}
