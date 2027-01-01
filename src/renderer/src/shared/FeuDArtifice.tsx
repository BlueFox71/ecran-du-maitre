// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// import { useEffect, useRef } from 'react'

// /*
 // * Le feu d'artifice et les confettis de « Bonne année ! ».
 // *
 // * Une toile par-dessus l'image : des fusées qui montent du bas et éclatent en
 // * gerbes, des confettis qui tombent en tournoyant. Tout se mesure à la hauteur
 // * de la toile : l'aperçu du MJ montre le même spectacle, en petit.
 // */

// const COULEURS = ['#ffd36e', '#ff6b6b', '#6ecbff', '#a98bff', '#7dffa8', '#ffffff', '#ff9ad5']
// const CONFETTIS = ['#ffd36e', '#ff6b6b', '#6ecbff', '#a98bff', '#7dffa8', '#ff9ad5', '#ffffff']

// interface Fusee {
  // x: number
  // y: number
  // vy: number
  // haut: number
  // couleur: string
// }
// interface Etincelle {
  // x: number
  // y: number
  // vx: number
  // vy: number
  // vie: number
  // duree: number
  // couleur: string
  // taille: number
// }
// interface Confetti {
  // x: number
  // y: number
  // vy: number
  // phase: number
  // vitesseBalance: number
  // angle: number
  // vitesseAngle: number
  // l: number
  // h: number
  // couleur: string
// }

// const hasard = (a: number, b: number): number => a + Math.random() * (b - a)
// const parmi = <T,>(t: T[]): T => t[Math.floor(Math.random() * t.length)]

// /** Les confettis cessent de tomber du ciel au bout de ce temps ; les fusées continuent. */
// const CONFETTIS_MS = 40_000

// export function FeuDArtifice(): JSX.Element {
  // const toile = useRef<HTMLCanvasElement>(null)
  // const toileConfettis = useRef<HTMLCanvasElement>(null)

  // useEffect(() => {
    // const c = toile.current
    // const cc = toileConfettis.current
    // const ctx = c?.getContext('2d')
    // const cx = cc?.getContext('2d')
    // if (!c || !ctx || !cc || !cx) return

    // let w = 0
    // let h = 0
    // const mesurer = (): void => {
      // const r = c.getBoundingClientRect()
      // const dpr = window.devicePixelRatio || 1
      // w = r.width
      // h = r.height
      // for (const [t, x] of [
        // [c, ctx],
        // [cc, cx]
      // ] as const) {
        // t.width = Math.max(1, Math.round(w * dpr))
        // t.height = Math.max(1, Math.round(h * dpr))
        // x.setTransform(dpr, 0, 0, dpr, 0, 0)
      // }
    // }
    // mesurer()
    // const ro = new ResizeObserver(mesurer)
    // ro.observe(c)

    // /* L'unité : un 700e de la hauteur — la même scène, quelle que soit la taille. */
    // const u = (): number => h / 700

    // const fusees: Fusee[] = []
    // const etincelles: Etincelle[] = []
    // const confettis: Confetti[] = []

    // const lancer = (x = hasard(0.12, 0.88) * w): void => {
      // fusees.push({
        // x,
        // y: h,
        // vy: -hasard(11, 14) * u(),
        // haut: hasard(0.14, 0.42) * h,
        // couleur: parmi(COULEURS)
      // })
    // }
    // const eclater = (f: Fusee): void => {
      // const n = Math.round(hasard(70, 110))
      // const deux = Math.random() < 0.35 ? parmi(COULEURS) : f.couleur
      // const force = hasard(4, 6.5) * u()
      // for (let i = 0; i < n; i++) {
        // const a = (i / n) * Math.PI * 2 + hasard(-0.05, 0.05)
        // const v = force * hasard(0.55, 1)
        // etincelles.push({
          // x: f.x,
          // y: f.y,
          // vx: Math.cos(a) * v,
          // vy: Math.sin(a) * v,
          // vie: 0,
          // duree: hasard(55, 90),
          // couleur: i % 3 === 0 ? deux : f.couleur,
          // taille: hasard(1.6, 2.6) * u()
        // })
      // }
    // }
    // const confetti = (y = hasard(-0.2, 0) * h): Confetti => ({
      // x: hasard(0, w),
      // y,
      // vy: hasard(1.2, 2.6) * u(),
      // phase: hasard(0, Math.PI * 2),
      // vitesseBalance: hasard(0.02, 0.05),
      // angle: hasard(0, Math.PI * 2),
      // vitesseAngle: hasard(-0.15, 0.15),
      // l: hasard(6, 11) * u(),
      // h: hasard(3, 6) * u(),
      // couleur: parmi(CONFETTIS)
    // })

    // /* L'ouverture : trois fusées d'un coup, et une pluie de confettis. */
    // lancer(w * 0.25)
    // lancer(w * 0.5)
    // lancer(w * 0.75)
    // for (let i = 0; i < 160; i++) confettis.push(confetti(hasard(-1, 0) * h))

    // const debut = performance.now()
    // let prochaine = debut + 500
    // let cadre = 0
    // let avant = debut

    // const pas = (t: number): void => {
      // /* Le temps écoulé en « images à 60 Hz » : la même vitesse sur tout écran. */
      // const k = Math.min(3, (t - avant) / (1000 / 60))
      // avant = t
      // const g = 0.09 * u()

      // if (t >= prochaine) {
        // lancer()
        // if (Math.random() < 0.3) lancer()
        // prochaine = t + hasard(450, 1100)
      // }

      // /* Les traînées : on efface en partie, sans jamais peindre de fond. */
      // ctx.globalCompositeOperation = 'destination-out'
      // ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, 0.22 * k)})`
      // ctx.fillRect(0, 0, w, h)
      // ctx.globalCompositeOperation = 'lighter'

      // for (let i = fusees.length - 1; i >= 0; i--) {
        // const f = fusees[i]
        // f.y += f.vy * k
        // f.vy += g * 0.35 * k
        // ctx.fillStyle = f.couleur
        // ctx.beginPath()
        // ctx.arc(f.x, f.y, 2.2 * u(), 0, Math.PI * 2)
        // ctx.fill()
        // if (f.y <= f.haut || f.vy >= 0) {
          // eclater(f)
          // fusees.splice(i, 1)
        // }
      // }

      // for (let i = etincelles.length - 1; i >= 0; i--) {
        // const e = etincelles[i]
        // e.vie += k
        // if (e.vie >= e.duree) {
          // etincelles.splice(i, 1)
          // continue
        // }
        // e.vx *= Math.pow(0.975, k)
        // e.vy = e.vy * Math.pow(0.975, k) + g * k
        // e.x += e.vx * k
        // e.y += e.vy * k
        // const reste = 1 - e.vie / e.duree
        // /* Un scintillement en fin de vie. */
        // ctx.globalAlpha = reste < 0.3 && Math.random() < 0.4 ? 0.2 : reste
        // ctx.fillStyle = e.couleur
        // ctx.beginPath()
        // ctx.arc(e.x, e.y, e.taille, 0, Math.PI * 2)
        // ctx.fill()
      // }
      // ctx.globalAlpha = 1

      // /* Les confettis par-dessus, sur leur toile : nets, sans traînée. */
      // cx.clearRect(0, 0, w, h)
      // const pleuvoir = t - debut < CONFETTIS_MS
      // for (let i = confettis.length - 1; i >= 0; i--) {
        // const q = confettis[i]
        // q.phase += q.vitesseBalance * k
        // q.angle += q.vitesseAngle * k
        // q.y += q.vy * k
        // q.x += Math.sin(q.phase) * 0.9 * u() * k
        // if (q.y > h + 20 * u()) {
          // if (pleuvoir) confettis[i] = confetti()
          // else confettis.splice(i, 1)
          // continue
        // }
        // cx.save()
        // cx.translate(q.x, q.y)
        // cx.rotate(q.angle)
        // /* Le confetti tourne sur lui-même : il s'amincit et revient. */
        // cx.scale(1, Math.cos(q.phase * 2))
        // cx.fillStyle = q.couleur
        // cx.fillRect(-q.l / 2, -q.h / 2, q.l, q.h)
        // cx.restore()
      // }

      // cadre = requestAnimationFrame(pas)
    // }
    // cadre = requestAnimationFrame(pas)

    // return () => {
      // cancelAnimationFrame(cadre)
      // ro.disconnect()
    // }
  // }, [])

  // return (
    // <>
      // <canvas ref={toile} className="na-feu" aria-hidden="true" />
      // <canvas ref={toileConfettis} className="na-feu" aria-hidden="true" />
    // </>
  // )
// }
