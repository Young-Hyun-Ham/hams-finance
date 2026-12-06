import type { Bom } from '../../features/insurance/bom/bomTypes'

export interface InsuranceRepository {
  load(signal: AbortSignal): Promise<Bom>
  save(revision: number, update: (current: Bom) => Bom): Bom
}
