import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getTeamReport, type Period } from '../api/reports'
import type { UserSummary } from '../api/types'
import { formatGap, formatMinutes } from '../lib/duration'
import { punctualityRate } from '../lib/kpi'
import { addDays, formatDayMonth, parisDay, weekStart } from '../lib/paris'
import { fullName } from '../lib/person'
import { useResource } from '../lib/useResource'
import { DailyBars } from './DailyBars'
import { ResourceView } from './ResourceView'
import { SelectField } from './SelectField'
import { Stat } from './Stat'

// Des semaines entières uniquement : une semaine entamée fausserait les moyennes (R-13).
const PERIODS = {
  current: 'Cette semaine',
  last: 'Semaine dernière',
  month: '4 dernières semaines',
  quarter: '12 dernières semaines',
}
type PeriodKey = keyof typeof PERIODS

function toPeriod(key: PeriodKey, monday: string): Period {
  if (key === 'current') return { from: monday, to: addDays(monday, 6) }
  const weeks = { last: 1, month: 4, quarter: 12 }[key]
  return { from: addDays(monday, -7 * weeks), to: addDays(monday, -1) }
}

interface Props {
  teamId: string
  /** Change après une modification de l'équipe, pour relire les chiffres sans perdre la période choisie. */
  refreshKey?: number
  /** Absent : le tableau n'affiche pas l'action « Retirer ». */
  onRemove?: (member: UserSummary) => void
}

/** Indicateurs d'une équipe (R-09, R-10, R-13) et détail par membre. */
export function TeamReport({ teamId, refreshKey = 0, onRemove }: Props) {
  const [monday] = useState(() => weekStart(parisDay(Date.now())))
  const [key, setKey] = useState<PeriodKey>('current')
  const period = toPeriod(key, monday)
  const resource = useResource(`team-report:${teamId}:${key}:${refreshKey}`, () => getTeamReport(teamId, period))

  return (
    <section className="card" aria-labelledby="team-report-title">
      <div className="card__head">
        <div>
          <h2 id="team-report-title">Indicateurs</h2>
          <p className="lead">
            Du {formatDayMonth(period.from)} au {formatDayMonth(period.to)}
          </p>
        </div>
        <SelectField label="Période" value={key} onChange={(e) => setKey(e.target.value as PeriodKey)}>
          {Object.entries(PERIODS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>

      <ResourceView resource={resource} label="les indicateurs">
        {(report) => (
          <>
            <dl className="stats">
              <Stat label="Heures de l’équipe" value={formatMinutes(report.totalMinutes)} />
              <Stat
                label="Moyenne par jour"
                value={report.averageDailyMinutes === null ? '—' : formatMinutes(report.averageDailyMinutes)}
                hint="par membre"
              />
              <Stat label="Moyenne par semaine" value={formatMinutes(report.averageWeeklyMinutes)} hint="par membre" />
              <Stat
                label="Ponctualité"
                value={punctualityRate(report.punctuality)}
                hint={`${report.punctuality.onTime} sur ${report.punctuality.worked} jours à l’heure`}
              />
              <Stat label="Alertes de conformité" value={report.alertCount} />
              <Stat label="Sessions à vérifier" value={report.suspiciousCount} hint="exclues des totaux" />
            </dl>
            <DailyBars title="Heures de l’équipe par jour" daily={report.daily} />
            {report.members.length === 0 ? (
              <p>Cette équipe n’a pas encore de membre.</p>
            ) : (
              <table className="table">
                <caption className="visually-hidden">Indicateurs par membre</caption>
                <thead>
                  <tr>
                    <th scope="col">Membre</th>
                    <th scope="col">Heures</th>
                    <th scope="col">Écart au contrat</th>
                    <th scope="col">Ponctualité</th>
                    <th scope="col">Alertes</th>
                    <th scope="col">À vérifier</th>
                    {onRemove && <th scope="col">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {report.members.map((member) => (
                    <tr key={member.user.id}>
                      <th scope="row">
                        <Link to={`/members/${member.user.id}`}>{fullName(member.user)}</Link>
                      </th>
                      <td data-label="Heures">{formatMinutes(member.totalMinutes)}</td>
                      <td data-label="Écart au contrat">
                        {member.contractGapMinutes === null ? '—' : formatGap(member.contractGapMinutes)}
                      </td>
                      <td data-label="Ponctualité">{punctualityRate(member.punctuality)}</td>
                      <td data-label="Alertes">{member.alerts.length}</td>
                      <td data-label="À vérifier">{member.suspiciousCount}</td>
                      {onRemove && (
                        <td data-label="Actions">
                          <button
                            type="button"
                            className="btn-link"
                            aria-label={`Retirer ${fullName(member.user)} de l’équipe`}
                            onClick={() => onRemove(member.user)}
                          >
                            Retirer
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </ResourceView>
    </section>
  )
}
