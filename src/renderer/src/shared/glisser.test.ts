import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { creerGlisseur, departDuPas } from './glisser'

describe('glisser', () => {
  let t = 0
  let file: Array<(now: number) => void> = []
  beforeEach(() => {
    t = 0
    file = []
    vi.stubGlobal('performance', { now: () => t })
    vi.stubGlobal('requestAnimationFrame', (cb: (now: number) => void) => {
      file.push(cb)
      return file.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {
      file = []
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  /** Fait avancer l'horloge de `ms`, image par image de 16 ms. */
  const avancer = (ms: number): void => {
    const fin = t + ms
    while (t < fin) {
      t = Math.min(fin, t + 16)
      const a = file
      file = []
      for (const cb of a) cb(t)
    }
  }

  it('arrive exactement sur la cible en 250 ms', () => {
    const poses: Array<{ x: number; y: number }> = []
    const g = creerGlisseur((p) => poses.push(p))
    g.aller({ x: 0, y: 0 }, { x: 0.3, y: 0.1 })
    avancer(250)
    expect(poses.length).toBeGreaterThan(3)
    expect(poses[poses.length - 1]).toEqual({ x: 0.3, y: 0.1 })
    expect(g.cible()).toBeNull()
  })

  it('un second appui part de la cible', () => {
    const g = creerGlisseur(() => {})
    const B = { x: 0.2, y: 0.2 }
    g.aller({ x: 0, y: 0 }, B)
    avancer(100)
    expect(g.cible()).toEqual(B)
  })
})

describe('departDuPas', () => {
  const ici = { x: 10, y: 0 }
  const de = { x: 60, y: 0 }

  it('même sens : on glisse depuis la position animée, sans passage', () => {
    expect(departDuPas(ici, de, true, true)).toEqual({ depart: ici, passages: [] })
  })

  it('aucun glissement en cours : depuis la position animée', () => {
    expect(departDuPas(ici, ici, false, false)).toEqual({ depart: ici, passages: [] })
  })

  it('autre sens en plein pas : depuis la cible, en passant par la position animée', () => {
    expect(departDuPas(ici, de, true, false)).toEqual({ depart: de, passages: [ici] })
  })
})
