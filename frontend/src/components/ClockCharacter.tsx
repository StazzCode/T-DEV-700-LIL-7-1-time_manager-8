import { useEffect, useRef, useState } from 'react'
import { gazeOffset } from '../lib/gaze'
import { gaitAmount, MAX_SPEED, stepWalker, type WalkerState } from '../lib/walker'

// Le personnage est dessiné en SVG (viewBox 260 × 340, sol à y ≈ 321) : chaque membre est un groupe
// indépendant que la boucle d'animation oriente à chaque image, sans repasser par React.
const VB_W = 260
const VB_H = 340
const EYE_Y = 118
const FACE = { cx: 130, cy: 195 }
const SHOULDER = { l: { x: 52, y: 185 }, r: { x: 208, y: 185 } }
const HIP = { l: { x: 105, y: 262 }, r: { x: 155, y: 262 } }
const FEET = { x: 130, y: 321 }

const MESSAGES = [
  { big: '10 h', small: 'de travail maximum par jour' },
  { big: '48 h', small: 'maximum par semaine' },
  { big: '11 h', small: 'de repos entre deux journées' },
]
const THROW_EVERY_MS = 7000

interface CloudData {
  id: number
  big: string
  small: string
  width: number
  from: { x: number; y: number }
  to: { x: number; y: number }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Points d'un cadran elliptique (le « ventre » du personnage n'est pas rond).
const TICKS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6
  const at = (rx: number, ry: number) => ({ x: FACE.cx + rx * Math.sin(a), y: FACE.cy - ry * Math.cos(a) })
  return { outer: at(50, 40), inner: at(i % 3 === 0 ? 40 : 44, i % 3 === 0 ? 31 : 35) }
})

interface ClockCharacterProps {
  /** Yeux fermés (pendant la saisie du mot de passe). */
  eyesClosed?: boolean
  /** Change à chaque échec de connexion : le personnage secoue la tête et fronce les sourcils. */
  errorKey?: number
  /** Sourcils froncés (quelques secondes après un échec). */
  angry?: boolean
}

export function ClockCharacter({ eyesClosed = false, errorKey = 0, angry = false }: ClockCharacterProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const charRef = useRef<HTMLDivElement>(null)
  const shakeRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const bodyRef = useRef<SVGGElement>(null)
  const legL = useRef<SVGGElement>(null)
  const legR = useRef<SVGGElement>(null)
  const armL = useRef<SVGGElement>(null)
  const armR = useRef<SVGGElement>(null)
  const throwL = useRef<SVGGElement>(null)
  const throwR = useRef<SVGGElement>(null)
  const eyeL = useRef<SVGGElement>(null)
  const eyeR = useRef<SVGGElement>(null)
  const pupilL = useRef<SVGGElement>(null)
  const pupilR = useRef<SVGGElement>(null)
  const hourHand = useRef<SVGLineElement>(null)
  const minuteHand = useRef<SVGLineElement>(null)
  const secondHand = useRef<SVGLineElement>(null)
  const walkerRef = useRef<WalkerState>({ x: 0, v: 0, phase: 0 })

  const [clouds, setClouds] = useState<CloudData[]>([])

  // Boucle d'animation : marche, regard, clignement, aiguilles.
  useEffect(() => {
    const stage = stageRef.current
    const char = charRef.current
    const svg = svgRef.current
    if (!stage || !char || !svg) return

    const place = (el: SVGElement | null, value: string) => el?.setAttribute('transform', value)
    walkerRef.current = { x: stage.clientWidth / 2, v: 0, phase: 0 }
    char.style.transform = `translate3d(${walkerRef.current.x - char.offsetWidth / 2}px,0,0)`

    // Mouvement réduit : le personnage reste immobile au centre, sans suivre le curseur.
    if (prefersReducedMotion()) return

    let pointer: { x: number; y: number } | null = null
    const gaze = { x: 0, y: 0 }
    let lastSecond = -1
    let last = performance.now()
    let frame = 0

    const onMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
    }
    window.addEventListener('pointermove', onMove)

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now

      // 1. Marche vers le curseur (borné à la scène).
      const stageRect = stage.getBoundingClientRect()
      const half = char.offsetWidth / 2
      const target = pointer
        ? clamp(pointer.x - stageRect.left, half, Math.max(half, stageRect.width - half))
        : stageRect.width / 2
      const walker = stepWalker(walkerRef.current, target, dt)
      walker.x = clamp(walker.x, half, Math.max(half, stageRect.width - half))
      walkerRef.current = walker
      char.style.transform = `translate3d(${walker.x - half}px,0,0)`

      // 2. Pose : jambes en opposition, bras opposés aux jambes, rebond et inclinaison dans le sens de la marche.
      const amp = gaitAmount(walker.v)
      const swing = Math.sin(walker.phase)
      const lean = clamp(walker.v / MAX_SPEED, -1, 1) * 7
      const bob = Math.abs(swing) * 5 * amp
      const breath = 1 + 0.012 * Math.sin(now / 600)
      place(
        bodyRef.current,
        `translate(0 ${-bob}) rotate(${lean} ${FEET.x} ${FEET.y}) translate(${FEET.x} ${FEET.y}) scale(1 ${breath}) translate(${-FEET.x} ${-FEET.y})`,
      )
      place(
        legL.current,
        `translate(0 ${-Math.max(0, swing) * 10 * amp}) rotate(${swing * 26 * amp} ${HIP.l.x} ${HIP.l.y})`,
      )
      place(
        legR.current,
        `translate(0 ${-Math.max(0, -swing) * 10 * amp}) rotate(${-swing * 26 * amp} ${HIP.r.x} ${HIP.r.y})`,
      )
      place(armL.current, `rotate(${-swing * 24 * amp} ${SHOULDER.l.x} ${SHOULDER.l.y})`)
      place(armR.current, `rotate(${swing * 24 * amp} ${SHOULDER.r.x} ${SHOULDER.r.y})`)

      // 3. Regard : les pupilles suivent le curseur, avec un léger retard pour rester naturelles.
      const box = svg.getBoundingClientRect()
      const eyeX = box.left + (FACE.cx / VB_W) * box.width
      const eyeY = box.top + (EYE_Y / VB_H) * box.height
      const wanted = pointer ? gazeOffset(eyeX, eyeY, pointer.x, pointer.y, 12, 15) : { x: 0, y: 0 }
      const follow = 1 - Math.exp(-dt * 10)
      gaze.x += (wanted.x - gaze.x) * follow
      gaze.y += (wanted.y - gaze.y) * follow
      place(pupilL.current, `translate(${gaze.x} ${gaze.y})`)
      place(pupilR.current, `translate(${gaze.x} ${gaze.y})`)

      // 4. Clignement toutes les ~4 s.
      const blink = now % 4200 < 130 ? 0.1 : 1
      place(eyeL.current, `translate(100 ${EYE_Y}) scale(1 ${blink}) translate(-100 ${-EYE_Y})`)
      place(eyeR.current, `translate(160 ${EYE_Y}) scale(1 ${blink}) translate(-160 ${-EYE_Y})`)

      // 5. Aiguilles : l'heure réelle, mise à jour une fois par seconde.
      const date = new Date()
      if (date.getSeconds() !== lastSecond) {
        lastSecond = date.getSeconds()
        const minutes = date.getMinutes() + lastSecond / 60
        const hours = (date.getHours() % 12) + minutes / 60
        place(hourHand.current, `rotate(${hours * 30} ${FACE.cx} ${FACE.cy})`)
        place(minuteHand.current, `rotate(${minutes * 6} ${FACE.cx} ${FACE.cy})`)
        place(secondHand.current, `rotate(${lastSecond * 6} ${FACE.cx} ${FACE.cy})`)
      }

      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  // De temps en temps, il lance dans les airs un nuage portant l'une des règles de conformité.
  useEffect(() => {
    if (prefersReducedMotion()) return
    let count = 0
    let release: ReturnType<typeof setTimeout> | undefined

    const throwCloud = () => {
      const stage = stageRef.current
      const char = charRef.current
      if (!stage || !char) return
      const stageW = stage.clientWidth
      const stageH = stage.clientHeight
      const scale = char.offsetWidth / VB_W
      const x = walkerRef.current.x
      const dir = x < stageW / 2 ? 1 : -1 // il lance du côté où il y a de la place
      const arm = dir === 1 ? throwR.current : throwL.current
      const shoulder = dir === 1 ? SHOULDER.r : SHOULDER.l
      const sign = dir === 1 ? 1 : -1

      arm?.animate?.(
        [
          { transform: 'rotate(0deg)', offset: 0 },
          { transform: `rotate(${sign * 35}deg)`, offset: 0.22 },
          { transform: `rotate(${sign * -175}deg)`, offset: 0.55 },
          { transform: `rotate(${sign * -175}deg)`, offset: 0.68 },
          { transform: 'rotate(0deg)', offset: 1 },
        ],
        { duration: 1000, easing: 'ease-in-out' },
      )

      const message = MESSAGES[count % MESSAGES.length]
      if (!message) return
      const id = count++
      release = setTimeout(() => {
        const width = Math.min(190, stageW * 0.62)
        const height = width * 0.58
        const handX = walkerRef.current.x + dir * (shoulder.x - FACE.cx + 8) * scale
        const handY = stageH - (VB_H - 125) * scale
        const to = {
          x: clamp(handX + dir * 95, width / 2, stageW - width / 2),
          y: Math.max(height / 2, handY - 170),
        }
        setClouds((current) => [...current, { id, ...message, width, from: { x: handX, y: handY }, to }])
      }, 520)
    }

    const first = setTimeout(throwCloud, 2500)
    const every = setInterval(throwCloud, THROW_EVERY_MS)
    return () => {
      clearTimeout(first)
      clearInterval(every)
      clearTimeout(release)
    }
  }, [])

  // Échec de connexion : il secoue la tête et fronce les sourcils un instant.
  useEffect(() => {
    if (!errorKey) return
    shakeRef.current?.animate?.(
      [
        { transform: 'translateX(0) rotate(0)' },
        { transform: 'translateX(-9px) rotate(-5deg)', offset: 0.2 },
        { transform: 'translateX(9px) rotate(5deg)', offset: 0.4 },
        { transform: 'translateX(-6px) rotate(-3deg)', offset: 0.6 },
        { transform: 'translateX(6px) rotate(3deg)', offset: 0.8 },
        { transform: 'translateX(0) rotate(0)' },
      ],
      { duration: 480, easing: 'ease-in-out' },
    )
  }, [errorKey])

  return (
    <div className="stage" ref={stageRef} aria-hidden="true">
      <div className="cc" ref={charRef}>
        <div className="cc__shake" ref={shakeRef}>
          <svg
            ref={svgRef}
            className="cc__svg"
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            data-eyes={eyesClosed ? 'closed' : 'open'}
            data-mood={angry ? 'angry' : 'normal'}
            focusable="false"
          >
            <defs>
              <radialGradient id="cc-body" cx="34%" cy="26%" r="85%">
                <stop offset="0" stopColor="#ffbe5c" />
                <stop offset="0.5" stopColor="#ff8a00" />
                <stop offset="1" stopColor="#d96400" />
              </radialGradient>
              <linearGradient id="cc-rim" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ff9a1f" />
                <stop offset="1" stopColor="#c85a00" />
              </linearGradient>
              <radialGradient id="cc-eye" cx="40%" cy="30%" r="80%">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="1" stopColor="#e3e8f0" />
              </radialGradient>
            </defs>

            <ellipse cx={FEET.x} cy="323" rx="80" ry="11" className="cc__ground" />

            <g ref={bodyRef}>
              {/* Jambes et chaussures (noires, semelle orange) */}
              {(['l', 'r'] as const).map((side) => (
                <g key={side} ref={side === 'l' ? legL : legR}>
                  <rect x={HIP[side].x - 11} y="258" width="22" height="42" rx="11" fill="#e86f00" />
                  <ellipse cx={HIP[side].x} cy="312" rx="29" ry="9" fill="#ff8a00" />
                  <ellipse cx={HIP[side].x} cy="303" rx="27" ry="15" fill="#0f172a" />
                  <ellipse cx={HIP[side].x - 8} cy="297" rx="9" ry="4" fill="#ffffff" opacity="0.18" />
                </g>
              ))}

              {/* Bras (l'enveloppe externe sert au geste de lancer, l'interne au balancement de marche) */}
              {(['l', 'r'] as const).map((side) => (
                <g
                  key={side}
                  ref={side === 'l' ? throwL : throwR}
                  style={{ transformOrigin: `${SHOULDER[side].x}px ${SHOULDER[side].y}px` }}
                >
                  <g ref={side === 'l' ? armL : armR}>
                    <line
                      x1={SHOULDER[side].x}
                      y1={SHOULDER[side].y}
                      x2={side === 'l' ? 30 : 230}
                      y2="234"
                      stroke="#e86f00"
                      strokeWidth="15"
                      strokeLinecap="round"
                    />
                    <circle cx={side === 'l' ? 28 : 232} cy="240" r="18" fill="#0f172a" />
                    <circle cx={side === 'l' ? 23 : 227} cy="233" r="5" fill="#ffffff" opacity="0.2" />
                  </g>
                </g>
              ))}

              {/* Corps en œuf */}
              <path
                d="M130 62 C202 62 226 134 222 195 C218 248 182 277 130 277 C78 277 42 248 38 195 C34 134 58 62 130 62Z"
                fill="url(#cc-body)"
              />
              <ellipse
                cx="88"
                cy="106"
                rx="30"
                ry="15"
                fill="#ffffff"
                opacity="0.28"
                transform="rotate(-28 88 106)"
              />

              {/* Cadran : l'heure réelle */}
              <ellipse cx={FACE.cx} cy={FACE.cy} rx="68" ry="58" fill="url(#cc-rim)" />
              <ellipse cx={FACE.cx} cy={FACE.cy} rx="60" ry="50" fill="#0f172a" />
              {TICKS.map((tick, i) => (
                <line
                  key={i}
                  x1={tick.outer.x}
                  y1={tick.outer.y}
                  x2={tick.inner.x}
                  y2={tick.inner.y}
                  stroke="#f8fafc"
                  strokeWidth={i % 3 === 0 ? 3.5 : 2.5}
                  strokeLinecap="round"
                />
              ))}
              <line
                ref={hourHand}
                x1={FACE.cx}
                y1={FACE.cy}
                x2={FACE.cx}
                y2={FACE.cy - 22}
                stroke="#f8fafc"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <line
                ref={minuteHand}
                x1={FACE.cx}
                y1={FACE.cy}
                x2={FACE.cx}
                y2={FACE.cy - 33}
                stroke="#f8fafc"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <line
                ref={secondHand}
                x1={FACE.cx}
                y1={FACE.cy + 8}
                x2={FACE.cx}
                y2={FACE.cy - 38}
                stroke="#ffc83d"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx={FACE.cx} cy={FACE.cy} r="4.5" fill="#ffc83d" />

              {/* Sourcils et yeux */}
              <g className="cc__brow cc__brow--l">
                <path
                  d="M72 88 Q96 70 124 82"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
              </g>
              <g className="cc__brow cc__brow--r">
                <path
                  d="M136 82 Q164 70 188 88"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
              </g>

              <g className="cc__eyes-open">
                {([100, 160] as const).map((cx) => (
                  <g key={cx} ref={cx === 100 ? eyeL : eyeR}>
                    <ellipse cx={cx} cy={EYE_Y} rx="25" ry="29" fill="url(#cc-eye)" />
                    <g ref={cx === 100 ? pupilL : pupilR}>
                      <circle cx={cx} cy={EYE_Y} r="12" fill="#0f172a" />
                      <circle cx={cx - 4} cy={EYE_Y - 5} r="4" fill="#ffffff" />
                    </g>
                  </g>
                ))}
              </g>
              <g className="cc__eyes-closed">
                <path
                  d="M76 124 Q100 100 124 124"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
                <path
                  d="M136 124 Q160 100 184 124"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              </g>
            </g>
          </svg>
        </div>
      </div>

      {clouds.map((cloud) => (
        <ThrownCloud
          key={cloud.id}
          cloud={cloud}
          onDone={() => setClouds((current) => current.filter((c) => c.id !== cloud.id))}
        />
      ))}
    </div>
  )
}

// Nuage de texte lancé en cloche depuis la main, qui flotte un moment puis s'efface.
function ThrownCloud({ cloud, onDone }: { cloud: CloudData; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const height = cloud.width * 0.58

  useEffect(() => {
    const el = ref.current
    if (!el || typeof el.animate !== 'function') return
    const at = (p: { x: number; y: number }, scale: number, rotate: number) =>
      `translate(${p.x - cloud.width / 2}px, ${p.y - height / 2}px) rotate(${rotate}deg) scale(${scale})`
    const peak = { x: cloud.from.x + (cloud.to.x - cloud.from.x) * 0.7, y: cloud.to.y - 18 }
    const animation = el.animate(
      [
        { transform: at(cloud.from, 0.15, -14), opacity: 0, offset: 0 },
        { transform: at(peak, 1.04, 4), opacity: 1, offset: 0.3, easing: 'ease-out' },
        { transform: at(cloud.to, 1, -2), opacity: 1, offset: 0.55 },
        { transform: at({ x: cloud.to.x, y: cloud.to.y - 10 }, 1, 2), opacity: 1, offset: 0.85 },
        { transform: at({ x: cloud.to.x, y: cloud.to.y - 26 }, 0.94, 3), opacity: 0, offset: 1 },
      ],
      { duration: 4600, easing: 'ease-in-out', fill: 'forwards' },
    )
    animation.onfinish = onDone
    return () => animation.cancel()
    // `onDone` change à chaque rendu mais ne doit pas relancer l'animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud])

  return (
    <div className="cloud" ref={ref} style={{ width: cloud.width, height }}>
      <svg className="cloud__shape" viewBox="0 0 200 116" preserveAspectRatio="none" focusable="false">
        <path d="M46 102 C18 102 6 80 14 62 C20 46 36 40 50 44 C54 20 80 6 102 18 C116 2 148 6 156 30 C178 24 196 42 190 64 C200 82 184 102 160 102 Z" />
      </svg>
      <p className="cloud__text">
        <strong>{cloud.big}</strong>
        <span>{cloud.small}</span>
      </p>
    </div>
  )
}
