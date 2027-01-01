import type { CorrectionStatus } from '../api/corrections'

const LABELS: Record<CorrectionStatus, string> = {
  pending: 'En attente',
  approved: 'Acceptée',
  rejected: 'Refusée',
}

export function StatusBadge({ status }: { status: CorrectionStatus }) {
  return (
    <span className="badge" data-tone={status}>
      {LABELS[status]}
    </span>
  )
}
