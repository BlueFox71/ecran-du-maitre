import { describe, expect, it } from 'vitest'
import { decorSur, DECOR_UNI, ecrireDecor, GRAVURES, lireDecor } from './decorDes'
import { graver } from './gravures'
import { facesDuDe } from './polyedres'

describe('le décor des dés', () => {
  it('se relit comme il s’écrit', () => {
    const d = { matiere: 'nuit', gravure: 'celeste', encre: 'or' } as const
    expect(ecrireDecor(d)).toBe('nuit/celeste/or')
    expect(lireDecor('nuit/celeste/or')).toEqual(d)
  })

  it('le dé uni n’enregistre rien', () => {
    expect(ecrireDecor(DECOR_UNI)).toBeNull()
    expect(lireDecor(null)).toEqual(DECOR_UNI)
    expect(lireDecor(undefined)).toEqual(DECOR_UNI)
  })

  it('ce qu’on ne connaît pas retombe sur l’uni, morceau par morceau', () => {
    expect(decorSur('lave/runes/or')).toBe('unie/runes/or')
    expect(decorSur('"><script>//')).toBeNull()
    expect(decorSur('')).toBeNull()
  })

  it('chaque gravure se trace sur chaque forme, sans nombre invalide, et reste dans la face', () => {
    for (const { cle } of GRAVURES)
      for (const n of [4, 6, 8, 10, 12, 20, 100])
        for (const f of facesDuDe(n, 1)) {
          const g = graver(f, cle)
          if (cle === 'aucune') {
            expect(g).toBeNull()
            continue
          }
          const tout = g!.plein + g!.traits.map((t) => t.d).join('')
          expect(tout).toMatch(/^M/)
          expect(tout).not.toMatch(/NaN|Infinity|undefined/)
          /* Les points de départ de chaque tracé : aucun hors du cercle de la face. */
          const loin = Math.max(...f.contour.map((p) => Math.hypot(...p))) * 100
          for (const m of tout.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g))
            expect(Math.hypot(+m[1], +m[2])).toBeLessThanOrEqual(loin)
          /* Peu de tracés : vingt faces se peignent à chaque dé lancé. */
          expect(g!.traits.length).toBeLessThanOrEqual(3)
        }
  })
})

describe('le repère brut des faces', () => {
  it('ne dépend pas du chiffre tiré : une seule planche par forme', () => {
    for (const n of [4, 6, 8, 10, 12, 20]) {
      const [a, b] = [facesDuDe(n, 1), facesDuDe(n, n)]
      for (const f of a) expect(b.find((x) => x.rang === f.rang)!.brut).toEqual(f.brut)
    }
  })
})
