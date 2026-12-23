import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, seance } from './base'
import * as players from '../repos/players'

beforeEach(() => {
  ouvrirBaseEssai()
  activer(seance('S1'))
})
afterEach(() => fermerBaseEssai())

it('un joueur neuf a des dés unis', () => {
  expect(players.createPlayer('Ana', 'jade').decorDe).toBeNull()
})

it('le décor se garde, et survit à un changement de nom ou de couleur', () => {
  const p = players.createPlayer('Ana', 'jade')
  players.decorerDes(p.id, 'nuit/celeste/or')
  players.updatePlayer(p.id, { color: 'iris', name: 'Anna' })
  players.enrollPlayer(p.uid, 'Anna', 'azur')
  expect(players.getPlayer(p.id)!.decorDe).toBe('nuit/celeste/or')
  expect(players.listPlayers()[0].decorDe).toBe('nuit/celeste/or')
  players.decorerDes(p.id, null)
  expect(players.getPlayer(p.id)!.decorDe).toBeNull()
})

it('un décor inconnu n’entre pas en base tel quel', () => {
  const p = players.createPlayer('Ana', 'jade')
  players.decorerDes(p.id, 'lave/<b>/or')
  expect(players.getPlayer(p.id)!.decorDe).toBe('unie/aucune/or')
})
