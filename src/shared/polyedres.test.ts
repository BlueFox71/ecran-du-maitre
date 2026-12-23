import { describe, expect, it } from 'vitest'
import { facesDuDe } from './polyedres'

const scal = (a: number[], b: number[]): number => a.reduce((n, x, i) => n + x * b[i], 0)

describe('la forme des dés', () => {
  it.each([
    [4, 3],
    [6, 4],
    [8, 3],
    [10, 4],
    [12, 5],
    [20, 3]
  ])('le d%i a ses faces, à %i côtés, chacune son chiffre', (n, cotes) => {
    const f = facesDuDe(n, 1)
    expect(f).toHaveLength(n)
    expect(f.every((x) => x.contour.length === cotes)).toBe(true)
    expect(f.map((x) => x.nombre).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i + 1))
  })

  it('la face tirée est pile de face, chiffre à l’endroit et non en miroir', () => {
    for (const n of [4, 6, 8, 10, 12, 20])
      for (let v = 1; v <= n; v++) {
        const f = facesDuDe(n, v)
        const devant = f.filter((x) => x.tiree)
        expect(devant).toHaveLength(1)
        expect(devant[0].nombre).toBe(v)
        expect(devant[0].z[2]).toBeCloseTo(1)
        expect(devant[0].y[1]).toBeCloseTo(1)
        expect(devant[0].x[0]).toBeCloseTo(1)
      }
  })

  it('le d4 et le d6 ont un biseau, plus clair en haut qu’en bas ; les autres non', () => {
    for (const n of [4, 6]) {
      const b = facesDuDe(n, 1).find((x) => x.tiree)!.biseau
      expect(b).toHaveLength(n === 4 ? 3 : 4)
      const hauteur = (x: (typeof b)[number]): number => x.contour.reduce((s, p) => s + p[1], 0)
      const rangs = [...b].sort((p, q) => hauteur(p) - hauteur(q))
      expect(rangs[0].lumiere).toBeGreaterThan(rangs[rangs.length - 1].lumiere)
    }
    for (const n of [8, 10, 12, 20, 100]) expect(facesDuDe(n, 1).every((x) => x.biseau.length === 0)).toBe(true)
  })

  it('deux faces opposées font n + 1', () => {
    for (const n of [6, 8, 10, 12, 20]) {
      const f = facesDuDe(n, 1)
      for (const a of f) {
        const b = f.find((x) => scal(a.z, x.z) < -0.999)!
        expect(a.nombre + b.nombre).toBe(n + 1)
      }
    }
  })

  it('un dé sans forme à lui prend le corps du d20, dans ses bornes', () => {
    for (const [n, v] of [[100, 87], [7, 7], [3, 2], [1, 1]]) {
      const f = facesDuDe(n, v)
      expect(f).toHaveLength(20)
      expect(f.find((x) => x.tiree)!.nombre).toBe(v)
      expect(f.every((x) => x.nombre >= 1 && x.nombre <= n)).toBe(true)
    }
  })
})
