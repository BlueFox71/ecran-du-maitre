import { describe, expect, it } from 'vitest'
import { eclatDuVoile, fantomesA, tempsDuVoile, TOUR_DU_VOILE } from './fantomes'
import { lireCampagne } from './reglages'

describe('les fantômes du voile', () => {
  it('sont les mêmes partout au même instant', () => {
    expect(fantomesA(1234.5)).toEqual(fantomesA(1234.5))
  })

  it('restent à l’écran, et ne sautent jamais à vue', () => {
    let avant = fantomesA(0)
    let vide = 0
    let videMax = 0
    let vus = 0
    for (let t = 0.1; t < TOUR_DU_VOILE; t += 0.1) {
      const la = fantomesA(t)
      la.forEach((f, i) => {
        expect(f.x).toBeGreaterThan(0)
        expect(f.x).toBeLessThan(1)
        expect(f.presence).toBeGreaterThanOrEqual(0)
        expect(f.presence).toBeLessThanOrEqual(1)
        expect(Math.abs(f.presence - avant[i].presence)).toBeLessThan(0.05)
        /* Il ne change de place qu'une fois disparu. */
        if (Math.abs(f.x - avant[i].x) > 0.01) expect(f.presence).toBeLessThan(0.01)
      })
      if (la.some((f) => f.presence > 0.1)) {
        vus++
        vide = 0
      } else videMax = Math.max(videMax, (vide += 0.1))
      avant = la
    }
    /* Rares, mais jamais oubliés : le plus souvent la brume est vide. */
    const part = (vus * 0.1) / TOUR_DU_VOILE
    expect(part).toBeGreaterThan(0.12)
    expect(part).toBeLessThan(0.4)
    expect(videMax).toBeLessThan(420)
  })

  it('le fond est éteint quand le temps repart de zéro', () => {
    expect(tempsDuVoile(TOUR_DU_VOILE * 1000)).toBe(0)
    expect(eclatDuVoile(0)).toBe(0)
    expect(eclatDuVoile(TOUR_DU_VOILE)).toBe(0)
    expect(eclatDuVoile(100)).toBe(1)
  })
})

describe('le réglage du fond du voile', () => {
  it('reste noir tant qu’on n’a rien choisi, ou si la valeur est inconnue', () => {
    expect(lireCampagne({}).voileFond).toBe('noir')
    expect(lireCampagne({ 'voile.fond': 'licorne' }).voileFond).toBe('noir')
    expect(lireCampagne({ 'voile.fond': 'fantomes' }).voileFond).toBe('fantomes')
  })
})
