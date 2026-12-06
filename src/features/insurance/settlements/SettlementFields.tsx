import type { Bom, Settlement } from '../bom/bomTypes'
import { allocated } from '../bom/bomValidation'
import { Field, Select } from '../bom/formFields'

export function SettlementFields({ data, row }: { data: Bom; row?: Settlement }) {
  return <>
    <Select name="target" label="정산 대상" value={row?.target} options={data.targets.map(target => {
      const policy = data.contracts.find(item => item.id === target.policy)
      return { id: target.id, label: (policy?.code ?? '') + ' / ' + (target.type === 'charge' ? '청구' : '환급') +
        ' / 잔액 ' + (target.amount - allocated(data, target.id)).toLocaleString('ko-KR') + '원' }
    })} />
    <Select name="previous" label="취소 조정할 원 정산" value={row?.previous} required={false}
      options={data.settlements.filter(item => item.status === 'confirmed' && !item.previous)
        .map(item => ({ id: item.id, label: item.id + ' / ' + item.amount.toLocaleString('ko-KR') + '원' }))} />
    <Field name="date" label="정산 기준일" type="date" value={row?.date} />
    <Field name="amount" label="배정 금액 (원)" type="number" value={row?.amount} />
  </>
}
