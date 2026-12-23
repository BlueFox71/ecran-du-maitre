import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ BrowserWindow: class {}, screen: {}, app: { isPackaged: false, getPath: () => '' } }))
vi.mock('../../icone', () => ({ cheminIcone: () => '' }))
vi.mock('../../library', () => ({ campaignRoot: () => null }))
vi.mock('../../vault', () => ({ mediaUrl: (r: string | null) => (r ? `jdr://${r}` : null) }))
vi.mock('../repos/library', () => ({
  getItem: (id: number) => ({
    id,
    kind: id === 9 ? 'pdf' : 'image',
    relPath: `${id}.png`,
    title: `Image ${id}`,
    width: 800,
    height: 600
  })
}))

import * as display from '../../display'

const ana = { playerId: 1, nom: 'Ana', couleur: 'azur' }
const tom = { playerId: 2, nom: 'Tom', couleur: null }
const aLEcran = (): [number, string | null][] =>
  display.getState().fenetres.map((f) => [f.itemId, f.par?.nom ?? null])

beforeEach(() => void display.fermerFenetre())

it('une image par joueur : la nouvelle remplace la sienne, pas celle des autres ni du MJ', () => {
  display.ouvrirFenetre(1)
  expect(display.montrerDocument(2, ana)).toBe(true)
  expect(display.montrerDocument(3, tom)).toBe(true)
  expect(display.montrerDocument(4, ana)).toBe(true)
  expect(aLEcran()).toEqual([[1, null], [3, 'Tom'], [4, 'Ana']])
})

it('le joueur ne retire que la sienne', () => {
  display.ouvrirFenetre(1)
  display.montrerDocument(2, ana)
  display.montrerDocument(3, tom)
  display.retirerDocument(1)
  expect(aLEcran()).toEqual([[1, null], [3, 'Tom']])
})

it('une image déjà montrée par un autre reste la sienne, et celle du joueur ne bouge pas', () => {
  display.ouvrirFenetre(1)
  display.montrerDocument(2, ana)
  expect(display.montrerDocument(1, ana)).toBe(false)
  expect(aLEcran()).toEqual([[1, null], [2, 'Ana']])
})

it('ce qui n’est pas une image ne se montre pas', () => {
  display.montrerDocument(2, ana)
  expect(display.montrerDocument(9, ana)).toBe(false)
  expect(aLEcran()).toEqual([[2, 'Ana']])
})
