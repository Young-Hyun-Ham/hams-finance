export type ClaimEventType = 'claimApproval' | 'claimPayment' | 'claimReversal'

export interface PostingRequest {
  eventId: string
  type: ClaimEventType
  claimId: string
  sourceId: string
  approval: string
  previous: string
  original: string
  businessDate: string
  postingDate: string
  departmentId: string
  debit: string
  credit: string
  amount: number
  currency: 'KRW'
  mapping: 1
}

export interface PostingResult {
  id: string
  number: string
  request: PostingRequest
  originalId?: string
}

export interface PostingPort {
  get: (id: string) => PostingResult | undefined
  post: (request: PostingRequest) => PostingResult
  open: (result: PostingResult) => void
}

export function sameRequest(a: PostingRequest, b: PostingRequest) {
  return Object.keys(a).length === Object.keys(b).length &&
    (Object.keys(a) as (keyof PostingRequest)[]).every(key => a[key] === b[key])
}
