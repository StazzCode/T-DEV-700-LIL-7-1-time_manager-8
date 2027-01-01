import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { clockIn, clockOut, getCurrent, type CurrentState } from '../api/time-entries'
import { formatElapsed, formatMinutes, formatTime } from '../lib/duration'

// Le bouton arrivée/départ et les totaux du jour et de la semaine.
// L'état vient du serveur à chaque action : on ne devine pas l'heure côté client, c'est lui qui fait foi.
export function TimeClock({ onPunch }: { onPunch?: () => void }) {
  const [state, setState] = useState<CurrentState | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(() => Date.now())

  // Relit l'état serveur. Les réponses arrivent après un await : pas de setState synchrone dans l'effet.
  const refresh = useCallback(
    () =>
      getCurrent()
        .then((next) => {
          setState(next)
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    [],
  )

  useEffect(() => {
    let ignore = false
    getCurrent()
      .then((next) => !ignore && setState(next))
      .catch(() => !ignore && setLoadFailed(true))
    return () => {
      ignore = true
    }
  }, [])

  const open = state?.openEntry ?? null
  const isOpen = open !== null

  // Chronomètre de la session en cours : une mise à jour par seconde, seulement si elle tourne.
  useEffect(() => {
    if (!isOpen) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [isOpen])

  async function act(action: () => Promise<unknown>, success: string) {
    setPending(true)
    setMessage('')
    try {
      await action()
      setMessage(success)
      onPunch?.()
    } catch (error) {
      // 409 : par exemple « Vous avez déjà une session en cours. » (message renvoyé par le backend).
      setMessage(error instanceof ApiError ? error.message : 'Action impossible, réessayez.')
    } finally {
      // Le bouton reste bloqué jusqu'au nouvel état : sinon un second clic pointerait deux fois.
      await refresh()
      setPending(false)
    }
  }

  if (!state) {
    return loadFailed ? (
      <div role="alert" className="alert">
        <p>Impossible de charger votre pointage.</p>
        <button type="button" className="btn btn--secondary" onClick={refresh}>
          Réessayer
        </button>
      </div>
    ) : (
      <output>Chargement du pointage…</output>
    )
  }

  return (
    <section className="time-clock" aria-labelledby="time-clock-title">
      <h2 id="time-clock-title">Pointage</h2>

      {open ? (
        <>
          <p className="time-clock__status">
            En cours depuis {formatTime(open.clockIn)} ·{' '}
            <strong>{formatElapsed(now - Date.parse(open.clockIn))}</strong>
          </p>
          {open.suspicious && (
            <p className="notice">
              Cette session dure depuis plus de 12 h. Si vous avez oublié de pointer la sortie, pointez-la maintenant,
              puis demandez une correction dans l’historique.
            </p>
          )}
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() => act(clockOut, 'Sortie pointée.')}
          >
            Pointer la sortie
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => act(clockIn, 'Arrivée pointée.')}
        >
          Pointer l’arrivée
        </button>
      )}

      <dl className="time-clock__totals">
        <div>
          <dt>Aujourd’hui</dt>
          <dd>{formatMinutes(state.todayMinutes)}</dd>
        </div>
        <div>
          <dt>Cette semaine</dt>
          <dd>{formatMinutes(state.weekMinutes)}</dd>
        </div>
      </dl>

      <output className="time-clock__message">{message}</output>
      {loadFailed && (
        <p role="alert" className="alert">
          Votre pointage affiché n’est peut-être plus à jour. Rechargez la page.
        </p>
      )}
    </section>
  )
}
