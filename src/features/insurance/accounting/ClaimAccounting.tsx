import { DetailFacts, DetailHeader } from '../InsuranceDetails'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Bom } from '../bom/bomTypes'
import { field } from '../bom/commands'
import { requireValid } from '../bom/bomValidation'
import type { ClaimCommit } from '../claims/ClaimWorkspace'

import type { ClaimEvent } from '../claims/claims'
import { sameRequest } from './postingTypes'
import type { PostingPort, PostingRequest } from './postingTypes'

const won = (amount: number) => amount.toLocaleString('ko-KR') + '원'
const labels = { claimApproval: '보험금 지급 승인', claimPayment: '보험금 지급 확정', claimReversal: '보험금 지급 취소' }

export function ClaimAccounting({ data, filter, port, commit, openClaim, editing, setEditing }: {
  data: Bom; filter: string; port: PostingPort; commit: ClaimCommit;
  openClaim: (id: string) => void; editing: boolean; setEditing: (value: boolean) => void
}) {
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const row = data.claimEvents.find(event => event.id === selected)
  const events = data.claimEvents.filter(event => !filter || event.claim === filter || event.id === filter)
  const claim = row && data.claims.find(item => item.id === row.claim)
  const payment = row && data.payments.find(item => item.id === row.source)
  const previous = row && data.claimEvents.slice(0, data.claimEvents.indexOf(row)).findLast(event => event.claim === row.claim)
  const approvalId = payment ? payment.assessment + ':claimApproval' : ''
  const originalId = payment?.original ? payment.original + ':claimPayment' : ''
  const approval = data.claimEvents.find(item => item.id === approvalId)?.result
  const original = data.claimEvents.find(item => item.id === originalId)?.result

  function store(event: ClaimEvent, action: string, update: (event: ClaimEvent) => ClaimEvent) {
    return commit(event.id, action, current => ({ ...current,
      claimEvents: current.claimEvents.map(item => item.id === event.id ? update(item) : item) }))
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!row) return
    setError('')
    try {
      requireValid(!port.get(row.id) && !row.result, '원장 전표가 있어 요청을 변경할 수 없습니다.')
      const form = new FormData(event.currentTarget)
      const request: PostingRequest = { eventId: row.id, sourceId: row.source, claimId: row.claim, type: row.type,
        businessDate: row.date, postingDate: field(form, 'date'), amount: row.amount, previous: previous?.id ?? '',
        approval: approvalId, original: originalId, currency: 'KRW', mapping: 1,
        debit: original?.request.credit ?? approval?.request.credit ?? field(form, 'debit'),
        credit: original?.request.debit ?? field(form, 'credit'),
        departmentId: original?.request.departmentId ?? approval?.request.departmentId ?? field(form, 'department'),
      }
      if (store(row, '보험금 분개 검토', current => ({ ...current, request }))) setEditing(false)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }

  function reconcile(post: boolean) {
    if (!row?.request) return
    setError('')
    try {
      const existing = port.get(row.id)
      requireValid(!existing || sameRequest(row.request, existing.request), '대사 필요 · 원장 전표와 전기 요청이 다릅니다.')
      requireValid(!row.result || existing?.id === row.result.id, '대사 필요 · 기록된 전표를 원장에서 찾을 수 없습니다.')
      const result = existing ?? (post ? port.post(row.request) : undefined)
      requireValid(result, '원장에 전기된 전표가 없습니다.')
      if (!row.result) store(row, '보험금 전기 결과 기록', current => ({ ...current, result }))
      else port.open(result)
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }

  function recover(event: ClaimEvent) {
    if (!event.request) return
    try {
      const result = port.get(event.id)
      requireValid(!result || sameRequest(event.request, result.request), '대사 필요 · 원장 전표와 전기 요청이 다릅니다.')
      requireValid(!event.result || result?.id === event.result.id, '대사 필요 · 기록된 전표를 원장에서 찾을 수 없습니다.')
      if (result && !event.result) store(event, '보험금 전기 결과 복구', current => ({ ...current, result }))
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
  }

  return <section className="insurance-accounting">
    <h3>보험금 전기</h3>
    {error && <p role="alert">{error}</p>}
    <div className="insurance-list"><header><h4>보험금 이벤트</h4><span>{events.length}건</span></header>
    {events.length ? <ul>{events.map(event => <li key={event.id}><button type="button" onClick={() => {
      if (editing && !window.confirm('입력 내용을 폐기할까요?')) return
      setEditing(false)
      setSelected(event.id)
      setError('')
      if (event.request) recover(event)
    }}>{labels[event.type]} <span className="insurance-status">{event.result ? '전기 완료' : event.request ? '전기 대기' : '검토 대기'}</span></button><small>{event.date} · {won(event.amount)}</small></li>)}</ul>
      : <p className="insurance-empty">조회할 보험금 이벤트가 없습니다.</p>}</div>
    {row && events.includes(row) && <div className="insurance-detail">
      <DetailHeader title={labels[row.type]} status={row.result ? '전기 완료' : row.request ? '전기 대기' : '검토 대기'}
        tone={row.result ? 'confirmed' : undefined}>
        {claim && <button type="button" onClick={() => openClaim(claim.id)}>사고 {claim.code}</button>}
      </DetailHeader>
      <DetailFacts highlighted items={[
        ['금액', won(row.amount)], ['업무일', row.date],
        ...(row.result ? [['전표번호', row.result.number]] as const : []),
      ]} />
      {row.request && <section className="insurance-detail-block"><h4>전기 요청</h4>
        <DetailFacts items={[
          ['차변 계정', row.request.debit], ['대변 계정', row.request.credit], ['전기일', row.request.postingDate],
          ['부서', row.request.departmentId], ['계정 매핑', 'v' + row.request.mapping],
        ]} /></section>}
      {row.result ? <button type="button" onClick={() => reconcile(false)}>원장 대조 및 전표 {row.result.number} 열기</button> : <>
        {row.request && <div className="insurance-actions"><button className="insurance-primary" type="button" onClick={() => reconcile(true)}>전기·재시도</button>
          <button type="button" onClick={() => reconcile(false)}>원장 결과 조회</button></div>}
        {(!previous || previous.result) && (!originalId || original) && (!approvalId || approval) ?
          <form key={row.id} onSubmit={review} onChange={() => setEditing(true)} className="insurance-fields">
            <label>전기일<input name="date" type="date" min={row.date} defaultValue={row.request?.postingDate ?? row.date} required /></label>
            <label>부서<input name="department" defaultValue={original?.request.departmentId ?? approval?.request.departmentId ?? row.request?.departmentId ?? 'OPS'}
              readOnly={!!approval || !!original} required /></label>
            <label>차변 계정<input name="debit" defaultValue={original?.request.credit ?? approval?.request.credit ?? row.request?.debit ?? 'CLM-EXP'}
              readOnly={!!approval || !!original} required /></label>
            <label>대변 계정<input name="credit" defaultValue={original?.request.debit ?? row.request?.credit ?? (approval ? '101' : 'CLM-PAYABLE')}
              readOnly={!!original} required /></label>
            <button type="submit">전기 요청 검토 저장</button>
          </form> : <p>선행 전표를 전기하고 결과를 확인하세요.</p>}
      </>}
      <details className="insurance-detail-disclosure"><summary>이벤트 식별자</summary><p><code>{row.id}</code></p></details>
    </div>}
  </section>
}
