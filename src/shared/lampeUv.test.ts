import { expect, it } from 'vitest'
import { TEINTE_UV, effetsLampeUv, estLampeUv } from './types'

it('un objet sans lumière devient une lampe UV, puis plus', () => {
  const uv = effetsLampeUv([{ id: 'a', tete: 'Dégâts', detail: '1d4' }], true)
  expect(estLampeUv(uv)).toBe(true)
  expect(uv).toHaveLength(2)
  const plus = effetsLampeUv(uv, false)
  expect(estLampeUv(plus)).toBe(false)
})

it('une lampe ordinaire garde sa lumière, qui passe en UV', () => {
  const uv = effetsLampeUv([{ id: 'l', tete: 'Éclaire', detail: '10 m', teinte: '#ffcc88' }], true)
  expect(uv).toEqual([{ id: 'l', tete: 'Éclaire', detail: '10 m', teinte: TEINTE_UV }])
})
