import type { Coverage } from '../bom/bomTypes'
import { Field } from '../bom/formFields'

export function CoverageFields({ row }: { row?: Coverage }) {
  return <><Field name="limit" label="가입 한도 (원)" type="number" value={row?.limit} />
    <Field name="deductible" label="자기부담금 (원)" type="number" value={row?.deductible ?? 0} /></>
}
