import type { PostingResult } from './features/insurance/accounting/postingTypes'
import { useState } from 'react'
import { MasterDataManagement } from './features/finance/MasterDataManagement'
import { VoucherManagement } from './features/finance/VoucherManagement'
import { StatementView } from './features/finance/StatementView'
import { useVouchers } from './features/finance/useVouchers'
import { FinanceOverview } from './features/finance/FinanceOverview'
import { expenseRows } from './features/finance/financeSelectors'
import { InsuranceWorkspace } from './features/insurance/InsuranceWorkspace'
import './App.css'

const views = { overview: '재무 요약', expenses: '전표 관리', income: '손익계산서', balance: '재무상태표', management: '관리' } as const
type View = keyof typeof views

function App() {
  const [view, setView] = useState<View>('overview')
  const [period, setPeriod] = useState('')
  const [department, setDepartment] = useState('')
  const [editing, setEditing] = useState(false)
  const [insurance, setInsurance] = useState(false)
  const [insuranceOpened, setInsuranceOpened] = useState(false)
  const [voucherLink, setVoucherLink] = useState({ id: '', generation: 0 })
  const [claimLink, setClaimLink] = useState({ id: '', generation: 0 })
  const actions = useVouchers()

  function openVoucher(result: PostingResult) {
    if (editing && !window.confirm('입력 내용을 폐기하고 이동할까요?')) return
    setEditing(false)
    setPeriod(result.request.postingDate.slice(0, 7))
    setDepartment(result.request.departmentId)
    setVoucherLink(link => ({ id: result.id, generation: link.generation + 1 }))
    setInsurance(false)
    setView('expenses')
  }

  function openClaim(id: string) {
    setClaimLink(link => ({ id, generation: link.generation + 1 }))
    setInsuranceOpened(true)
    setInsurance(true)
  }
  const { ledger: data, error, retry } = actions
  const selectedPeriod = data?.periods.includes(period) ? period : data?.periods[0] ?? ''

  function navigate(next: View) {
    if ((!insurance && view === next) || (editing && !window.confirm('입력 내용을 폐기하고 이동할까요?'))) return
    setEditing(false)
    setInsurance(false)
    if (next === 'expenses') setPeriod(selectedPeriod)
    setVoucherLink(link => ({ id: '', generation: link.generation + 1 }))
    setView(next)
  }

  function openInsurance() {
    if (insurance || (editing && !window.confirm('입력 내용을 폐기하고 이동할까요?'))) return
    setEditing(false)
    setInsuranceOpened(true)
    setInsurance(true)
  }

  return (
    <>
      <header className="site-header">
        <div className="wrap header-inner">
          <div className="brand"><strong>AIG</strong><span>재무 포털</span></div>
          <span className="sample">샘플 데이터</span>
        </div>
      </header>
      <div className="wrap layout">
        <nav className="navigation" aria-label="포털 메뉴">
          {(Object.keys(views) as View[]).map(key => (
            <button key={key} type="button" aria-current={!insurance && view === key ? 'page' : undefined}
              onClick={() => navigate(key)}>{views[key]}</button>
          ))}
          <button type="button" aria-current={insurance ? 'page' : undefined} onClick={openInsurance}>보험</button>
        </nav>
        <main>
          {insuranceOpened && <div hidden={!insurance}><InsuranceWorkspace key={claimLink.generation} origin={claimLink.id} port={{ get: actions.lookupClaim, post: actions.postClaim, open: openVoucher }}
            editing={insurance && editing} setEditing={setEditing} /></div>}
          {!insurance && <>
          <div className="page-heading">
            <h1>{views[view]}</h1>
            {data && view !== 'management' && (
              <div className="filters">
                <label>
                  회계월
                  <select value={selectedPeriod} disabled={editing} onChange={event => setPeriod(event.target.value)}>
                    {data.periods.map(month => <option key={month} value={month}>{month}</option>)}
                  </select>
                </label>
                {view !== 'balance' && <label>
                  부서
                  <select value={department} disabled={editing} onChange={event => setDepartment(event.target.value)}>
                    <option value="">전체 부서</option>
                    {data.departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>}
              </div>
            )}
          </div>
          {!data && !error && <p className="notice" role="status">재무 데이터를 불러오는 중입니다.</p>}
          {error && <div className="notice error"><p role="alert">{error}</p><button type="button" onClick={retry}>다시 시도</button></div>}
          {data && view === 'management' && <MasterDataManagement ledger={data} save={actions.changeMaster}
            setEditing={setEditing} />}
          {data && view === 'overview' && <FinanceOverview ledger={data} period={selectedPeriod} department={department}
            budgets={data.budgets.filter(item => item.period === selectedPeriod && (!department || item.departmentId === department))}
            expenses={expenseRows(data, selectedPeriod, department)} departments={data.departments} />}
          {data && view === 'expenses' && <VoucherManagement key={voucherLink.generation} initialId={voucherLink.id} openClaim={openClaim} ledger={data} period={selectedPeriod}
            department={department} actions={actions} editing={editing} setEditing={setEditing} />}
          {data && (view === 'income' || view === 'balance') && <StatementView ledger={data}
            period={selectedPeriod} department={department} balance={view === 'balance'} />}
          </>}
        </main>
      </div>
    </>
  )
}

export default App
