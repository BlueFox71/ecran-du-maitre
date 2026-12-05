import { describe, expect, it } from 'vitest'
import { faireUnPas, voiesOuvertes, type PortePx, type Terrain } from './fleches'
import { RAYON_PION, type Barriere } from './murs'

const cadre = { w: 1000, h: 700 }
const RAYON = Math.max(cadre.w, cadre.h) * RAYON_PION

function terrain(murs: Barriere[] | null, portes: PortePx[] = []): Terrain {
  return { murs, portes, cadre, longueur: 60, marge: 2, rayon: RAYON }
}

const seg = (x1: number, y1: number, x2: number, y2: number): Barriere => ({
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 }
})

describe('faireUnPas', () => {
  it('le pas droit fait la longueur, la diagonale aussi', () => {
    const t = terrain(null)
    const de = { x: 500, y: 350 }
    const e = faireUnPas(t, de, 'E')
    expect(e.pose.x).toBeCloseTo(560, 6)
    expect(e.pose.y).toBeCloseTo(350, 6)
    expect(e.cap).toBe(90)
    const d = 60 / Math.SQRT2
    const ne = faireUnPas(t, de, 'NE')
    expect(ne.pose.x).toBeCloseTo(500 + d, 6)
    expect(ne.pose.y).toBeCloseTo(350 - d, 6)
    expect(ne.cap).toBe(45)
    expect(faireUnPas(t, de, 'N').cap).toBe(0)
    expect(faireUnPas(t, de, 'O').cap).toBe(-90)
  })

  it('mur à moins d’un pas : on avance jusqu’au contact', () => {
    const { pose } = faireUnPas(terrain([seg(530, 0, 530, 700)]), { x: 500, y: 350 }, 'E')
    expect(pose.x).toBeGreaterThan(530 - RAYON - 2)
    expect(pose.x).toBeLessThan(530)
    expect(pose.y).toBe(350)
  })

  it('pas de glissement le long du mur', () => {
    const t = terrain([seg(0, 340, 1000, 340)])
    const de = { x: 500, y: 345 }
    expect(faireUnPas(t, de, 'N').pose.x).toBe(500)
    const ne = faireUnPas(t, de, 'NE').pose
    expect(ne.x - 500).toBeCloseTo(345 - ne.y, 6)
  })

  it('colle au mur, on peut s’éloigner', () => {
    const v = voiesOuvertes(terrain([seg(500.5, 0, 500.5, 700)]), { x: 500, y: 350 })
    expect(v.E).toBe(false)
    expect(v.O).toBe(true)
    expect(v.N).toBe(true)
    expect(v.S).toBe(true)
  })

  it('diagonale dans un coin', () => {
    const v = voiesOuvertes(terrain([seg(503, 0, 503, 700), seg(0, 347, 1000, 347)]), { x: 500, y: 350 })
    expect(v.NE).toBe(false)
    expect(v.E).toBe(false)
    expect(v.N).toBe(false)
    expect(v.S).toBe(true)
    expect(v.O).toBe(true)
    expect(v.SO).toBe(true)
  })

  it('sans murs, bornes du cadre', () => {
    const t = terrain(null)
    expect(faireUnPas(t, { x: 990, y: 350 }, 'E').pose.x).toBeLessThanOrEqual(1000 - 2)
    expect(Object.values(voiesOuvertes(t, { x: 990, y: 350 })).every(Boolean)).toBe(true)
    expect(voiesOuvertes(t, { x: 998.5, y: 350 }).E).toBe(false)
  })
})

describe('aimant des portes', () => {
  const porte: PortePx = { a: { x: 600, y: 300 }, b: { x: 640, y: 300 } }

  it('un pas qui longe une porte s’arrête en face', () => {
    const { pose } = faireUnPas(terrain(null, [porte]), { x: 580, y: 330 }, 'E')
    expect(pose.x).toBeCloseTo(620, 6)
    expect(pose.y).toBeCloseTo(330, 6)
  })

  it('pas de prise si la porte est trop loin ou déjà en face', () => {
    const t = terrain(null, [porte])
    const loin = faireUnPas(t, { x: 580, y: 400 }, 'E').pose
    expect(loin.x).toBeCloseTo(640, 6)
    expect(loin.y).toBeCloseTo(400, 6)
    expect(faireUnPas(t, { x: 620, y: 330 }, 'N').pose.y).toBeLessThan(330)
  })

  it('arrêté presque en face, il repart d’un pas entier (dérive d’un pixel)', () => {
    /* Posé en face de la porte puis rangé en fractions d'écran et relu, le
       pion revient à un pixel de l'axe : l'aimant le retenait alors à ce
       pixel, et la flèche se grisait sans le moindre mur. */
    const t = terrain(null, [porte])
    const voies = voiesOuvertes(t, { x: 620.9, y: 330 })
    expect(voies.O).toBe(true)
    expect(faireUnPas(t, { x: 620.9, y: 330 }, 'O').pose.x).toBeCloseTo(560.9, 6)
    expect(faireUnPas(t, { x: 619.2, y: 330 }, 'E').pose.x).toBeCloseTo(679.2, 6)
  })

  it('aimant puis murs : la porte fermée retient le pas suivant', () => {
    const t = terrain([seg(0, 300, 1000, 300)], [porte])
    const de = { x: 620, y: 330 }
    const { pose } = faireUnPas(t, de, 'N')
    expect(pose.y).toBeGreaterThan(300 + RAYON - 0.1)
    expect(pose.y).toBeLessThan(300 + RAYON + 0.2)
    expect(voiesOuvertes(t, de).N).toBe(true)
  })
})
