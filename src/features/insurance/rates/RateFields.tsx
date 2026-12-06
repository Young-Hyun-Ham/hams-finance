import type { Bom, Rate } from '../bom/bomTypes'
import { Field, Select } from '../bom/formFields'

export function RateFields({ data, row }: { data: Bom; row?: Rate }) {
  return <><Select name="product" label="상품 버전" value={row?.product} options={data.products.map(item =>
    ({ id: item.id, label: item.name + ' v' + item.version }))} />
    <Select name="coverage" label="담보 버전" value={row?.coverage} options={data.coverages.map(item =>
      ({ id: item.id, label: item.name + ' v' + item.version }))} />
    <Field name="basisPoints" label="요율 (bp, 100bp = 1%)" type="number" value={row?.basisPoints} /></>
}
