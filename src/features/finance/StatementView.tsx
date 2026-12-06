import { useState } from 'react'
import { balanceSheet, incomeStatement, monthEnd } from './financeStatements'
import { formatAmount } from './financeSelectors'
import type { Ledger } from './ledgerTypes'

function Section({ name, rows, total }: {
  name: string
  rows: { id: string, name: string, group: string, amount: number }[]
  total: number
}) {
  return <section className="panel">
    <h2>{name}</h2>
    <div className="table-scroll" tabIndex={0} role="region" aria-label={name}>
      <table aria-label={name}><thead><tr><th scope="col">구분</th><th scope="col">계정과목</th><th scope="col" className="number">금액</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td>{row.group}</td><th scope="row">{row.name}</th><td className="number">{formatAmount(row.amount)}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row" colSpan={2}>{name} 합계</th><td className="number">{formatAmount(total)}</td></tr></tfoot>
      </table>
    </div>
  </section>
}

export function StatementView({ ledger, period, department, balance }: {
  ledger: Ledger, period: string, department: string, balance: boolean
}) {
  const [sideBySide, setSideBySide] = useState(false)
  const date = monthEnd(period)
  let income
  let position
  try {
    if (balance) position = balanceSheet(ledger, date)
    else income = incomeStatement(ledger, period, department)
  } catch (error) {
    return <p className="notice error" role="alert">{error instanceof Error ? error.message : '재무제표를 산출할 수 없습니다.'}</p>
  }
  if (income) {
    const report = income
    return <div className="statement">
      <p>{period}-01 ~ {date} · {ledger.departments.find(item => item.id === department)?.name ?? '전체 부서'}</p>
      {report.empty && <p role="status">선택한 기간에 거래가 없습니다.</p>}
      <Section name="수익" {...report.revenue} />
      <Section name="비용" {...report.expense} />
      <p className="notice"><strong>당기순손익 {formatAmount(report.profit)}</strong></p>
    </div>
  }

  const report = position
  if (!report) return <p className="notice">원장 적용 시작일 이전에는 재무상태표를 조회할 수 없습니다.</p>
  const equityRows = [
    ...report.equity.rows,
    { id: 'prior', name: '이월이익', group: '자본', amount: report.prior },
    { id: 'current', name: `당기손익 (${period.slice(0, 4)}-01-01 ~ ${date})`, group: '자본', amount: report.current },
  ]
  return <div className="statement">
    <p>{date} 기준 · 회사 전체</p>
    <div className="actions" role="group" aria-label="재무상태표 표시 형식">
      <button type="button" aria-pressed={!sideBySide} onClick={() => setSideBySide(false)}>재무상태표</button>
      <button type="button" aria-pressed={sideBySide} onClick={() => setSideBySide(true)}>대차대조표</button>
    </div>
    <div className={sideBySide ? 'balance-columns' : 'statement'}>
      <Section name="자산" {...report.asset} />
      <div className="statement">
        <Section name="부채" {...report.liability} />
        <Section name="자본" rows={equityRows} total={report.equityTotal} />
        {sideBySide && <p className="notice"><strong>부채와 자본 총계 {formatAmount(report.liabilityEquityTotal)}</strong></p>}
      </div>
    </div>
    <p className="notice" role={report.difference ? 'alert' : 'status'}>
      {report.difference ? '재무상태표 산출 오류 · ' : ''}대차 차이 {formatAmount(report.difference)}
    </p>
  </div>
}
