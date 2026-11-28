import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, seance } from './base'
import * as objets from '../repos/objets'
import { TEINTE_UV, estLampeUv } from '@shared/types'

beforeEach(() => {
  ouvrirBaseEssai()
  activer(seance('S1'))
})
afterEach(() => fermerBaseEssai())

it('l’outil « Lampe UV » donne une lumière UV tenue en main', () => {
  const o = objets.addObjet({ nom: 'Torche' })
  const uv = objets.updateObjet(o.id, { outil: 'uv' })!
  expect(uv.outil).toBe('uv')
  expect(estLampeUv(uv.effets)).toBe(true)
  expect([...uv.emplacements].sort()).toEqual(['main-d', 'main-g'])
})

it('une lampe blanche devient UV, et redevient blanche sans l’outil', () => {
  const o = objets.addObjet({ nom: 'Lampe' })
  objets.updateObjet(o.id, {
    emplacements: ['main-g'],
    effets: [{ id: 'l', tete: 'Éclaire', detail: '6 m · cône 30°', teinte: '#ffffff' }]
  })
  const uv = objets.updateObjet(o.id, { outil: 'uv' })!
  expect(uv.effets).toEqual([{ id: 'l', tete: 'Éclaire', detail: '6 m · cône 30°', teinte: TEINTE_UV }])
  expect(uv.emplacements).toEqual(['main-g'])
  const plus = objets.updateObjet(o.id, { outil: null })!
  expect(estLampeUv(plus.effets)).toBe(false)
})
