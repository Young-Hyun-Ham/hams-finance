import { requireValid, validateBom } from '../../features/insurance/bom/bomValidation'
import type { InsuranceRepository } from './insuranceRepository'

const key = 'hams-finance:insurance-bom'

function read() {
  const raw = localStorage.getItem(key)
  if (raw === null) return null
  const value = JSON.parse(raw)
  if (value?.schemaVersion !== 1) return validateBom(value)
  return write({ ...value, schemaVersion: 2, revision: value.revision + 1,
    claims: [], assessments: [], payments: [], claimEvents: [] })
}

function write(input: unknown) {
  const data = validateBom(input)
  localStorage.setItem(key, JSON.stringify(data))
  return data
}

export const insuranceRepository: InsuranceRepository = {
  async load(signal) {
    const saved = read()
    if (saved) return saved
    const response = await fetch(import.meta.env.BASE_URL + 'data/insurance-sample.json', { signal })
    requireValid(response.ok, '보험 샘플을 불러오지 못했습니다.')
    const sample: unknown = await response.json()
    signal.throwIfAborted()
    return read() ?? write(sample)
  },
  save(revision, update) {
    const current = read()
    requireValid(current && current.revision === revision, '다른 화면에서 변경했습니다. 다시 불러온 뒤 편집하세요.')
    return write({ ...update(current), revision: revision + 1 })
  },
}
