import { DetailFacts, DetailHeader } from '../InsuranceDetails'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Bom } from '../bom/bomTypes'
import { field } from '../bom/commands'
import { assessmentBasis, claimSections, policyAt, remaining, saveAssessment, saveClaim, savePayment } from './claims'
import type { Claim } from './claims'

import type { ClaimSection } from './claims'
export type ClaimCommit = (id: string, action: string, update: (data: Bom) => Bom, reason?: string) => boolean
const won = (amount: number) => amount.toLocaleString('ko-KR') + '원'

type Props = {
  data: Bom
  section: ClaimSection
  commit: ClaimCommit
  editing: boolean
  setEditing: (value: boolean) => void
  navigate: (section: ClaimSection | 'accounting', id: string) => void
  selected: string
  select: (id: string) => void
}

export function ClaimWorkspace({ data, section, commit, editing, setEditing, navigate, selected, select }: Props) {
  const [query, setQuery] = useState('')
  const [day, setDay] = useState('')
  const [status, setStatus] = useState('')
  const [editor, setEditor] = useState<{ id: string; original?: string }>()
  const claim = data.claims.find(row => row.id === selected)
  const assessment = data.assessments.find(row => row.claim === selected)
  const payments = data.payments.filter(row => row.claim === selected)
  const payment = payments.find(row => row.id === editor?.id)
  const [contract, setContract] = useState('')
  const [accident, setAccident] = useState('')
  const [loss, setLoss] = useState('')
  const policy = policyAt(data, contract, accident)
  const original = payments.find(row => row.id === (editor?.original ?? payment?.original))
  const active = editing && !!editor

  function state(row: Claim) {
    if (!row.confirmed) return '접수 초안'
    const review = data.assessments.find(item => item.claim === row.id && item.confirmed)
    if (!review) return '심사 대기'
    if (!review.amount) return '부지급'
    const balance = remaining(data, review)
    return balance === review.amount ? '미지급' : balance ? '부분 지급' : '지급 완료'
  }

  const rows = data.claims.filter(row => (section === 'claims' || row.confirmed) && (!day || row.accident === day) &&
    (!status || state(row) === status) && (row.code + ' ' + row.contract).toLowerCase().includes(query.trim().toLowerCase()))

  function edit(id: string = crypto.randomUUID(), original?: string) {
    setContract(claim?.contract ?? '')
    setAccident(claim?.accident ?? '')
    setLoss(String(assessment?.loss ?? ''))
    setEditor({ id, original })
    setEditing(true)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const form = new FormData(event.currentTarget)
    const confirm = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'confirm'
    const ok = commit(editor.id, claimSections[section] + (confirm ? ' 확정' : ' 저장'), current => {
      if (section === 'claims') return saveClaim(current, form, editor.id, confirm)
      if (section === 'assessments' && claim) return saveAssessment(current, claim, form, editor.id, confirm)
      if (section === 'payments' && assessment) return savePayment(current, assessment, form, editor.id, confirm)
      throw new Error('업무 대상을 선택하세요.')
    }, field(form, 'reason'))
    if (ok) {
      if (section === 'claims') select(editor.id)
      setEditing(false)
      setEditor(undefined)
    }
  }

  function eligible() {
    if (!claim) return ''
    try { return won(assessmentBasis(data, claim, Number(loss)).eligible) }
    catch (error) { return error instanceof Error ? error.message : String(error) }
  }

  return <section>
    <header className="insurance-page-heading"><h2>{claimSections[section]}</h2>
      {!active && !claim && section === 'claims' && <button className="insurance-primary" type="button" onClick={() => edit()}>사고 등록</button>}
    </header>
    {active ? <form key={editor.id} onSubmit={save} className="insurance-fields insurance-editor">
      {section === 'claims' && <>
        <label>사고번호<input name="code" defaultValue={claim?.code} required /></label>
        <label>계약번호<select name="contract" value={contract} onChange={e => setContract(e.target.value)} required>
          <option value="">선택</option>
          {[...new Set(data.contracts.filter(row => row.status === 'confirmed').map(row => row.code))]
            .map(code => <option key={code}>{code}</option>)}
        </select></label>
        <label>사고일<input type="date" name="accident" value={accident} onChange={e => setAccident(e.target.value)} required /></label>
        <label>가입 담보<select key={policy?.id} name="coverage" defaultValue={claim?.coverage} required>
          <option value="">선택</option>
          {policy?.snapshot.map(row => <option key={row.coverage} value={row.coverage}>
            {data.coverages.find(item => item.id === row.coverage)?.name} · 계약 {policy.revision}차
          </option>)}
        </select></label>
        <label>가상 사고 개요<input name="description" defaultValue={claim?.description} required /></label>
      </>}
      {section === 'assessments' && <>
        <label>손해액<input name="loss" type="number" min="0" step="1" required value={loss} onChange={e => setLoss(e.target.value)} /></label>
        <p>보상 가능액 {eligible()}</p>
        <label>승인액 (부지급 0원)<input name="amount" type="number" min="0" step="1" defaultValue={assessment?.amount} required /></label>
      </>}
      {section === 'payments' && <>
        <label>가상 지급 참조번호<input name="reference" defaultValue={payment?.reference} required /></label>
        {original ? <><input type="hidden" name="original" value={original.id} /><p>원 지급 {original.reference} · {won(original.amount)} 전액 취소</p></>
          : <label>지급액<input name="amount" type="number" min="1" step="1" defaultValue={payment?.amount} required /></label>}
      </>}
      <label>{section === 'claims' ? '접수일' : section === 'assessments' ? '심사일' : original ? '취소일' : '지급일'}
        <input type="date" name="date" required defaultValue={section === 'claims' ? claim?.date : section === 'assessments' ? assessment?.date : payment?.date} />
      </label>
      <label>사유<input name="reason" defaultValue={section === 'assessments' ? assessment?.reason : payment?.reason}
        required={(section === 'claims' && claim?.confirmed) || !!original} /></label>
      <div className="actions">
        <button type="submit">저장</button>
        {!(section === 'claims' && claim?.confirmed) && <button type="submit" value="confirm">확정</button>}
        <button type="button" onClick={() => { if (window.confirm('입력 내용을 폐기할까요?')) setEditing(false) }}>닫기</button>
      </div>
    </form> : claim ? <div className="insurance-detail">
      <DetailHeader title={claim.code} status={state(claim)} tone={state(claim) === '지급 완료' ? 'confirmed' : undefined}>
        <button type="button" onClick={() => select('')}>목록으로</button>
      </DetailHeader>
      {section === 'payments' && assessment?.confirmed && assessment.amount > 0 && <DetailFacts highlighted items={[
        ['승인액', won(assessment.amount)], ['유효 지급액', won(assessment.amount - remaining(data, assessment))],
        ['지급 가능 잔액', won(remaining(data, assessment))],
      ]} />}
      <DetailFacts items={[
        ['계약번호', claim.contract], ['계약 차수', (data.contracts.find(row => row.id === claim.policy)?.revision ?? '—') + '차'],
        ['가입 담보', data.coverages.find(row => row.id === claim.coverage)?.name], ['사고일', claim.accident], ['접수일', claim.date],
      ]} />
      <section className="insurance-detail-block"><h4>사고 개요</h4><p>{claim.description}</p></section>
      <div className="insurance-actions">
        {section !== 'claims' && <button type="button" onClick={() => navigate('claims', claim.id)}>접수 상세</button>}
        {section !== 'assessments' && claim.confirmed && <button type="button" onClick={() => navigate('assessments', claim.id)}>심사 상세</button>}
        {section !== 'payments' && assessment?.confirmed && assessment.amount > 0 && <button type="button" onClick={() => navigate('payments', claim.id)}>지급 상세</button>}
        {data.claimEvents.some(row => row.claim === claim.id) && <button type="button" onClick={() => navigate('accounting', claim.id)}>회계 이벤트</button>}
      </div>
      {section === 'claims' && <>
        {!assessment?.confirmed && <button type="button" onClick={() => edit(claim.id)}>{claim.confirmed ? '접수 정정' : '초안 수정·확정'}</button>}
        {!claim.confirmed && <button type="button" onClick={() => {
          if (window.confirm('접수 초안을 삭제할까요?') && commit(claim.id, '접수 초안 삭제', current => ({
            ...current, claims: current.claims.filter(row => row.id !== claim.id),
          }))) select('')
        }}>초안 삭제</button>}
      </>}
      {section === 'assessments' && <>
        {assessment && <section className="insurance-detail-block"><h4>심사 결과</h4>
          <DetailFacts highlighted items={[
            ['손해액', won(assessment.loss)], ['보상 가능액', won(assessment.basis.eligible)], ['승인액', won(assessment.amount)],
          ]} />
          <DetailFacts items={[
            ['심사일', assessment.date], ['가입금액', won(assessment.basis.insured)],
            ['담보 한도', won(assessment.basis.limit)], ['자기부담금', won(assessment.basis.deductible)],
          ]} />
          {assessment.reason && <p><strong>심사 사유</strong> {assessment.reason}</p>}
        </section>}
        {claim.confirmed && !assessment?.confirmed && <button className="insurance-primary" type="button" onClick={() => edit(assessment?.id)}>심사 작성</button>}
      </>}
      {section === 'payments' && assessment?.confirmed && assessment.amount > 0 && <>
        <section className="insurance-detail-block"><div className="insurance-detail-subheading"><h4>지급 내역</h4>
          <button className="insurance-primary" type="button" onClick={() => edit()}>지급 등록</button></div>
        {payments.length ? <ul className="insurance-payment-rows">{payments.map(row => <li key={row.id}>
          <div className="insurance-detail-subheading"><strong>{row.reference}</strong>
            <span className="insurance-status" data-status={row.confirmed ? (row.original ? 'cancelled' : 'confirmed') : 'draft'}>
              {row.original ? '취소' : '지급'} {row.confirmed ? '확정' : '초안'}</span></div>
          <DetailFacts items={[
            [row.original ? '취소일' : '지급일', row.date], ['금액', won(row.amount)],
            ...(row.original ? [['원 지급', payments.find(item => item.id === row.original)?.reference]] as const : []),
          ]} />
          {row.reason && <p><strong>사유</strong> {row.reason}</p>}
          {!row.confirmed && <button type="button" onClick={() => edit(row.id)}>초안 수정·확정</button>}
          {row.confirmed && !row.original && !payments.some(item => item.original === row.id && item.confirmed) &&
            <button type="button" onClick={() => edit(undefined, row.id)}>지급 취소</button>}
        </li>)}</ul> : <p className="insurance-muted">등록된 지급이 없습니다.</p>}
        </section>
      </>}
      <details className="insurance-detail-disclosure"><summary>변경 이력</summary>
        <ul>{data.history.filter(row => [claim.id, assessment?.id, ...payments.map(item => item.id)].includes(row.id))
          .map((row, index) => <li key={index}>{new Date(row.date).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} · {row.action} · {row.reason}</li>)}</ul>
      </details>
    </div> : <>
      <section className="insurance-search" aria-label="사고 검색"><h3>검색 조건</h3>
      <div className="insurance-fields">
        <label>사고번호·계약번호<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <label>사고일<input type="date" value={day} onChange={e => setDay(e.target.value)} /></label>
        <label>진행 상태<select value={status} onChange={e => setStatus(e.target.value)}>
          {['', '접수 초안', '심사 대기', '부지급', '미지급', '부분 지급', '지급 완료'].map(label => <option key={label} value={label}>{label || '전체'}</option>)}
        </select></label>
      </div>
      </section>
      <section className="insurance-list" aria-label="사고 목록"><header><h3>사고 목록</h3><span>{rows.length}건</span></header>
      {rows.length ? <ul>{rows.map(row => <li key={row.id}><button type="button" onClick={() => select(row.id)}>{row.code}
        <span className="insurance-status">{state(row)}</span></button><small>{row.contract} · {row.accident}</small></li>)}</ul>
        : <p className="insurance-empty">조회할 사고가 없습니다.</p>}
      </section>
    </>}
  </section>
}
