import type { ComplianceAlert } from '../api/reports'
import { alertText } from '../lib/kpi'

export function AlertList({ alerts }: { alerts: ComplianceAlert[] }) {
  if (alerts.length === 0) return null
  return (
    <section className="notice" aria-labelledby="alerts-title">
      <h3 id="alerts-title">Alertes de conformité</h3>
      <ul>
        {alerts.map((alert) => (
          <li key={`${alert.rule}-${alert.period}`}>{alertText(alert)}</li>
        ))}
      </ul>
    </section>
  )
}
