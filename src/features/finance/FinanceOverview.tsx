import { formatAmount, summarize } from './financeSelectors'
import { incomeStatement } from './financeStatements'
import { premiumRevenueAccount } from './ledgerTypes'
import type { Ledger } from './ledgerTypes'
import type { Budget, Department, Expense } from './financeTypes'

interface Props {
  budgets: Budget[]
  expenses: Expense[]
  departments: Department[]
  ledger: Ledger
  period: string
  department: string
}

export function FinanceOverview(props: Props) {
  let data
  try {
    data = overviewData(props)
  } catch (error) {
    return <p className="notice error" role="alert">{error instanceof Error ? error.message : '재무 요약을 계산할 수 없습니다.'}</p>
  }
  if (!data) return <p className="notice">선택한 조건에 해당하는 재무 데이터가 없습니다.</p>
  const { cards, rows } = data

  return <OverviewTable cards={cards} rows={rows} />
}

function overviewData({ budgets, expenses, departments, ledger, period, department }: Props) {
  const premiumRevenue = incomeStatement(ledger, period, department).revenue.rows.find(row => row.id === premiumRevenueAccount)?.amount ?? 0
  if (!budgets.length && !expenses.length && premiumRevenue === 0) {
    return null
  }

  const total = summarize(budgets, expenses)
  const cards = [
    { label: '보험료 수익', value: formatAmount(premiumRevenue) },
    { label: '총 예산', value: formatAmount(total.budget) },
    { label: '집행액', value: formatAmount(total.spent) },
    { label: '잔여 예산', value: formatAmount(total.remaining) },
    { label: '집행률', value: total.rate },
  ]
  const ids = new Set([...budgets, ...expenses].map(item => item.departmentId))
  const rows = [...ids].map(id => ({
    id,
    name: departments.find(department => department.id === id)?.name,
    hasBudget: budgets.some(item => item.departmentId === id),
    ...summarize(budgets.filter(item => item.departmentId === id), expenses.filter(item => item.departmentId === id)),
  }))

  return { cards, rows }
}

function OverviewTable({ cards, rows }: NonNullable<ReturnType<typeof overviewData>>) {
  return (
    <>
      <dl className="metrics" aria-label="보험료 수익 및 예산 지표">
        {cards.map(({ label, value }) => (
          <div className="metric" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="panel" aria-labelledby="department-heading">
        <h2 id="department-heading">부서별 집행 현황</h2>
        <div className="table-scroll" tabIndex={0} role="region" aria-labelledby="department-heading">
          <table aria-labelledby="department-heading">
            <thead>
              <tr>
                <th scope="col">부서</th>
                <th scope="col" className="number">예산</th>
                <th scope="col" className="number">집행액</th>
                <th scope="col" className="number">잔여 예산</th>
                <th scope="col" className="number">집행률</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.id}>
                  <th scope="row">{row.name}</th>
                  <td className="number">{row.hasBudget ? formatAmount(row.budget) : '미편성'}</td>
                  <td className="number">{formatAmount(row.spent)}</td>
                  <td className="number">{row.hasBudget ? formatAmount(row.remaining) : '—'}</td>
                  <td className="number">{row.rate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
