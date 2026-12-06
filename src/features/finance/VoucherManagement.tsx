import { useState } from 'react'
import { EntryTable, VoucherForm } from './VoucherForm'
import { ExpenseList } from './ExpenseList'
import { expenseRows } from './financeSelectors'
import type { Ledger, VoucherInput } from './ledgerTypes'
import type { useVouchers } from './useVouchers'

export function VoucherManagement({ ledger, period, department, actions, editing, setEditing, initialId, openClaim }: {
  initialId: string
  openClaim: (id: string) => void
  ledger: Ledger
  period: string
  department: string
  actions: ReturnType<typeof useVouchers>
  editing: boolean
  setEditing: (value: boolean) => void
}) {
  const [all, setAll] = useState(true)
  const [id, setId] = useState(initialId)
  const [revision, setRevision] = useState(ledger.revision)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const selected = ledger.vouchers.find(item => item.id === id)
  const departments = ledger.departments
  function edit(nextId: string) {
    setId(nextId)
    setRevision(ledger.revision)
    setNotice('')
    setError('')
    setEditing(true)
  }
  function save(input: VoucherInput) {
    const failure = actions.save(input, revision, id || undefined)
    setError(failure)
    if (failure) return
    setNotice(input.postingDate.slice(0, 7) !== period || (department && input.departmentId !== department)
      ? '전표를 저장했습니다. 현재 회계월·부서 조건에서는 표시되지 않습니다.' : '전표를 저장했습니다.')
    setEditing(false)
    setId('')
  }
  return <section className="panel voucher-panel" aria-label="전표 관리">
    {notice && <p role="status">{notice}</p>}
    {error && <p className="notice error" role="alert" tabIndex={-1} ref={node => node?.focus()}>{error}</p>}
    {editing ? <>
      <h2>{id ? '전표 수정 · ' + (selected?.number ?? id) : '신규 전표'}</h2>
      <VoucherForm ledger={ledger} initial={selected} date={period + '-01'} department={department} save={save}
        cancel={() => {
          if (!window.confirm('입력 내용을 폐기할까요?')) return
          setEditing(false)
          setError('')
        }} />
    </> : id ? <>
      {selected ? <>
        <h2>전표 상세 · {selected.number}</h2>
        <p>{selected.postingDate} · {departments.find(item => item.id === selected.departmentId)?.name ?? '부서 미지정'} · {selected.description}</p>
        <EntryTable ledger={ledger} lines={selected.lines} />
        {selected.insurance ? <>
          <p>보험 이벤트 {selected.insurance.eventId} · 업무일 {selected.insurance.businessDate}</p>
          <button type="button" onClick={() => openClaim(selected.insurance!.claimId)}>원천 사고 열기</button>
          {selected.originalVoucherId && <button type="button" onClick={() => setId(selected.originalVoucherId!)}>원 전표 {selected.originalVoucherId}</button>}
        </> : confirmDelete ? <div className="actions">
          <p>{selected.number} 전표를 삭제할까요?</p>
          <button type="button" onClick={() => {
            const failure = actions.remove(id, revision)
            setError(failure)
            if (failure) return
            setConfirmDelete(false)
            setId('')
            setNotice('전표를 삭제했습니다.')
          }}>삭제 확인</button>
          <button type="button" onClick={() => { setConfirmDelete(false); setError('') }}>삭제 취소</button>
        </div> : <div className="actions">
          <button type="button" onClick={() => edit(id)}>수정</button>
          <button type="button" onClick={() => { setRevision(ledger.revision); setConfirmDelete(true) }}>삭제</button>
        </div>}
      </> : <p role="status">선택한 전표가 삭제되었습니다.</p>}
      <button type="button" onClick={() => { setId(''); setConfirmDelete(false); setError('') }}>목록으로</button>
    </> : <>
      <div className="actions">
        <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>지출 보기</button>
        <button type="button" aria-pressed={all} onClick={() => setAll(true)}>전체 전표</button>
        <button type="button" onClick={() => edit('')}>신규 전표</button>
      </div>
      <ExpenseList expenses={expenseRows(ledger, period, department, all)} departments={departments}
        all={all} onSelect={setId} />
    </>}
  </section>
}
