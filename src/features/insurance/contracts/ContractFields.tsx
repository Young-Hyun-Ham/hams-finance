import { useState } from 'react'
import type { Bom, Policy } from '../bom/bomTypes'
import { Field } from '../bom/formFields'

export function ContractFields({ data, row }: { data: Bom; row?: Policy }) {
  const [productId, setProductId] = useState(row?.product ?? '')
  const product = data.products.find(item => item.id === productId)
  return <>
    <Field name="code" label="계약번호" value={row?.code} />
    <Field name="date" label="계약 시작·요율 기준일" type="date" value={row?.date} />
    <Field name="end" label="계약 종료일" type="date" value={row?.end} />
    <label>상품 버전<select name="product" required value={productId} onChange={event => setProductId(event.target.value)}>
      <option value="">선택</option>
      {data.products.filter(item => item.status === 'active').map(item =>
        <option key={item.id} value={item.id}>{item.name} v{item.version}</option>)}
    </select></label>
    {product?.coverages.map(component => <Field key={component.id} name={'amount:' + component.id}
      label={(data.coverages.find(row => row.id === component.id)?.name ?? component.id) + ' 가입금액 (원)'}
      type="number" required={component.required}
      value={row?.selections.find(line => line.coverage === component.id)?.amount} />)}
  </>
}
