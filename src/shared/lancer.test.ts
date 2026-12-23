import { describe, expect, it } from 'vitest'
import { composer, DROIT, ecartDe, inverser, lancerDuGeste, passage, rouler, tracer, type Quat } from './lancer'
import { facesDuDe } from './polyedres'

/** Un doigt qui part de (0, 0) à vitesse constante, relevé toutes les 16 ms. */
const trait = (vx: number, vy: number, ms: number, t0 = 0) =>
  Array.from({ length: Math.floor(ms / 16) + 1 }, (_, i) => ({ x: vx * i * 16, y: vy * i * 16, t: t0 + i * 16 }))

describe('lancer le dé au doigt', () => {
  it('un geste franc lance, dans sa direction', () => {
    const j = lancerDuGeste(trait(0, -1.5, 160))!
    expect(j.dy).toBeCloseTo(-1)
    expect(j.vitesse).toBeCloseTo(1.5)
    expect(lancerDuGeste(trait(-1, 0, 160))!.dx).toBeCloseTo(-1)
  })
  it('un dé promené lentement se repose', () => {
    expect(lancerDuGeste(trait(0.1, 0.1, 900))).toBeNull()
  })
  it('un élan arrêté avant de lâcher ne compte plus', () => {
    const t = trait(2, 0, 160)
    const fin = t[t.length - 1]
    expect(lancerDuGeste([...t, { ...fin, t: fin.t + 150 }])).toBeNull()
  })
  it('un simple toucher, même tremblant, ne lance rien', () => {
    expect(lancerDuGeste([{ x: 5, y: 5, t: 0 }])).toBeNull()
    expect(lancerDuGeste([{ x: 0, y: 0, t: 0 }, { x: 9, y: 4, t: 8 }])).toBeNull()
    expect(lancerDuGeste([])).toBeNull()
  })
})

describe('le roulé, du doigt au résultat', () => {
  const bords = { gauche: 40, haut: 40, droite: 320, bas: 700 }
  const but = { x: 180, y: 320, taille: 165 }
  const q0 = rouler(DROIT, 30, -50, 50)
  const de = (vx: number, vy: number) => ({ x: 200, y: 450, vx, vy, taille: 103, haut: 0, q: q0 })
  const gestes = [[0.5, -0.2], [1.5, -2], [-2.5, 0.4], [0.1, 3.2], [-0.4, -0.4]]

  it('le même dé posé sur une autre face : aucune face ne bouge à l’écran', () => {
    const tourne = (q: Quat, v: number[]): number[] =>
      composer(composer(q, [v[0], v[1], v[2], 0]), inverser(q)).slice(0, 3)
    for (const n of [4, 6, 8, 10, 12, 20])
      for (let v = 1; v <= n; v++) {
        const [a, b] = [facesDuDe(n, n), facesDuDe(n, v)]
        const q = passage(a[0], b[0])
        a.forEach((f, i) => {
          expect(b[i].nombre).toBe(f.nombre)
          for (const axe of ['x', 'z'] as const)
            tourne(q, b[i][axe]).forEach((c, k) => expect(c).toBeCloseTo(f[axe][k], 5))
        })
      }
  })
  it('part de la main, sans saut de place, d’orientation ni de vitesse', () => {
    for (const [vx, vy] of gestes) {
      const t = tracer(de(vx, vy), bords, but, 1800)
      const [a, b] = [t(0), t(12)]
      expect(a).toMatchObject({ x: 200, y: 450, taille: 103 })
      expect(ecartDe(composer(inverser(a.q), q0))).toBeLessThan(1e-3)
      const v = Math.hypot(vx, vy)
      expect(Math.hypot(b.x - a.x, b.y - a.y) / 12 / v).toBeGreaterThan(0.75)
      expect(Math.hypot(b.x - a.x, b.y - a.y) / 12 / v).toBeLessThan(1.25)
    }
  })
  it('finit au but, droit : la face tirée regarde le joueur', () => {
    for (const [vx, vy] of gestes) {
      const f = tracer(de(vx, vy), bords, but, 1800)(1800)
      expect(f.x).toBeCloseTo(but.x)
      expect(f.y).toBeCloseTo(but.y)
      expect(f.taille).toBeCloseTo(but.taille)
      expect(f.haut).toBeCloseTo(0)
      expect(ecartDe(f.q)).toBeLessThan(1e-3)
    }
  })
  it('aucune image ne saute en route', () => {
    for (const [vx, vy] of gestes) {
      const t = tracer(de(vx, vy), bords, but, 1800)
      const v = Math.hypot(vx, vy)
      for (let ms = 8; ms <= 1800; ms += 8) {
        const [a, b] = [t(ms - 8), t(ms)]
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan((v * 1.25 + 0.6) * 8)
        expect(ecartDe(composer(inverser(a.q), b.q))).toBeLessThan(((v * 1.25 + 0.6) / 50 + 0.006) * 8)
      }
    }
  })
  it('un geste plus fort fait plus de chemin', () => {
    const chemin = (v: number): number => {
      const t = tracer(de(v, -v), bords, but, 1800)
      let s = 0
      for (let ms = 8; ms <= 1800; ms += 8) s += Math.hypot(t(ms).x - t(ms - 8).x, t(ms).y - t(ms - 8).y)
      return s
    }
    expect(chemin(2)).toBeGreaterThan(chemin(0.5) * 2)
  })
})
