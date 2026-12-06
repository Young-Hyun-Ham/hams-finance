import { DetailFacts, DetailHeader } from '../InsuranceDetails'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Bom } from '../bom/bomTypes'
import { dateValid, money, requireValid } from '../bom/bomValidation'
import { field } from '../bom/commands'
import type { ClaimCommit } from '../claims/ClaimWorkspace'
import { assetValue, emptyAssetBook, fundNames, funds, priceAt, tradeAmount, tradeNames } from './assets'
import type { FundId, TradeType } from './assets'

const won = (amount: number) => amount.toLocaleString('ko-KR') + '원'
type Mode = 'account' | 'trade' | 'price'

export function AssetWorkspace({ data, commit, editing, setEditing }: {
  data: Bom; commit: ClaimCommit; editing: boolean; setEditing: (value: boolean) => void
}) {
  const book = data.assets ?? emptyAssetBook
  const [selected, setSelected] = useState('')
  const [mode, setMode] = useState<Mode>('account')
  const [type, setType] = useState<TradeType>('deposit')
  const [fund, setFund] = useState<FundId>('bond')
  const [date, setDate] = useState('')
  const account = book.accounts.find(row => row.id === selected)
  const totals = account && assetValue(book, account)
  const fundTrade = type === 'buy' || type === 'sell'

  function open(next: Mode) {
    setMode(next)
    setType('deposit')
    setFund('bond')
    setDate('')
    setEditing(true)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const id = crypto.randomUUID()
    const action = mode === 'account' ? '변액보험 계좌 등록' : mode === 'price' ? '펀드 기준가 등록' : tradeNames[type]
    const saved = commit(id, action, current => {
      const assets = current.assets ?? emptyAssetBook
      if (mode === 'account') {
        const code = field(form, 'code').toUpperCase()
        requireValid(code && !assets.accounts.some(row => row.code === code), '사용하지 않은 가상 계약번호를 입력하세요.')
        return { ...current, assets: { ...assets, accounts: [...assets.accounts, { id, code, trades: [] }] } }
      }

      const date = field(form, 'date')
      requireValid(dateValid(date), '날짜를 확인하세요.')
      if (mode === 'price') {
        const price = Number(field(form, 'price'))
        const lastPrice = assets.prices.findLast(row => row.fund === fund)
        requireValid(money(price) && (!lastPrice || lastPrice.date < date) &&
          !assets.accounts.some(row => row.trades.some(trade => trade.fund === fund && trade.date >= date)),
        '해당 펀드의 마지막 기준가 등록일과 거래일보다 늦은 날짜에 양의 기준가를 입력하세요.')
        return { ...current, assets: { ...assets, prices: [...assets.prices, { fund, price, date }] } }
      }

      const target = assets.accounts.find(row => row.id === selected)
      requireValid(target && date >= (target.trades.at(-1)?.date ?? ''), '계좌를 선택하고 마지막 거래일 이후 날짜를 입력하세요.')
      const units = fundTrade ? Number(field(form, 'units')) : 0
      const price = fundTrade ? priceAt(assets, fund, date) : 0
      requireValid(!fundTrade || money(units), '거래 좌수는 1좌 이상의 정수로 입력하세요.')
      const amount = fundTrade ? tradeAmount(units, price) : Number(field(form, 'amount'))
      requireValid(money(amount), '금액은 1원 이상의 정수로 입력하세요.')
      const balance = assetValue(assets, target)
      requireValid((type !== 'buy' && type !== 'withdraw') || amount <= balance.cash, '남은 현금보다 큰 금액을 사용할 수 없습니다.')
      requireValid(type !== 'sell' || units <= balance.units[fund], '보유 좌수보다 많이 환매할 수 없습니다.')
      const trade = { id, type, date, units, price, amount, fund: fundTrade ? fund : '' as const }
      return { ...current, assets: { ...assets, accounts: assets.accounts.map(row => row.id === selected
        ? { ...row, trades: [...row.trades, trade] } : row) } }
    })
    if (saved) {
      if (mode === 'account') setSelected(id)
      setEditing(false)
    }
  }

  return <section>
    <header className="insurance-page-heading"><h2>변액보험 자산관리</h2></header>
    <p>가상 변액보험 계약에서 투자할 돈을 입금하고 펀드를 사고팝니다. 펀드값이 바뀌면 계좌 평가액도 바뀝니다.</p>
    <div className="insurance-actions">
      <button type="button" disabled={editing} onClick={() => open('account')}>가상 계약 계좌 등록</button>
      <button type="button" disabled={editing} onClick={() => open('price')}>펀드 기준가 등록</button>
      <button type="button" disabled={editing || !account} onClick={() => open('trade')}>거래 등록</button>
    </div>
    <section className="insurance-search" aria-label="계좌 선택"><h3>계좌 선택</h3>
    <div className="insurance-fields">
      <label>변액보험 계약 계좌<select disabled={editing} value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">계좌 선택</option>
        {book.accounts.map(row => <option key={row.id} value={row.id}>{row.code}</option>)}
      </select></label>
    </div>
    </section>
    {editing && <form className="insurance-fields insurance-editor" onSubmit={submit}>
      {mode === 'account' ? <label>가상 계약번호<input name="code" placeholder="VA-DEMO-01" required /></label> : <>
        {mode === 'trade' && <label>거래 유형<select value={type} onChange={event => setType(event.target.value as TradeType)}>
          {(Object.keys(tradeNames) as TradeType[]).map(key => <option value={key} key={key}>{tradeNames[key]}</option>)}
        </select></label>}
        <label>{mode === 'price' ? '기준가 적용일' : '거래일'}<input required type="date" name="date" value={date}
          onChange={event => setDate(event.target.value)} /></label>
        {(mode === 'price' || fundTrade) && <label>펀드<select value={fund} onChange={event => setFund(event.target.value as FundId)}>
          {funds.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>}
        {mode === 'price' ? <label>1좌 가격 (원)<input name="price" required type="number" min="1" step="1" /></label> :
          fundTrade ? <><label>거래 좌수<input name="units" required type="number" min="1" step="1" /></label>
            <p>1좌 가격 {won(priceAt(book, fund, date || undefined))}</p></> :
            <label>금액 (원)<input name="amount" required type="number" min="1" step="1" /></label>}
      </>}
      <div className="insurance-actions">
        <button type="submit">저장</button>
        <button type="button" onClick={() => { if (window.confirm('입력 내용을 폐기할까요?')) setEditing(false) }}>취소</button>
      </div>
    </form>}
    <section className="insurance-detail"><h3>펀드 기준가</h3>
    <ul>{funds.map(row => {
      const price = book.prices.findLast(item => item.fund === row.id)
      return <li key={row.id}>{row.name} · 1좌 {won(price?.price ?? row.initialPrice)} · {price?.date ?? '초기 기준가'}</li>
    })}</ul>
    </section>
    {account && totals && <section className="insurance-detail">
      <DetailHeader title={account.code + ' 계좌 현황'} />
      <DetailFacts highlighted items={[
        ['총 평가액', won(totals.total)], ['남은 현금', won(totals.cash)], ['펀드 평가액', won(totals.total - totals.cash)],
      ]} />
      <section className="insurance-detail-block"><h4>펀드 보유 현황</h4>
        <ul className="insurance-detail-rows">{totals.holdings.map(row => <li key={row.id}>
          <strong>{row.name}</strong><span>{row.units.toLocaleString('ko-KR')}좌</span><span>{won(row.value)}</span>
        </li>)}</ul>
      </section>
      <section className="insurance-detail-block"><h4>거래 내역</h4>
      {account.trades.length ? <div className="table-scroll"><table>
        <thead><tr><th scope="col">거래일</th><th scope="col">구분</th><th scope="col">펀드</th>
          <th scope="col">좌수</th><th scope="col">거래 기준가</th><th scope="col">금액</th></tr></thead>
        <tbody>{account.trades.map(row => <tr key={row.id}>
          <td>{row.date}</td><td>{tradeNames[row.type]}</td><td>{row.fund ? fundNames[row.fund] : '현금'}</td>
          <td>{row.fund ? row.units.toLocaleString('ko-KR') : '—'}</td><td>{row.fund ? won(row.price) : '—'}</td><td>{won(row.amount)}</td>
        </tr>)}</tbody>
      </table></div> : <p>투자금 입금 거래를 먼저 등록하세요.</p>}
      </section>
    </section>}
  </section>
}
