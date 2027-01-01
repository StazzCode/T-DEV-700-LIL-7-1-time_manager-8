import type { ReactNode } from 'react'

/** Un chiffre clé. À placer dans un `<dl className="stats">`. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>
        <span className="stat__value">{value}</span>
        {hint && <span className="stat__hint">{hint}</span>}
      </dd>
    </div>
  )
}
