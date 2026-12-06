import type { AccountingEvent, Bom, Catalog, Policy, Section } from './bomTypes'
import { money, quote, requireValid } from './bomValidation'

export const field = (form: FormData, key: string) => String(form.get(key) ?? '').trim()

export function saveDraft(data: Bom, section: Exclude<Section, 'accounting'>, form: FormData, id?: string, baseId?: string): Bom {
  const newId = id ?? crypto.randomUUID()
  if (section === 'contracts') {
    const previous = data.contracts.find(row => row.id === baseId)
    const current = data.contracts.find(row => row.id === id)
    requireValid(!id || current?.status === 'draft', '초안만 편집할 수 있습니다.')
    const product = data.products.find(row => row.id === field(form, 'product'))
    requireValid(product, '상품을 선택하세요.')
    const row: Policy = {
      id: newId, code: previous?.code ?? current?.code ?? field(form, 'code').toUpperCase(),
      revision: current?.revision ?? (previous ? previous.revision + 1 : 1),
      previous: current?.previous ?? previous?.id ?? '', date: field(form, 'date'), end: field(form, 'end'),
      product: product.id, status: 'draft', premium: 0, difference: 0, snapshot: [],
      selections: product.coverages.flatMap(line => {
        const amount = field(form, 'amount:' + line.id)
        return amount ? [{ coverage: line.id, amount: Number(amount) }] : []
      }),
    }
    return { ...data, contracts: [...data.contracts.filter(item => item.id !== id), row] }
  }
  if (section === 'settlements') {
    requireValid(!id || data.settlements.some(row => row.id === id && row.status === 'draft'), '초안만 편집할 수 있습니다.')
    return { ...data, settlements: [...data.settlements.filter(row => row.id !== id), {
      id: newId, target: field(form, 'target'), previous: field(form, 'previous'), date: field(form, 'date'),
      amount: Number(field(form, 'amount')), status: 'draft',
    }] }
  }
  const current = data[section].find(row => row.id === id)
  const base = data[section].find(row => row.id === baseId)
  requireValid(!id || current?.status === 'draft', '초안만 편집할 수 있습니다.')
  const code = current?.code ?? base?.code ?? field(form, 'code').toUpperCase()
  const version = current?.version ?? (base ? Math.max(...data[section].filter(row => row.code === code).map(row => row.version)) + 1 : 1)
  const entry = { id: newId, code, version, name: field(form, 'name'), start: field(form, 'start'),
    end: field(form, 'end'), status: 'draft' as const }
  switch (section) {
    case 'products': return { ...data, products: [...data.products.filter(row => row.id !== id), {
      ...entry, coverages: data.coverages.flatMap(row => {
        const value = form.get('coverage:' + row.id)
        return value ? [{ id: row.id, required: value === 'required' }] : []
      }),
    }] }
    case 'coverages': return { ...data, coverages: [...data.coverages.filter(row => row.id !== id), {
      ...entry, limit: Number(field(form, 'limit')), deductible: Number(field(form, 'deductible')),
    }] }
    case 'rates': return { ...data, rates: [...data.rates.filter(row => row.id !== id), {
      ...entry, product: field(form, 'product'), coverage: field(form, 'coverage'), basisPoints: Number(field(form, 'basisPoints')),
    }] }
  }
}

export function activate(data: Bom, section: Catalog, id: string): Bom {
  const row = data[section].find(item => item.id === id)
  requireValid(row?.status === 'draft', '적용할 초안을 선택하세요.')
  if (section === 'products') {
    const product = data.products.find(item => item.id === id)!
    for (const component of product.coverages) {
      requireValid(data.coverages.some(item => item.id === component.id && item.status === 'active' &&
        item.start <= product.start && item.end >= product.end), '상품 기간 전체에 적용되는 담보가 필요합니다.')
      const rates = data.rates.filter(item => item.product === id && item.coverage === component.id)
        .sort((a, b) => a.start.localeCompare(b.start))
      let coveredUntil = product.start
      for (const rate of rates) {
        if (rate.start <= coveredUntil && rate.end > coveredUntil) coveredUntil = rate.end
      }
      requireValid(coveredUntil >= product.end, '상품 기간 전체에 적용되는 연결 요율이 필요합니다.')
    }
    return { ...data, products: data.products.map(item => item.id === id ? { ...item, status: 'active' } : item),
      rates: data.rates.map(item => item.product === id ? { ...item, status: 'active' } : item) }
  }
  if (section === 'rates') {
    const rate = data.rates.find(item => item.id === id)!
    requireValid(data.products.some(item => item.id === rate.product && item.status === 'active'),
      '상품 초안의 요율은 상품과 함께 적용합니다.')
  }
  return { ...data, [section]: data[section].map(item => item.id === id ? { ...item, status: 'active' } : item) }
}

function addEvent(data: Bom, source: string, date: string, type: AccountingEvent['type'], amount: number): Bom {
  return amount === 0 ? data : { ...data, accounting: [
    ...data.accounting, { id: source + ':' + type, source, date, type, amount, reviewed: false },
  ] }
}

export function confirmPolicy(data: Bom, id: string, cancelDate?: string): Bom {
  const row = data.contracts.find(item => item.id === id)
  requireValid(row, '계약을 찾을 수 없습니다.')
  if (cancelDate) {
    requireValid(row.status === 'confirmed' && row.date <= cancelDate && cancelDate < row.end &&
      !data.contracts.some(item => item.previous === id), '최신 확정 계약의 기간 내 해지일을 입력하세요.')
  } else {
    requireValid(row.status === 'draft', '계약 초안만 확정할 수 있습니다.')
    const previous = data.contracts.find(item => item.id === row.previous)
    requireValid(!previous || row.date >= previous.date, '이전 차수의 시작일 이후로 변경하세요.')
  }
  const snapshot = cancelDate ? row.snapshot : quote(data, row)
  const premium = cancelDate ? 0 : snapshot.reduce((sum, line) => sum + line.premium, 0)
  requireValid(money(premium, 0), '합계가 허용 범위를 벗어났습니다.')
  const previous = data.contracts.find(item => item.id === row.previous)
  const difference = premium - (cancelDate ? row.premium : previous?.premium ?? 0)
  const next: Policy = { ...row, snapshot, premium, difference,
    ...(cancelDate ? { id: crypto.randomUUID(), previous: id, revision: row.revision + 1, status: 'cancelled', cancellationDate: cancelDate } :
      { status: 'confirmed' }),
  }
  const type = difference < 0 ? 'refund' : 'charge'
  const amount = Math.abs(difference)
  const result: Bom = { ...data, contracts: [...data.contracts.filter(item => cancelDate || item.id !== id), next],
    targets: amount ? [...data.targets, { id: crypto.randomUUID(), policy: next.id, amount, type }] : data.targets,
  }
  return addEvent(result, next.id, cancelDate ?? next.date, type, amount)
}

export function confirmSettlement(data: Bom, id: string) {
  const row = data.settlements.find(item => item.id === id)
  requireValid(row?.status === 'draft', '정산 초안만 확정할 수 있습니다.')
  const target = data.targets.find(item => item.id === row.target)!
  const result: Bom = { ...data, settlements: data.settlements.map(item => item.id === id ? { ...item, status: 'confirmed' } : item) }
  return addEvent(result, id, row.date, row.previous ? 'adjustment' : target.type === 'refund' ? 'refund' : 'receipt', row.amount)
}

export function deleteDraft(data: Bom, section: Exclude<Section, 'accounting'>, id: string): Bom {
  requireValid(data[section].some(row => row.id === id && row.status === 'draft'), '초안만 삭제할 수 있습니다.')
  return { ...data, [section]: data[section].filter(row => row.id !== id) }
}
