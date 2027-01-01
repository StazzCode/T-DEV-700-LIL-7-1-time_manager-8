import { useState } from 'react'
import { getMyReport, type Period, type UserReport } from '../api/reports'
import { formatGap, formatMinutes } from '../lib/duration'
import { punctualityRate } from '../lib/kpi'
import { addDays, formatDayMonth, parisDay, weekStart } from '../lib/paris'
import { useResource } from '../lib/useResource'
import { AlertList } from './AlertList'
import { DailyBars } from './DailyBars'
import { ResourceView } from './ResourceView'
import { Stat } from './Stat'

const DAILY_LIMIT = { minutes: 600, label: 'Maximum 10 h' }

/** Semaine terminée : écart au contrat. Semaine en cours : ce qu'il reste à faire (R-10). */
function ContractStat({ report }: { report: UserReport }) {
  const week = report.weekly[0]
  const hint = `Contrat de ${formatMinutes(report.weeklyHours * 60)}`
  if (!week || week.contractGapMinutes === null) return <Stat label="Écart au contrat" value="—" hint={hint} />
  if (!week.complete && week.contractGapMinutes < 0) {
    return <Stat label="Reste à faire" value={formatMinutes(-week.contractGapMinutes)} hint={hint} />
  }
  return <Stat label="Écart au contrat" value={formatGap(week.contractGapMinutes)} hint={hint} />
}

interface Props {
  title?: string
  /** Par défaut, mes propres heures. */
  load?: (period: Period) => Promise<UserReport>
  /** Change après un pointage ou une correction, pour relire les totaux. */
  refreshKey?: number
}

/** Heures d'une personne, semaine par semaine. */
export function WeekReport({ title, load, refreshKey = 0 }: Props) {
  const [thisWeek] = useState(() => weekStart(parisDay(Date.now())))
  const [monday, setMonday] = useState(thisWeek)
  const sunday = addDays(monday, 6)
  const resource = useResource(`report:${monday}:${refreshKey}`, () =>
    (load ?? getMyReport)({ from: monday, to: sunday }),
  )

  return (
    <section className="card" aria-labelledby="week-title">
      <div className="card__head">
        <h2 id="week-title">{title ?? 'Ma semaine'}</h2>
        <div className="week-nav">
          <button
            type="button"
            className="btn btn--secondary btn--icon"
            aria-label="Semaine précédente"
            onClick={() => setMonday(addDays(monday, -7))}
          >
            <span aria-hidden="true">←</span>
          </button>
          <span aria-live="polite">
            {formatDayMonth(monday)} au {formatDayMonth(sunday)}
          </span>
          <button
            type="button"
            className="btn btn--secondary btn--icon"
            aria-label="Semaine suivante"
            disabled={monday >= thisWeek}
            onClick={() => setMonday(addDays(monday, 7))}
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
      <ResourceView resource={resource} label="la semaine">
        {(report) => (
          <>
            <dl className="stats">
              <Stat label="Heures travaillées" value={formatMinutes(report.totalMinutes)} />
              <ContractStat report={report} />
              <Stat
                label="Ponctualité"
                value={punctualityRate(report.punctuality)}
                hint={`${report.punctuality.onTime} sur ${report.punctuality.worked} jours à l’heure`}
              />
            </dl>
            {report.suspiciousCount > 0 && (
              <p className="notice">
                {report.suspiciousCount === 1
                  ? 'Une session de plus de 12 h n’est pas comptée.'
                  : `${report.suspiciousCount} sessions de plus de 12 h ne sont pas comptées.`}{' '}
                {load ? 'Corrigez-la ou confirmez-la ci-dessous.' : 'Demandez une correction depuis l’historique.'}
              </p>
            )}
            <AlertList alerts={report.alerts} />
            <DailyBars title="Heures par jour" daily={report.daily} limit={DAILY_LIMIT} />
          </>
        )}
      </ResourceView>
    </section>
  )
}
