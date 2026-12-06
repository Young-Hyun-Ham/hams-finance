import { useState } from 'react'
import { formatAmount } from './financeSelectors'
import type { Department, Expense } from './financeTypes'

interface Props {
  expenses: Expense[]
  departments: Department[]
  all: boolean
  onSelect: (id: string) => void
}

export function ExpenseList({ expenses, departments, all, onSelect }: Props) {
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const rows = expenses
    .filter(row => [row.id, row.account, row.description].some(value => value.toLowerCase().includes(term)))
    .sort((a, b) => b.postingDate.localeCompare(a.postingDate) || a.id.localeCompare(b.id))
  const names = new Map(departments.map(({ id, name }) => [id, name]))

  return (
    <section className="panel" aria-labelledby="expense-heading">
      <div className="list-header">
        <div>
          <h2 id="expense-heading">전표 목록</h2>
          <p className="result-count" role="status">{rows.length}건</p>
        </div>
        <label>
          전표 검색
          <input type="search" value={search} placeholder="전표번호, 계정과목, 적요"
            onChange={event => setSearch(event.target.value)} />
        </label>
      </div>
      {rows.length === 0 ? (
        <p className="notice">
          {expenses.length ? '검색 결과가 없습니다.' : (all ? '선택한 조건에 해당하는 전표가 없습니다.' : '선택한 조건에 해당하는 지출 내역이 없습니다.')}
        </p>
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-labelledby="expense-heading">
          <table aria-labelledby="expense-heading">
            <thead>
              <tr>
                <th scope="col">전표번호</th>
                <th scope="col">전기일</th>
                <th scope="col">부서</th>
                <th scope="col">계정과목</th>
                <th scope="col">적요</th>
                <th scope="col" className="number">{all ? '차변 합계' : '집행액'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id}>
                  <th scope="row"><button type="button" onClick={() => onSelect(row.id)}>{row.id}</button></th>
                  <td>{row.postingDate}</td>
                  <td>{names.get(row.departmentId) ?? '미지정'}</td>
                  <td>{row.account}</td>
                  <td>{row.description}</td>
                  <td className="number">{formatAmount(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
