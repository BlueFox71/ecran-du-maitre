import { afterEach, beforeEach, expect, it } from 'vitest'
import { fermerBaseEssai, lieu, ouvrirBaseEssai, seance } from './base'
import { getDb } from '../index'
import * as passages from '../repos/passages'
import { recalerApresRognage } from '../repos/places'

beforeEach(() => {
  ouvrirBaseEssai()
})
afterEach(() => fermerBaseEssai())

it('un plan n’a qu’un départ : en poser un autre déplace le premier', () => {
  const rdc = lieu('Rez-de-chaussée', seance('S1'))
  const a = passages.addPoint({ placeId: rdc, nature: 'depart', x: 0.1, y: 0.2 })!
  const b = passages.addPoint({ placeId: rdc, nature: 'depart', x: 0.7, y: 0.8 })!
  expect(b.id).toBe(a.id)
  expect(passages.listPoints(rdc)).toEqual([expect.objectContaining({ nature: 'depart', x: 0.7, y: 0.8 })])
})

it('un passage mène à un autre plan, jamais au sien, et garde sa question', () => {
  const s = seance('S1')
  const rdc = lieu('Rez-de-chaussée', s)
  const ss = lieu('Sous-sol', s)
  const p = passages.addPoint({ placeId: rdc, nature: 'passage', x: 0.5, y: 0.5 })!
  expect(passages.updatePoint(p.id, { versPlaceId: rdc })?.versPlaceId).toBeNull()
  const q = passages.updatePoint(p.id, { versPlaceId: ss, question: 'Se glisser dans le trou ?', rayon: 5 })!
  expect(q.versPlaceId).toBe(ss)
  expect(q.question).toBe('Se glisser dans le trou ?')
  expect(q.rayon).toBe(0.3)
  /* Le plan d'arrivée effacé : le passage reste, à relier. */
  getDb().prepare(`DELETE FROM place WHERE id = ?`).run(ss)
  expect(passages.getPoint(p.id)?.versPlaceId).toBeNull()
})

it('les points suivent le plan quand le terrain s’agrandit', () => {
  const rdc = lieu('Rez-de-chaussée', seance('S1'))
  const p = passages.addPoint({ placeId: rdc, nature: 'passage', x: 0.5, y: 0.5 })!
  /* L'ancienne carte occupe la moitié gauche de la nouvelle. */
  recalerApresRognage(rdc, 1, 1, { x: 0, y: 0, w: 2, h: 1 })
  const q = passages.getPoint(p.id)!
  expect(q.x).toBeCloseTo(0.25)
  expect(q.y).toBeCloseTo(0.5)
  expect(q.rayon).toBeCloseTo(0.02)
})
