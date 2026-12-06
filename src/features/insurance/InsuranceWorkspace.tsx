import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { insuranceRepository } from '../../backend/insurance/localStorageInsuranceRepository'
import { journal, review } from './accounting/journal'
import { activate, confirmPolicy, confirmSettlement, deleteDraft, field, saveDraft } from './bom/commands'
import type { Bom, Section } from './bom/bomTypes'
import { allocated, dateValid, quote, ratePremium, requireValid } from './bom/bomValidation'
import { Field } from './bom/formFields'
import { ContractFields } from './contracts/ContractFields'
import { CoverageFields } from './coverages/CoverageFields'
import { ProductFields } from './products/ProductFields'
import { RateFields } from './rates/RateFields'
import { SettlementFields } from './settlements/SettlementFields'
import './InsuranceWorkspace.css'
import { DetailFacts, DetailHeader } from './InsuranceDetails'
import { AssetWorkspace } from './assets/AssetWorkspace'
import { ClaimWorkspace } from './claims/ClaimWorkspace'
import { claimSections } from './claims/claims'
import type { ClaimSection } from './claims/claims'
import { ClaimAccounting } from './accounting/ClaimAccounting'
import type { PostingPort } from './accounting/postingTypes'
import { InsuranceGuide } from './InsuranceGuide'

const sections = { products: '상품', coverages: '담보', rates: '요율', contracts: '계약', settlements: '정산', accounting: '회계' } as const
const statusLabels = { draft: '초안', active: '적용', confirmed: '확정', cancelled: '해지' }
const eventLabels = { charge: '청구', receipt: '수납', refund: '환급', adjustment: '취소 조정' }
const won = (value: number) => value.toLocaleString('ko-KR') + '원'

type Props = { editing: boolean; setEditing: (value: boolean) => void; port: PostingPort; origin: string }
type Editor = { id?: string; base?: string }

export function InsuranceWorkspace({ editing, setEditing, port, origin }: Props) {
  const [claimSection, setClaimSection] = useState<ClaimSection | 'assets' | undefined>(origin ? 'claims' : undefined)
  const [claimSelected, setClaimSelected] = useState(origin)
  const [claimFilter, setClaimFilter] = useState('')

  const [data, setData] = useState<Bom>()
  const [section, setSection] = useState<Section>('products')
  const [showGuide, setShowGuide] = useState(false)
  const [selected, select] = useState('')
  const [editor, setEditor] = useState<Editor>()
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [search, setSearch] = useState<Partial<Record<Section, string>>>({})
  const [date, setDate] = useState<Partial<Record<Section, string>>>({})
  const [status, setStatus] = useState('')
  const [preview, setPreview] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    insuranceRepository.load(controller.signal).then(result => {
      if (!controller.signal.aborted) { setData(result); setLoadError('') }
    }, failure => {
      if (!controller.signal.aborted) setLoadError(failure instanceof Error ? failure.message : String(failure))
    })
    return () => controller.abort()
  }, [attempt])

  function openClaimSection(next: ClaimSection | 'accounting' | 'assets', id = '') {
    if (next === 'accounting') {
      navigate('accounting')
      setClaimFilter(id)
      return
    }
    if (editing && !window.confirm('입력 내용을 폐기하고 이동할까요?')) return
    setEditing(false)
    setEditor(undefined)
    setClaimSection(next)
    setClaimSelected(id)
    setShowGuide(false)
    setError('')
  }

  function navigate(next: Section | 'guide', id = '') {
    if (editing && !window.confirm('입력 내용을 폐기하고 이동할까요?')) return
    setEditing(false)
    setEditor(undefined)
    setClaimSection(undefined)
    setClaimFilter('')
    setShowGuide(next === 'guide')
    if (next !== 'guide') setSection(next)
    select(id)
    setPreview('')
    setError('')
  }

  function open(value: Editor) {
    setEditor(value)
    setEditing(true)
    setPreview('')
    setError('')
  }

  function commit(action: string, id: string, update: (current: Bom) => Bom, reason = action) {
    if (!data) return
    try {
      const saved = insuranceRepository.save(data.revision, current => {
        const next = update(current)
        const newId = id || next[section].at(-1)?.id
        requireValid(newId, '저장할 객체가 없습니다.')
        return { ...next, history: [...next.history, { id: newId, date: new Date().toISOString(), action, reason }] }
      })
      setData(saved)
      select(id || saved[section].at(-1)?.id || '')
      setError('')
      setEditor(undefined)
      setEditing(false)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }

  function claimCommit(id: string, action: string, update: (data: Bom) => Bom, reason?: string) {
    if (!data) return false
    try {
      const saved = insuranceRepository.save(data.revision, current => ({ ...update(current),
        history: [...current.history, { id, action, reason: reason || action, date: new Date().toISOString() }] }))
      setData(saved)
      setError('')
      return true
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      return false
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (section === 'accounting' || !editor || !data) return
    const form = new FormData(event.currentTarget)
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    if (submitter?.value === 'preview') {
      try {
        const draft = saveDraft(data, 'contracts', form, editor.id, editor.base).contracts.at(-1)!
        setPreview(quote(data, draft).map(line => won(line.premium) + ' (' + line.basisPoints + 'bp)').join(' · '))
        setError('')
      } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
      return
    }
    commit('초안 저장', editor.id ?? '', current => saveDraft(current, section, form, editor.id, editor.base),
      field(form, 'reason') || '초안 저장')
  }

  const current = data?.[section].find(row => row.id === selected)
  const isCatalog = section === 'products' || section === 'coverages' || section === 'rates'
  const editId = editor?.id ?? editor?.base
  const catalog = data && isCatalog ? data[section].find(row => row.id === editId) : undefined
  const policy = data?.contracts.find(row => row.id === editId)
  const settlement = data?.settlements.find(row => row.id === editId)
  const query = (search[section] ?? '').toLowerCase()
  const filterDate = date[section] ?? ''
  const rows = data?.[section].filter(row => {
    const title = 'code' in row ? row.code + ('name' in row ? ' ' + row.name : '') : row.id
    return (row.id === selected || title.toLowerCase().includes(query)) &&
      (!filterDate || ('start' in row ? row.start <= filterDate && filterDate < row.end : row.date === filterDate)) &&
      (section !== 'contracts' || !status || ('status' in row && row.status === status))
  })
  const references = current && data ? [
    ...data.products.filter(row => row.coverages.some(line => line.id === current.id)).map(row => ['products', row.id, row.name] as const),
    ...data.rates.filter(row => row.product === current.id || row.coverage === current.id).map(row => ['rates', row.id, row.name] as const),
    ...data.contracts.filter(row => row.product === current.id || row.previous === current.id ||
      row.selections.some(line => line.coverage === current.id) || row.snapshot.some(line => line.rate === current.id))
      .map(row => ['contracts', row.id, row.code + ' 차수 ' + row.revision] as const),
    ...data.settlements.filter(row => row.previous === current.id || data.targets.some(target => target.id === row.target && target.policy === current.id))
      .map(row => ['settlements', row.id, '정산 ' + won(row.amount)] as const),
    ...data.accounting.filter(row => row.source === current.id).map(row => ['accounting', row.id, eventLabels[row.type]] as const),
  ] : []
  const outgoing = current && data ? [
    ...data.products.filter(row => ('product' in current && current.product === row.id)).map(row => ['products', row.id, row.name] as const),
    ...data.coverages.filter(row => ('coverages' in current && current.coverages.some(line => line.id === row.id)) ||
      ('coverage' in current && current.coverage === row.id) ||
      ('selections' in current && current.selections.some(line => line.coverage === row.id)))
      .map(row => ['coverages', row.id, row.name] as const),
    ...data.rates.filter(row => 'snapshot' in current && current.snapshot.some(line => line.rate === row.id))
      .map(row => ['rates', row.id, row.name] as const),
    ...data.contracts.filter(row => ('previous' in current && current.previous === row.id) ||
      ('source' in current && current.source === row.id) ||
      ('target' in current && data.targets.some(target => target.id === current.target && target.policy === row.id)))
      .map(row => ['contracts', row.id, row.code + ' 차수 ' + row.revision] as const),
    ...data.settlements.filter(row => ('previous' in current && current.previous === row.id) || ('source' in current && current.source === row.id))
      .map(row => ['settlements', row.id, '정산 ' + won(row.amount)] as const),
  ] : []

  const activeTab = showGuide ? 'guide' : claimSection ?? section
  const tabs = [...(Object.keys(sections) as Section[]).filter(key => key !== 'accounting')
    .map(key => ({ key, label: sections[key], open: () => navigate(key) })),
    ...(Object.keys(claimSections) as ClaimSection[]).map(key => ({ key, label: claimSections[key], open: () => openClaimSection(key) })),
    { key: 'assets', label: '변액보험 자산관리', open: () => openClaimSection('assets') },
    { key: 'accounting', label: '회계', open: () => navigate('accounting') },
    { key: 'guide', label: '사용 가이드', open: () => navigate('guide') },
  ]

  return <div className="insurance">
    <h1>보험</h1>
    <div role="tablist" aria-label="보험 업무" className="insurance-tabs">
      {tabs.map((tab, index) => <button key={tab.key} id={'insurance-tab-' + tab.key} type="button" role="tab"
        aria-selected={activeTab === tab.key} aria-controls="insurance-tab-panel" tabIndex={activeTab === tab.key ? 0 : -1}
        onClick={tab.open} onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            tab.open()
            return
          }
          const positions = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }
          if (!Object.hasOwn(positions, event.key)) return
          event.preventDefault()
          const next = (positions[event.key as keyof typeof positions] + tabs.length) % tabs.length
          event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
        }}>{tab.label}</button>)}
    </div>
    <div id="insurance-tab-panel" role="tabpanel" aria-labelledby={'insurance-tab-' + activeTab} tabIndex={0} className="insurance-content">
    {showGuide ? <InsuranceGuide navigate={next => {
      if (next === 'assets' || next in claimSections) openClaimSection(next as ClaimSection | 'assets')
      else navigate(next as Section)
    }} /> : <>
    {loadError && <p role="alert">{loadError}</p>}
    {error && <p role="alert">{error}</p>}
    {(loadError || error) && <button type="button" onClick={() => {
      if (editing && !window.confirm('입력 내용을 폐기하고 다시 불러올까요?')) return
      setEditor(undefined)
      setEditing(false)
      setError('')
      setAttempt(value => value + 1)
    }}>다시 불러오기</button>}
    {!data && !loadError && <p role="status">보험 데이터를 불러오는 중입니다.</p>}
    {data && claimSection === 'assets' && <AssetWorkspace data={data} commit={claimCommit} editing={editing} setEditing={setEditing} />}
    {data && claimSection && claimSection !== 'assets' && <ClaimWorkspace key={claimSection} data={data} section={claimSection} editing={editing}
      setEditing={setEditing} commit={claimCommit} navigate={openClaimSection} selected={claimSelected} select={setClaimSelected} />}
    {data && !claimSection && <>
      <header className="insurance-page-heading"><h2>{sections[section]}</h2>
        {section !== 'accounting' && !editing && <button className="insurance-primary" type="button" onClick={() => open({})}>신규 등록</button>}
      </header>
      {section === 'accounting' && <ClaimAccounting key={claimFilter} data={data} filter={claimFilter} port={port} commit={claimCommit}
        openClaim={id => openClaimSection('claims', id)} editing={editing} setEditing={setEditing} />}
      <section className="insurance-search" aria-label={sections[section] + ' 검색'}>
        <h3>{section === 'accounting' ? '보험료 회계 검색' : '검색 조건'}</h3>
        <div className="insurance-fields">
        <label>검색<input type="search" value={search[section] ?? ''}
          onChange={event => setSearch({ ...search, [section]: event.target.value })} /></label>
        <label>기준일<input type="date" value={filterDate} onChange={event => setDate({ ...date, [section]: event.target.value })} /></label>
        {section === 'contracts' && <label>계약 상태<select value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">전체</option>{(['draft', 'confirmed', 'cancelled'] as const).map(value =>
            <option key={value} value={value}>{statusLabels[value]}</option>)}
        </select></label>}
        </div>
      </section>
      {section === 'settlements' && <ul aria-label="정산 대상">{data.targets.map(target => <li key={target.id}>
        {data.contracts.find(row => row.id === target.policy)?.code} / {target.type === 'charge' ? '청구' : '환급'} {won(target.amount)} · 잔액 {won(target.amount - allocated(data, target.id))}
      </li>)}</ul>}
      <section className="insurance-list" aria-label={sections[section] + ' 목록'}>
      <header><h3>{section === 'accounting' ? '보험료 회계 목록' : sections[section] + ' 목록'}</h3><span>{rows?.length ?? 0}건</span></header>
      {rows?.length ? <ul>{rows.map(row => <li key={row.id}>
        <button type="button" aria-current={selected === row.id ? 'true' : undefined} onClick={() => navigate(section, row.id)}>
          {'name' in row ? row.code + ' · ' + row.name + ' v' + row.version :
            'code' in row ? row.code + ' · 차수 ' + row.revision :
              'type' in row ? eventLabels[row.type] + ' · ' + won(row.amount) : won(row.amount) + ' · ' + row.date}
          {'status' in row && <span className="insurance-status" data-status={row.status}>{statusLabels[row.status]}</span>}
        </button>
      </li>)}</ul> : <p className="insurance-empty">조회할 객체가 없습니다.</p>}
      </section>
      {current && !editing && <section className="insurance-detail">
        <DetailHeader title={'name' in current ? current.name : 'code' in current ? current.code :
          'type' in current ? eventLabels[current.type] : '정산 상세'}
          status={'status' in current ? statusLabels[current.status] : 'reviewed' in current ? (current.reviewed ? '검토 완료' : '검토 대기') : undefined}
          tone={'status' in current ? current.status : 'reviewed' in current && current.reviewed ? 'confirmed' : undefined} />
        {'start' in current && <DetailFacts items={[
          ['코드', current.code], ['버전', 'v' + current.version], ['적용 시작일', current.start], ['적용 종료일 (제외)', current.end],
          ...('limit' in current ? [['가입 한도', won(current.limit)], ['자기부담금', won(current.deductible)]] as const : []),
          ...('basisPoints' in current ? [['요율', current.basisPoints + 'bp']] as const : []),
        ]} />}
        {'basisPoints' in current && <>
          <p>가입금액 × {current.basisPoints}bp · 담보별 원 단위 반올림</p>
          <form className="insurance-fields" onSubmit={event => {
            event.preventDefault()
            try {
              const amount = Number(field(new FormData(event.currentTarget), 'amount'))
              const coverage = data.coverages.find(row => row.id === current.coverage)
              requireValid(coverage && amount <= coverage.limit, '담보 가입 한도를 확인하세요.')
              setPreview(won(ratePremium(amount, current.basisPoints)))
              setError('')
            } catch (failure) { setPreview(''); setError(failure instanceof Error ? failure.message : String(failure)) }
          }}><Field name="amount" label="가입금액 (원)" type="number" /><button>보험료 미리보기</button></form>
          {preview && <p role="status">{preview}</p>}
        </>}
        {'coverages' in current && <section className="insurance-detail-block"><h4>담보 구성</h4>
          <ul className="insurance-detail-rows">{current.coverages.map(line => <li key={line.id}>
            {data.coverages.find(row => row.id === line.id)?.name} <span className="insurance-status">{line.required ? '필수' : '선택'}</span>
          </li>)}</ul></section>}
        {'snapshot' in current && <>
          <DetailFacts highlighted items={[
            ['보험료', won(current.premium)], ['보험료 차액', won(current.difference)], ['계약 차수', current.revision + '차'],
          ]} />
          <DetailFacts items={[
            ['계약 시작일', current.date], ['계약 종료일', current.end],
            ...(current.cancellationDate ? [['해지 효력일', current.cancellationDate]] as const : []),
          ]} />
          {current.snapshot.length > 0 && <section className="insurance-detail-block"><h4>담보별 보험료</h4>
            <div className="table-scroll"><table><thead><tr><th scope="col">담보</th><th scope="col">가입금액</th>
              <th scope="col">요율</th><th scope="col">보험료</th></tr></thead><tbody>
              {current.snapshot.map(line => <tr key={line.coverage}>
                <th scope="row">{data.coverages.find(row => row.id === line.coverage)?.name}</th>
                <td className="number">{won(line.amount)}</td><td>{line.basisPoints}bp</td><td className="number">{won(line.premium)}</td>
              </tr>)}
            </tbody></table></div>
          </section>}
        </>}
        {'target' in current && <DetailFacts items={[
          ['기준일', current.date], [current.previous ? '취소 조정 금액' : '배정 금액', won(current.amount)],
        ]} />}
        {'source' in current && (() => {
          const candidate = journal(data, current)
          return <><DetailFacts highlighted items={[
            ['차변 · ' + (candidate.debit ?? '계정 미지정'), won(candidate.amount)],
            ['대변 · ' + (candidate.credit ?? '계정 미지정'), won(candidate.amount)],
          ]} />
            <DetailFacts items={ [['업무일', current.date], ['계정 매핑', candidate.mapping || '누락']] } />
            {!current.reviewed && <button type="button" onClick={() => commit('분개 후보 검토', current.id, latest =>
              ({ ...latest, accounting: latest.accounting.map(row => row.id === current.id ? review(latest, row) : row) }))}>검토 완료</button>}
          </>
        })()}
        {([['참조 대상', outgoing], ['사용 객체', references]] as const).map(([label, links]) =>
          links.length > 0 && <section className="insurance-detail-block" key={label}><h4>{label}</h4><ul className="insurance-related">
            {links.map(([targetSection, id, title]) => <li key={id}><button type="button"
              onClick={() => navigate(targetSection, id)}>{title}</button></li>)}
          </ul></section>)}
        <details className="insurance-detail-disclosure"><summary>변경 이력 및 객체 ID</summary><p>객체 ID <code>{current.id}</code></p><ul>{data.history.filter(item => item.id === current.id).map((item, index) =>
          <li key={index}>{new Date(item.date).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} · {item.action} · {item.reason}</li>)}</ul></details>
        {section !== 'accounting' && 'status' in current && current.status === 'draft' && <div className="insurance-actions">
          <button type="button" onClick={() => open({ id: current.id })}>편집</button>
          <button type="button" onClick={() => {
            if (window.confirm('이 초안을 삭제할까요?')) commit('초안 삭제', current.id, latest => deleteDraft(latest, section, current.id))
          }}>삭제</button>
          <button className="insurance-primary" type="button" onClick={() => commit(isCatalog ? '적용' : '확정', current.id, latest =>
            section === 'contracts' ? confirmPolicy(latest, current.id) : section === 'settlements' ?
              confirmSettlement(latest, current.id) : activate(latest, section, current.id))}>{isCatalog ? '적용' : '확정'}</button>
        </div>}
        {isCatalog && 'start' in current && current.status === 'active' && <div className="insurance-actions">
          <button type="button" onClick={() => open({ base: current.id })}>새 버전</button>
          <form onSubmit={event => {
            event.preventDefault()
            const end = field(new FormData(event.currentTarget), 'end')
            commit('적용 종료일 변경', current.id, latest => {
              requireValid(dateValid(end) && end > current.start && end < current.end, '현재 적용 기간 안의 종료일을 입력하세요.')
              requireValid(!latest.contracts.some(row => row.status !== 'draft' && row.date >= end &&
                (row.product === current.id || row.snapshot.some(line => line.coverage === current.id || line.rate === current.id))),
              '이미 확정한 계약에 적용된 기간을 소급하여 종료할 수 없습니다.')
              requireValid(section === 'products' || !latest.products.some(row => row.status === 'active' && row.end > end &&
                (row.coverages.some(line => line.id === current.id) || (section === 'rates' && 'product' in current && row.id === current.product))),
              '연결된 적용 상품의 종료일을 먼저 조정하세요.')
              return { ...latest, [section]: latest[section].map(row => row.id === current.id ? { ...row, end } : row) }
            }, end)
          }}><Field name="end" label="적용 종료일" type="date" /><button>종료일 변경</button></form>
        </div>}
        {'snapshot' in current && current.status === 'confirmed' && !data.contracts.some(row => row.previous === current.id) &&
          <div className="insurance-actions"><button type="button" onClick={() => open({ base: current.id })}>변경 차수 작성</button>
            <form onSubmit={event => {
              event.preventDefault()
              const form = new FormData(event.currentTarget)
              commit('계약 해지', '', latest => confirmPolicy(latest, current.id, field(form, 'date')), field(form, 'reason'))
            }}><Field name="date" label="해지 효력일" type="date" /><Field name="reason" label="해지 사유" /><button>해지</button></form>
          </div>}
      </section>}
      {editor && editing && <form className="insurance-editor" onSubmit={submit}>
        <h3>{editor.id ? '초안 편집' : editor.base ? '새 버전 또는 변경 차수' : '신규 등록'}</h3>
        {isCatalog && <>
          <Field name="code" label="코드" value={catalog?.code} />
          <Field name="name" label="이름" value={catalog?.name} />
          <Field name="start" label="적용 시작일" type="date" value={editor.base ? catalog?.end : catalog?.start} />
          <Field name="end" label="적용 종료일" type="date" value={editor.base ? '' : catalog?.end} />
        </>}
        {section === 'products' && <ProductFields data={data} row={data.products.find(row => row.id === editId)} />}
        {section === 'coverages' && <CoverageFields row={data.coverages.find(row => row.id === editId)} />}
        {section === 'rates' && <RateFields data={data} row={data.rates.find(row => row.id === editId)} />}
        {section === 'contracts' && <ContractFields data={data} row={policy} />}
        {section === 'settlements' && <SettlementFields data={data} row={settlement} />}
        <Field name="reason" label="작성·변경 사유" required={false} />
        <div className="insurance-actions"><button type="submit">초안 저장</button>
          {section === 'contracts' && <button type="submit" value="preview">보험료 미리보기</button>}
          <button type="button" onClick={() => navigate(section, selected)}>취소</button></div>
        {preview && <p role="status">{preview}</p>}
      </form>}
    </>}
    </>}
    </div>
  </div>
}
