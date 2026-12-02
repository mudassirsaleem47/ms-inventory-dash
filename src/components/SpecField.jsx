// One custom order field, drawn from its definition. Used by the New order form and the
// product editor's live preview, so both always look the same.
import { Check, Input, MultiPick, Select, Textarea } from './forms.jsx';

export const FIELD_TYPES = [
  ['text', 'Short text'],
  ['textarea', 'Long text'],
  ['number', 'Number'],
  ['date', 'Date'],
  ['select', 'One choice'],
  ['multiselect', 'Several choices'],
  ['checkbox', 'Yes / no'],
  ['phone', 'Phone number'],
];
export const FIELD_TYPE_LABEL = Object.fromEntries(FIELD_TYPES);

export default function SpecField({ field, value, onChange, error, id }) {
  const common = { id, label: field.label || 'Untitled field', required: field.required, error, placeholder: field.placeholder };
  const options = (field.options || []).filter(Boolean);
  switch (field.type) {
    case 'textarea':
      return <Textarea {...common} className="sm:col-span-2" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    case 'number':
      return <Input {...common} type="number" min="0" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
    case 'date':
      return <Input {...common} type="date" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    case 'phone':
      return <Input {...common} type="tel" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    case 'select':
      return <Select {...common} options={options} placeholder="Choose…" value={value || ''} onChange={(e) => onChange(e.target.value)} />;
    case 'multiselect':
      return <MultiPick {...common} className="sm:col-span-2" options={options} value={value || []} onChange={onChange} />;
    case 'checkbox':
      return <Check id={id} label={field.label || 'Untitled field'} checked={value} onChange={onChange} />;
    default:
      return <Input {...common} value={value || ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

// Fields in the order they appear, grouped under their group names
export function groupFields(fields = []) {
  const groups = new Map();
  for (const f of fields) {
    const name = f.group || '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(f);
  }
  return [...groups.entries()];
}
