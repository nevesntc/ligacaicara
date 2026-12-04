/** Campos de formulário compactos usados no painel. */
export function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-sky/70">{label}</span>
      {children}
    </label>
  );
}

export function Select({
  name,
  defaultValue,
  options,
  placeholder,
  className = "",
}: {
  name: string;
  defaultValue?: string | null;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <select name={name} defaultValue={defaultValue ?? ""} className={`input ${className}`}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
