import { useState } from 'react'
import { formatAmount } from './financeSelectors'
import { accountTypeLabels, budgetActive, budgetLabel, budgetSubjectLabels } from './ledgerTypes'
import type { Entry, Ledger, VoucherEntry, VoucherInput } from './ledgerTypes'

type FormLine = Omit<VoucherEntry, 'amount'> & { amount: string }
const blank = (side: Entry['side']): FormLine => ({
  id: Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join('-'),
  budgetSubjectId: null, accountId: '', side, amount: '',
})

export function VoucherForm({ ledger, initial, date, department, save, cancel }: {
  ledger: Ledger
  initial?: VoucherInput
  date: string
  department: string
  save: (input: VoucherInput) => void
  cancel: () => void
}) {
  const [postingDate, setDate] = useState(initial?.postingDate ?? date)
  const [departmentId, setDepartment] = useState(initial?.departmentId ?? department)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [lines, setLines] = useState<FormLine[]>(() => initial?.lines.map(line => ({ ...line, amount: String(line.amount) })) ?? [blank('debit'), blank('credit')])
  const [notice, setNotice] = useState('')
  const subjects = ledger.budgetSubjects
  const activeSubjects = subjects.filter(subject => budgetActive(subjects, subject))
  const [error, setError] = useState('')
  function update(index: number, value: Partial<FormLine>) {
    setLines(previous => previous.map((line, row) => row === index ? { ...line, ...value } : line))
  }
  function sum(side: Entry['side']) {
    return lines.reduce((total, line) => total + (line.side === side && /^\d+$/.test(line.amount) ? BigInt(line.amount) : 0n), 0n)
  }
  const debit = sum('debit')
  const credit = sum('credit')
  const amount = (value: bigint) => value.toLocaleString('ko-KR') + '원'

  return <form onSubmit={event => {
    event.preventDefault()
    const invalid = lines.findIndex(line => !/^\d+$/.test(line.amount) ||
      !Number.isSafeInteger(Number(line.amount)) || Number(line.amount) <= 0)
    if (invalid !== -1) {
      setError(`분개 ${invalid + 1}행에 0원보다 큰 원 단위 정수를 입력하세요.`)
      return
    }
    if (lines.some(line => ledger.accounts.find(account => account.id === line.accountId)?.budgeted) && !departmentId) {
      setError('집행 비용 전표의 부서를 선택하세요.')
      return
    }
    if (debit !== credit) {
      setError('차변과 대변의 합계가 다릅니다.')
      return
    }
    setError('')
    save({ postingDate, departmentId, description, lines: lines.map(line => ({ ...line, amount: Number(line.amount) })) })
  }}>
    <div className="filters">
      <label>전기일<input type="date" required min={ledger.openingBalances.date} value={postingDate} onChange={event => setDate(event.target.value)} /></label>
      <label>부서<select value={departmentId} onChange={event => setDepartment(event.target.value)}>
        <option value="">미지정</option>
        {ledger.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>적요<input value={description} onChange={event => setDescription(event.target.value)} /></label>
    </div>
    {lines.map((line, index) => {
      const account = ledger.accounts.find(item => item.id === line.accountId)
      const subject = ledger.budgetSubjects.find(item => item.id === line.budgetSubjectId)
      return <fieldset className="entry-row" key={line.id}>
      <legend>분개 {index + 1}</legend>
      <label>계정과목<select required value={line.accountId} onChange={event => {
        const next = ledger.accounts.find(item => item.id === event.target.value)
        const budgetSubjectId = next?.budgeted
          ? activeSubjects.find(item => item.id === next.budgetSubjectId)?.id ??
            activeSubjects.find(item => item.id === line.budgetSubjectId)?.id ?? null
          : null
        setNotice(line.budgetSubjectId && !budgetSubjectId ? `분개 ${index + 1}행의 예산과목 선택을 해제했습니다.` : '')
        update(index, { accountId: event.target.value, budgetSubjectId })
      }}>
        <option value="">계정 선택</option>
        {ledger.accounts.filter(item => item.active || item.id === line.accountId).map(item =>
          <option key={item.id} value={item.id}>{item.id} {item.name}{item.active ? '' : ' (사용 중지)'}</option>)}
      </select></label>
      {account && <span>계정 유형 {accountTypeLabels[account.type]}</span>}
      {account?.budgeted && <>
        <label>예산과목<select required value={line.budgetSubjectId ?? ''} onChange={event =>
          update(index, { budgetSubjectId: event.target.value || null })}>
          <option value="">예산과목 선택</option>
          {subject && !budgetActive(subjects, subject) && <option value={subject.id}>{budgetLabel(subjects, subject)} (사용 중지)</option>}
          {activeSubjects.map(item => <option key={item.id} value={item.id}>{budgetLabel(subjects, item)}</option>)}
        </select></label>
        {subject && <span>예산 유형 {budgetSubjectLabels[subject.type]}</span>}
        {!activeSubjects.length && <p>관리 메뉴에서 예산과목을 등록하거나 활성화하세요.</p>}
      </>}
      <label>구분<select value={line.side} onChange={event => update(index, { side: event.target.value === 'debit' ? 'debit' : 'credit' })}>
        <option value="debit">차변</option><option value="credit">대변</option>
      </select></label>
      <label>금액<input required inputMode="numeric" value={line.amount} onChange={event => update(index, { amount: event.target.value })} /></label>
      <button type="button" disabled={lines.length <= 2} aria-label={`분개 ${index + 1} 제거`} onClick={() => setLines(previous => previous.filter((_, row) => row !== index))}>제거</button>
    </fieldset>
    })}
    <button type="button" onClick={() => setLines(previous => [...previous, blank('debit')])}>분개 추가</button>
    <p>차변 {amount(debit)} · 대변 {amount(credit)} · 차이 {amount(debit - credit)}</p>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="actions"><button type="submit">저장</button><button type="button" onClick={cancel}>취소</button></div>
  </form>
}

export function EntryTable({ lines, ledger }: { lines: VoucherEntry[], ledger: Ledger }) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label="전표 분개">
    <table><thead><tr><th scope="col">계정과목</th><th scope="col">예산과목</th><th scope="col">차변</th><th scope="col">대변</th></tr></thead>
      <tbody>{lines.map(line => {
        const account = ledger.accounts.find(item => item.id === line.accountId)
        const subject = ledger.budgetSubjects.find(item => item.id === line.budgetSubjectId)
        return <tr key={line.id}>
        <th scope="row">{account && `${account.id} ${account.name} · ${accountTypeLabels[account.type]}${account.active ? '' : ' (사용 중지)'}`}</th>
        <td>{subject ? `${budgetLabel(ledger.budgetSubjects, subject)} · ${budgetSubjectLabels[subject.type]}${budgetActive(ledger.budgetSubjects, subject) ? '' : ' (사용 중지)'}` : '—'}</td>
        <td className="number">{line.side === 'debit' ? formatAmount(line.amount) : '—'}</td>
        <td className="number">{line.side === 'credit' ? formatAmount(line.amount) : '—'}</td>
      </tr>
      })}</tbody>
    </table>
  </div>
}
