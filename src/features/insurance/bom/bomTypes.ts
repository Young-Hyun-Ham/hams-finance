import type { AssetBook } from '../assets/assets'
import type { Claims } from '../claims/claims'

export interface Version {
  id: string
  code: string
  version: number
  name: string
  start: string
  end: string
  status: 'draft' | 'active'
}
export interface Coverage extends Version { limit: number; deductible: number }
export interface Product extends Version { coverages: { id: string; required: boolean }[] }
export interface Rate extends Version { product: string; coverage: string; basisPoints: number }
export interface Policy {
  id: string
  code: string
  revision: number
  previous: string
  date: string
  end: string
  product: string
  selections: { coverage: string; amount: number }[]
  status: 'draft' | 'confirmed' | 'cancelled'
  cancellationDate?: string
  premium: number
  difference: number
  snapshot: { coverage: string; rate: string; basisPoints: number; amount: number; premium: number }[]
}
export interface Target { id: string; policy: string; amount: number; type: 'charge' | 'refund' }
export interface Settlement {
  id: string
  target: string
  previous: string
  amount: number
  date: string
  status: 'draft' | 'confirmed'
}
export interface AccountingEvent {
  id: string
  source: string
  date: string
  type: 'charge' | 'receipt' | 'refund' | 'adjustment'
  amount: number
  reviewed: boolean
}
export interface Bom extends Claims {
  assets?: AssetBook
  schemaVersion: 2
  revision: number
  products: Product[]
  coverages: Coverage[]
  rates: Rate[]
  contracts: Policy[]
  targets: Target[]
  settlements: Settlement[]
  accounting: AccountingEvent[]
  history: { id: string; date: string; action: string; reason: string }[]
}
export type Catalog = 'products' | 'coverages' | 'rates'
export type Section = Catalog | 'contracts' | 'settlements' | 'accounting'
