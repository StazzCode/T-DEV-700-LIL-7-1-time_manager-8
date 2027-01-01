// Dans un SVG, aucune balise HTML ne remplace ces rôles.
/* oxlint-disable jsx-a11y/prefer-tag-over-role */
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { DailyTotal } from '../api/reports'
import { formatMinutes } from '../lib/duration'
import { formatFullDay, formatShortDay } from '../lib/paris'
import { useWidth } from '../lib/useWidth'

const HEIGHT = 220
const PLOT = { left: 40, right: 8, top: 24, bottom: 28 }

/** Graduation ronde : au plus cinq lignes, au pas de 1, 2, 5 ou 10 h (puis 20, 50…). */
function axis(maxMinutes: number): { top: number; ticks: number[] } {
  const hours = Math.max(1, maxMinutes / 60)
  let step = 1
  for (const candidate of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]) {
    step = candidate
    if (hours / candidate <= 5) break
  }
  const count = Math.ceil(hours / step)
  return { top: count * step * 60, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) }
}

interface Props {
  title: string
  daily: DailyTotal[]
  /** Ligne repère, par exemple le maximum légal d'une journée. */
  limit?: { minutes: number; label: string }
}

/**
 * Heures par jour. Chaque barre se lit au survol, au clavier et dans le tableau sous le graphique.
 * Au clavier, le graphique est un seul arrêt de tabulation : les flèches passent d'un jour à l'autre.
 */
export function DailyBars({ title, daily, limit }: Props) {
  const titleId = useId()
  // Une unité du dessin = un pixel : les textes gardent leur taille sur téléphone.
  const [plotRef, width] = useWidth<HTMLDivElement>(640)
  const [active, setActive] = useState<number | null>(null)
  const [cursor, setCursor] = useState(0)
  const days = useRef<(SVGRectElement | null)[]>([])

  const { top, ticks } = axis(Math.max(limit?.minutes ?? 0, ...daily.map((d) => d.minutes)))
  const plotWidth = width - PLOT.left - PLOT.right
  const plotHeight = HEIGHT - PLOT.top - PLOT.bottom
  const baseline = PLOT.top + plotHeight
  const y = (minutes: number) => baseline - (minutes / top) * plotHeight
  const band = plotWidth / Math.max(1, daily.length)
  const barWidth = Math.min(24, Math.max(2, band - 2))
  const labelEvery = Math.ceil(44 / band)
  const current = active === null ? undefined : daily[active]

  const last = daily.length - 1
  const tabStop = Math.min(cursor, last)

  function onKeyDown(event: KeyboardEvent) {
    const target = {
      ArrowLeft: Math.max(0, tabStop - 1),
      ArrowRight: Math.min(last, tabStop + 1),
      Home: 0,
      End: last,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    days.current[target]?.focus()
  }

  return (
    <figure className="chart" aria-labelledby={titleId}>
      <figcaption id={titleId}>{title}</figcaption>
      <div className="chart__plot" ref={plotRef}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="group" aria-labelledby={titleId}>
          {ticks.map((hours) => (
            <g key={hours} aria-hidden="true">
              <line
                className={hours === 0 ? 'chart__axis' : 'chart__grid'}
                x1={PLOT.left}
                x2={width - PLOT.right}
                y1={y(hours * 60)}
                y2={y(hours * 60)}
              />
              <text className="chart__text" x={PLOT.left - 8} y={y(hours * 60) + 4} textAnchor="end">
                {hours} h
              </text>
            </g>
          ))}
          {daily.map(({ date, minutes }, index) => {
            const center = PLOT.left + band * (index + 0.5)
            const height = baseline - y(minutes)
            const radius = Math.min(4, height, barWidth / 2)
            const left = center - barWidth / 2
            return (
              <g key={date}>
                {minutes > 0 && (
                  <path
                    className="chart__bar"
                    data-active={active === index}
                    d={`M${left},${baseline} v${-(height - radius)} q0,${-radius} ${radius},${-radius} h${barWidth - 2 * radius} q${radius},0 ${radius},${radius} v${height - radius} z`}
                  />
                )}
                {index % labelEvery === 0 && (
                  <text className="chart__text" x={center} y={HEIGHT - 8} textAnchor="middle" aria-hidden="true">
                    {formatShortDay(date)}
                  </text>
                )}
                {/* Zone sensible : toute la colonne, plus large que la barre. */}
                <rect
                  className="chart__hit"
                  x={center - band / 2}
                  y={PLOT.top}
                  width={band}
                  height={plotHeight}
                  role="img"
                  aria-label={`${formatFullDay(date)} : ${formatMinutes(minutes)}`}
                  ref={(element) => {
                    days.current[index] = element
                  }}
                  tabIndex={index === tabStop ? 0 : -1}
                  onKeyDown={onKeyDown}
                  onPointerEnter={() => setActive(index)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => {
                    setActive(index)
                    setCursor(index)
                  }}
                  onBlur={() => setActive(null)}
                />
              </g>
            )
          })}
          {limit && (
            <g aria-hidden="true">
              <line
                className="chart__limit"
                x1={PLOT.left}
                x2={width - PLOT.right}
                y1={y(limit.minutes)}
                y2={y(limit.minutes)}
              />
              <text className="chart__text" x={width - PLOT.right} y={y(limit.minutes) - 6} textAnchor="end">
                {limit.label}
              </text>
            </g>
          )}
        </svg>
        {current && active !== null && (
          <div
            className="chart__tooltip"
            aria-hidden="true"
            style={{
              left: `${Math.min(88, Math.max(12, ((PLOT.left + band * (active + 0.5)) / width) * 100))}%`,
              top: `${(y(current.minutes) / HEIGHT) * 100}%`,
            }}
          >
            <strong>{formatMinutes(current.minutes)}</strong>
            <span>{formatFullDay(current.date)}</span>
          </div>
        )}
      </div>
      <details>
        <summary>Voir les chiffres en tableau</summary>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Durée</th>
            </tr>
          </thead>
          <tbody>
            {daily.map(({ date, minutes }) => (
              <tr key={date}>
                <th scope="row">{formatFullDay(date)}</th>
                <td data-label="Durée">{formatMinutes(minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
