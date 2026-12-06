import type { PostingRequest } from '../insurance/accounting/postingTypes'
import { useEffect, useState } from 'react'
import { financeRepository } from '../../backend/finance/localStorageFinanceRepository'
import type { MasterChange } from '../../backend/finance/financeRepository'
import type { Ledger, VoucherInput } from './ledgerTypes'

function message(error: unknown) {
  return error instanceof Error ? error.message : '원장 처리 중 오류가 발생했습니다.'
}

export function useVouchers() {
  const [ledger, setLedger] = useState<Ledger>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let controller: AbortController | undefined
    function refresh() {
      controller?.abort()
      const request = new AbortController()
      controller = request
      financeRepository.load(request.signal).then(
        result => {
          if (!request.signal.aborted) {
            setLedger(result)
            setError('')
          }
        },
        failure => {
          if (!request.signal.aborted) setError(message(failure))
        },
      )
    }
    refresh()
    const unsubscribe = financeRepository.subscribe(refresh)
    return () => {
      controller?.abort()
      unsubscribe()
    }
  }, [attempt])

  function commit(operation: () => Ledger) {
    try {
      setLedger(operation())
      setError('')
      return ''
    } catch (failure) {
      return message(failure)
    }
  }

  return {
    lookupClaim: financeRepository.lookupClaim,
    postClaim(request: PostingRequest) {
      const { ledger, result } = financeRepository.postClaim(request)
      setLedger(ledger)
      setError('')
      return result
    },
    ledger, error, retry: () => { setError(''); setAttempt(value => value + 1) },
    save(input: VoucherInput, revision: number, id?: string) {
      return commit(() => id ? financeRepository.updateVoucher(id, input, revision) : financeRepository.createVoucher(input, revision))
    },
    changeMaster(input: MasterChange, revision: number) {
      return commit(() => financeRepository.changeMaster(input, revision))
    },
    remove(id: string, revision: number) {
      return commit(() => financeRepository.deleteVoucher(id, revision))
    },
  }
}
