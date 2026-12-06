export function Field({ name, label, value = '', type = 'text', required = true }: {
  name: string; label: string; value?: string | number; type?: string; required?: boolean
}) {
  return <label>{label}<input name={name} type={type} defaultValue={value} required={required} /></label>
}

export function Select({ name, label, value, options, required = true }: {
  name: string; label: string; value?: string; options: { id: string; label: string }[]; required?: boolean
}) {
  return <label>{label}<select name={name} defaultValue={value ?? ''} required={required}>
    <option value="">선택</option>
    {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
  </select></label>
}

