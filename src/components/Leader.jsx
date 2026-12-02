// Signature detail: a receipt-style dotted leader between a label and its value.
export default function Leader({ label, value, className = '', valueClassName = '' }) {
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      <span className="min-w-0 truncate">{label}</span>
      <span aria-hidden className="min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-current opacity-30" />
      <span className={`shrink-0 tabular-nums ${valueClassName}`}>{value}</span>
    </div>
  );
}
