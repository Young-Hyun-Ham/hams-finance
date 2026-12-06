import { useState } from 'react'
import { masterReferenced } from '../../backend/finance/localStorageFinanceRepository'
import type { MasterChange } from '../../backend/finance/financeRepository'
import { accountTypeLabels, accountTypes, budgetActive, budgetLabel, budgetLevels, budgetPath, budgetSubjectLabels, budgetSubjectTypes, legacyBudgetSubjectId } from './ledgerTypes'
import { formatAmount } from './financeSelectors'
import type { AccountType, BudgetSubject, Ledger } from './ledgerTypes'

type Kind = MasterChange['kind']
type Master = Ledger[Kind][number]

export function MasterDataManagement({ ledger, save, setEditing }: {
  ledger: Ledger
  save: (input: MasterChange, revision: number) => string
  setEditing: (editing: boolean) => void
}) {
  const [kind, setKind] = useState<Kind>('budgetSubjects')
  const [draft, setDraft] = useState<Master>()
  const [originalId, setOriginalId] = useState<string>()
  const [revision, setRevision] = useState(ledger.revision)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const accounts = kind === 'accounts'
  const referenced = originalId !== undefined && masterReferenced(ledger, kind, originalId)
  const title = accounts ? '계정과목' : '예산과목'
  const subjects = ledger.budgetSubjects
  const sortedSubjects = subjects.map(subject => ({ subject, path: budgetPath(subjects, subject) }))
    .sort((a, b) => {
      for (let index = 0; index < Math.min(a.path.length, b.path.length); index++) {
        const order = a.path[index].id.localeCompare(b.path[index].id)
        if (order) return order
      }
      return a.path.length - b.path.length
    }).map(({ subject }) => subject)
  const items = accounts ? [...ledger.accounts].sort((a, b) => a.id.localeCompare(b.id)) : sortedSubjects

  function start(item?: Master) {
    setOriginalId(item?.id)
    setDraft(item ?? (accounts
      ? { id: '', name: '', active: true, type: 'expense', group: '', budgeted: false, budgetSubjectId: null }
      : { id: '', name: '', active: true, type: 'operating', parentId: null, budgetAmount: null }))
    setRevision(ledger.revision)
    setError('')
    setNotice('')
    setEditing(true)
  }

  function close() {
    setDraft(undefined)
    setEditing(false)
    setError('')
  }

  return <section className="panel master-panel" aria-label="과목 관리">
    <div className="actions" role="group" aria-label="관리 구분">
      <button type="button" aria-pressed={!accounts} onClick={() => switchKind('budgetSubjects')}>예산과목</button>
      <button type="button" aria-pressed={accounts} onClick={() => switchKind('accounts')}>계정과목</button>
    </div>
    <h2>{title}</h2>
    {error && <p className="notice error" role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {draft ? <form onSubmit={event => {
      event.preventDefault()
      const input: MasterChange = 'group' in draft
        ? { kind: 'accounts', item: draft, id: originalId }
        : { kind: 'budgetSubjects', item: draft, id: originalId }
      const failure = save(input, revision)
      setError(failure)
      if (!failure) {
        close()
        setNotice(title + '을 저장했습니다.')
      }
    }}>
      <div className="filters">
        <label>코드<input required readOnly={originalId !== undefined} value={draft.id}
          onChange={event => setDraft({ ...draft, id: event.target.value })} /></label>
        <label>이름<input required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
        {'group' in draft ? <>
          <label>유형<select disabled={referenced} value={draft.type} onChange={event => {
            const type = event.target.value as AccountType
            setDraft({ ...draft, type, budgeted: type === 'expense' && draft.budgeted,
              budgetSubjectId: type === 'expense' ? draft.budgetSubjectId : null })
          }}>{accountTypes.map(type => <option key={type} value={type}>{accountTypeLabels[type]}</option>)}</select></label>
          <label>재무제표 표시 그룹<input required disabled={referenced} value={draft.group}
            onChange={event => setDraft({ ...draft, group: event.target.value })} /></label>
          <label><input type="checkbox" checked={draft.budgeted} disabled={referenced || draft.type !== 'expense'}
            onChange={event => setDraft({ ...draft, budgeted: event.target.checked, budgetSubjectId: null })} /> 예산 집행 대상</label>
          {draft.budgeted && <label>기본 예산과목<select required value={draft.budgetSubjectId ?? ''}
            onChange={event => setDraft({ ...draft, budgetSubjectId: event.target.value || null })}>
            <option value="">예산과목 선택</option>
            {sortedSubjects.filter(subject => budgetActive(subjects, subject) || subject.id === draft.budgetSubjectId).map(subject =>
              <option key={subject.id} value={subject.id}>{budgetLabel(subjects, subject)}{budgetActive(subjects, subject) ? '' : ' (사용 중지)'}</option>)}
          </select></label>}
        </> : <>
          <label>유형<select disabled={referenced || originalId === legacyBudgetSubjectId} value={draft.type}
            onChange={event => setDraft({ ...draft, type: event.target.value as BudgetSubject['type'], parentId: null })}>
            {budgetSubjectTypes.filter(type => type !== 'unclassified' || draft.type === type)
              .map(type => <option key={type} value={type}>{budgetSubjectLabels[type]}</option>)}</select></label>
          <label>상위 과목<select disabled={referenced || originalId === legacyBudgetSubjectId} value={draft.parentId ?? ''}
            onChange={event => setDraft({ ...draft, parentId: event.target.value || null })}>
            <option value="">없음 (최상위 예산과목)</option>
            {sortedSubjects.filter(subject => subject.id !== originalId && subject.type === draft.type &&
              budgetPath(subjects, subject).length < 3).map(subject =>
              <option key={subject.id} value={subject.id}>{budgetLabel(subjects, subject)}</option>)}
          </select></label>
          <p>분류 {budgetLevels[budgetPath(subjects, draft).length - 1]}</p>
          {originalId !== legacyBudgetSubjectId && <label>예산액 (원)<input type="number" required min="0" step="1"
            max={Number.MAX_SAFE_INTEGER} value={draft.budgetAmount ?? ''}
            onChange={event => setDraft({ ...draft, budgetAmount: event.target.value === '' ? null : event.target.valueAsNumber })} /></label>}
        </>}
        <label>상태<select disabled={originalId === legacyBudgetSubjectId} value={draft.active ? 'active' : 'inactive'}
          onChange={event => setDraft({ ...draft, active: event.target.value === 'active' })}>
          <option value="active">사용</option><option value="inactive">사용 중지</option></select></label>
      </div>
      {referenced && <p>전표, 기초잔액, 계정과목 또는 하위 과목에서 참조 중인 과목은 분류를 변경하거나 삭제할 수 없습니다.</p>}
      <div className="actions">
        <button type="submit">저장</button>
        <button type="button" onClick={() => { if (window.confirm('입력 내용을 폐기할까요?')) close() }}>취소</button>
      </div>
    </form> : <>
      <button type="button" onClick={() => start()}>등록</button>
      <div className="table-scroll" role="region" aria-label={title + ' 목록'} tabIndex={0}>
        <table><thead><tr><th scope="col">코드</th><th scope="col">이름</th><th scope="col">유형</th>
          {accounts ? <><th scope="col">표시 그룹</th><th scope="col">예산 집행 대상</th><th scope="col">기본 예산과목</th></>
            : <><th scope="col">분류</th><th scope="col">상위 과목</th><th scope="col">예산액</th></>}
          <th scope="col">상태 및 작업</th></tr></thead>
          <tbody>{!items.length && <tr><td colSpan={7}>등록된 과목이 없습니다.</td></tr>}
            {items.map(item => {
              const used = masterReferenced(ledger, kind, item.id)
              const path = 'parentId' in item ? budgetPath(subjects, item) : []
              const parent = path.at(-2)
              const linked = 'group' in item && subjects.find(subject => subject.id === item.budgetSubjectId)
              const active = 'parentId' in item ? budgetActive(subjects, item) : item.active
              return <tr key={item.id}><th scope="row">{item.id}</th><td>{item.name}</td>
                <td>{'group' in item ? accountTypeLabels[item.type] : budgetSubjectLabels[item.type]}</td>
                {'group' in item ? <><td>{item.group}</td><td>{item.budgeted ? '대상' : '미대상'}</td>
                  <td>{linked ? budgetLabel(subjects, linked) : item.budgeted ? '미지정' : '—'}</td></>
                  : <><td>{budgetLevels[path.length - 1]}</td><td>{parent ? budgetLabel(subjects, parent) : '—'}</td>
                    <td className="number">{item.budgetAmount === null ? '미입력' : formatAmount(item.budgetAmount)}</td></>}
                <td><div className="actions">
                  <span>{active ? '사용' : item.active ? '상위 과목 사용 중지' : '사용 중지'}</span>
                  <button type="button" onClick={() => start(item)}>{used && item.active ? '수정·사용 중지' : '수정'}</button>
                  {used ? <span>참조 중</span> : <button type="button" onClick={() => {
                    if (!window.confirm(item.name + ' 과목을 삭제할까요?')) return
                    const failure = save({ kind, id: item.id, item: null }, ledger.revision)
                    setError(failure)
                    setNotice(failure ? '' : title + '을 삭제했습니다.')
                  }}>삭제</button>}
                </div></td></tr>
            })}</tbody>
        </table>
      </div>
    </>}
  </section>

  function switchKind(next: Kind) {
    if (kind === next || (draft && !window.confirm('입력 내용을 폐기할까요?'))) return
    close()
    setKind(next)
    setNotice('')
  }
}
