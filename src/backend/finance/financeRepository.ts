import type { PostingRequest, PostingResult } from '../../features/insurance/accounting/postingTypes'
import type { Ledger, VoucherInput } from '../../features/finance/ledgerTypes'

export type MasterChange =
  | { kind: 'accounts', item: Ledger['accounts'][number], id?: string }
  | { kind: 'budgetSubjects', item: Ledger['budgetSubjects'][number], id?: string }
  | { kind: 'accounts' | 'budgetSubjects', id: string, item: null }

export interface FinanceRepository {
  load(signal: AbortSignal): Promise<Ledger>
  createVoucher(input: VoucherInput, revision: number): Ledger
  updateVoucher(id: string, input: VoucherInput, revision: number): Ledger
  deleteVoucher(id: string, revision: number): Ledger
  changeMaster(change: MasterChange, revision: number): Ledger
  lookupClaim(eventId: string): PostingResult | undefined
  postClaim(request: PostingRequest): { ledger: Ledger; result: PostingResult }
  subscribe(listener: () => void): () => void
}
