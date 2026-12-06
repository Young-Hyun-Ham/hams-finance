import type { Bom, Product } from '../bom/bomTypes'

export function ProductFields({ data, row }: { data: Bom; row?: Product }) {
  return <fieldset><legend>담보 구성</legend>
    {data.coverages.map(coverage => <label key={coverage.id}>{coverage.name} · {coverage.code} v{coverage.version}
      <select name={'coverage:' + coverage.id} defaultValue={
        row?.coverages.find(item => item.id === coverage.id)?.required ? 'required' :
          row?.coverages.some(item => item.id === coverage.id) ? 'optional' : ''}>
        <option value="">제외</option><option value="required">필수</option><option value="optional">선택</option>
      </select>
    </label>)}
  </fieldset>
}

