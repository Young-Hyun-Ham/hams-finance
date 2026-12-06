import { validateAssets } from '../assets/validateAssets'
import { validateClaims } from '../claims/validateClaims'
import type { Bom, Policy, Version } from './bomTypes'

export function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

export function dateValid(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
}

export function money(amount: number, minimum = 1) {
  return Number.isSafeInteger(amount) && amount >= minimum
}

export function effective(row: Version, date: string) {
  return row.status === 'active' && row.start <= date && date < row.end
}

export function ratePremium(amount: number, basisPoints: number) {
  requireValid(money(amount), '가입금액을 양의 원 단위 정수로 입력하세요.')
  const premium = Number((BigInt(amount) * BigInt(basisPoints) + 5000n) / 10000n)
  requireValid(money(premium, 0), '산출 보험료가 허용 범위를 벗어났습니다.')
  return premium
}

export function quote(data: Bom, policy: Policy) {
  const product = data.products.find(row => row.id === policy.product && effective(row, policy.date))
  requireValid(product, '기준일에 적용 가능한 상품을 선택하세요.')
  requireValid(policy.selections.length > 0 && product.coverages.every(component =>
    !component.required || policy.selections.some(line => line.coverage === component.id)), '필수 담보를 선택하세요.')
  requireValid(new Set(policy.selections.map(line => line.coverage)).size === policy.selections.length, '담보는 한 번씩 선택하세요.')
  return policy.selections.map(line => {
    const coverage = data.coverages.find(row => row.id === line.coverage && effective(row, policy.date))
    requireValid(coverage && product.coverages.some(component => component.id === line.coverage), '상품에 연결된 유효 담보를 선택하세요.')
    requireValid(money(line.amount) && line.amount <= coverage.limit, '가입금액이 담보 한도를 초과했거나 올바르지 않습니다.')
    const rates = data.rates.filter(rate =>
      rate.product === product.id && rate.coverage === coverage.id && effective(rate, policy.date))
    requireValid(rates.length === 1, '기준일의 적용 요율이 하나여야 합니다.')
    const rate = rates[0]
    const premium = ratePremium(line.amount, rate.basisPoints)
    return { ...line, rate: rate.id, basisPoints: rate.basisPoints, premium }
  })
}

export function allocated(data: Bom, target: string) {
  return data.settlements.filter(row => row.target === target && row.status === 'confirmed')
    .reduce((total, row) => total + (row.previous ? -row.amount : row.amount), 0)
}

export function validateBom(input: unknown): Bom {
  const data = input as Bom
  requireValid(data && data.schemaVersion === 2 && money(data.revision, 0), '보험 저장 버전을 확인하세요.')
  const collections = [data.products, data.coverages, data.rates, data.contracts, data.targets, data.settlements, data.accounting]
  requireValid(collections.every(Array.isArray) && Array.isArray(data.history), '보험 저장 형식이 올바르지 않습니다.')
  const ids = collections.flatMap(rows => rows.map(row => row.id))
  requireValid(ids.every(id => typeof id === 'string' && id) && new Set(ids).size === ids.length, '보험 객체 식별자가 올바르지 않습니다.')
  for (const rows of [data.products, data.coverages, data.rates]) {
    for (const row of rows) {
      requireValid(typeof row.code === 'string' && row.code.trim() && typeof row.name === 'string' && row.name.trim() &&
        money(row.version) && dateValid(row.start) && dateValid(row.end) && row.start < row.end &&
        ['active', 'draft'].includes(row.status), '기준정보의 코드·이름·기간을 확인하세요.')
      requireValid(!rows.some(other => other.id !== row.id && other.code === row.code &&
        (row.version === other.version || (row.status === 'active' && other.status === 'active' &&
          row.start < other.end && other.start < row.end))), '같은 코드의 버전 또는 적용 기간이 중복됩니다.')
    }
  }
  for (const coverage of data.coverages) {
    requireValid(money(coverage.limit) && money(coverage.deductible, 0) && coverage.deductible <= coverage.limit, '담보 한도와 자기부담금을 확인하세요.')
  }
  for (const product of data.products) {
    requireValid(Array.isArray(product.coverages) && product.coverages.length &&
      new Set(product.coverages.map(line => line.id)).size === product.coverages.length &&
      product.coverages.every(line => typeof line.required === 'boolean' && data.coverages.some(row => row.id === line.id)),
    '상품의 담보 구성을 확인하세요.')
  }
  for (const rate of data.rates) {
    requireValid(money(rate.basisPoints, 0) && rate.basisPoints <= 10000 &&
      data.products.some(row => row.id === rate.product && row.coverages.some(line => line.id === rate.coverage)),
    '요율의 상품·담보 또는 적용률을 확인하세요.')
    requireValid(!data.rates.some(other => other.id !== rate.id && rate.status === 'active' && other.status === 'active' &&
      other.product === rate.product && other.coverage === rate.coverage &&
      rate.start < other.end && other.start < rate.end), '상품·담보에 적용되는 요율 기간이 겹칩니다.')
  }
  for (const policy of data.contracts) {
    requireValid(typeof policy.code === 'string' && policy.code && dateValid(policy.date) && dateValid(policy.end) &&
      policy.date < policy.end && money(policy.revision) && money(policy.premium, 0) && Number.isSafeInteger(policy.difference) &&
      ['draft', 'confirmed', 'cancelled'].includes(policy.status) &&
      (policy.status !== 'cancelled' || (policy.cancellationDate && dateValid(policy.cancellationDate) &&
        policy.date <= policy.cancellationDate && policy.cancellationDate < policy.end)) &&
      (policy.revision === 1 ? policy.previous === '' : data.contracts.some(row => row.id === policy.previous &&
        row.code === policy.code && row.revision === policy.revision - 1 && row.status === 'confirmed')) &&
      !data.contracts.some(row => row.id !== policy.id && row.code === policy.code && row.revision === policy.revision) &&
      data.products.some(row => row.id === policy.product) &&
      policy.selections.every(line => money(line.amount) && data.coverages.some(row => row.id === line.coverage)) &&
      policy.snapshot.every(line => money(line.premium, 0) && data.rates.some(row => row.id === line.rate && row.coverage === line.coverage)),
    '계약 차수, 날짜 또는 참조를 확인하세요.')
  }
  for (const target of data.targets) {
    requireValid(money(target.amount) && ['charge', 'refund'].includes(target.type) &&
      data.contracts.some(row => row.id === target.policy && row.status !== 'draft') &&
      allocated(data, target.id) >= 0 && allocated(data, target.id) <= target.amount, '정산 대상과 배정액을 확인하세요.')
  }
  for (const row of data.settlements) {
    requireValid(money(row.amount) && dateValid(row.date) && ['draft', 'confirmed'].includes(row.status) &&
      data.targets.some(target => target.id === row.target), '정산의 대상, 날짜 또는 금액을 확인하세요.')
    if (row.previous) {
      const original = data.settlements.find(item => item.id === row.previous && !item.previous &&
        item.status === 'confirmed' && item.target === row.target && item.date <= row.date)
      requireValid(original && data.settlements.filter(item => item.previous === original.id && item.status === 'confirmed')
        .reduce((sum, item) => sum + item.amount, 0) <= original.amount, '취소 조정액이 원 정산의 유효 금액을 초과합니다.')
    }
  }
  for (const event of data.accounting) {
    requireValid(money(event.amount) && dateValid(event.date) && typeof event.reviewed === 'boolean' &&
      ['charge', 'receipt', 'refund', 'adjustment'].includes(event.type) &&
      event.id === event.source + ':' + event.type &&
      (data.contracts.some(row => row.id === event.source && row.status !== 'draft') ||
        data.settlements.some(row => row.id === event.source && row.status === 'confirmed')), '회계 이벤트의 원천 또는 유형을 확인하세요.')
  }
  validateClaims(data, ids)
  validateAssets(data.assets)
  return data
}
