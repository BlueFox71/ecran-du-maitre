import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, doc, fermerBaseEssai, fichier, joueur, ouvrirBaseEssai, seance } from './base'
import { favorisDe, setDocPlayer, setDocVisible, setFavori } from '../repos/pochette'
import { copierDoc, nouvelleCorrespondance } from '../repos/copieSeance'

let s1: number
let s2: number
let marie: number
let paul: number
beforeEach(() => {
  ouvrirBaseEssai()
  s1 = seance('S1')
  s2 = seance('S2')
  activer(s1)
  marie = joueur('Marie')
  paul = joueur('Paul')
})
afterEach(() => fermerBaseEssai())

it('l’étoile n’est qu’à celui qui la pose, et se retire', () => {
  const d = doc(s1, fichier('Plan'), { visible: true })
  expect(setFavori(d, marie, true)).toBe(true)
  expect(setFavori(d, marie, true)).toBe(true)
  expect([...favorisDe(marie)]).toEqual([d])
  expect(favorisDe(paul).size).toBe(0)
  setFavori(d, marie, false)
  expect(favorisDe(marie).size).toBe(0)
})

it('refuse un document caché, d’un autre joueur ou d’une autre séance', () => {
  const cache = doc(s1, fichier('Caché'))
  const lettre = doc(s1, fichier('Lettre'), { visible: true })
  setDocPlayer(lettre, paul)
  const ailleurs = doc(s2, fichier('Ailleurs'), { visible: true })
  for (const d of [cache, lettre, ailleurs]) expect(setFavori(d, marie, true)).toBe(false)
  expect(favorisDe(marie).size).toBe(0)
})

it('l’étoile survit à un document recaché, mais pas à un document repris', () => {
  const d = doc(s1, fichier('Plan'), { visible: true })
  setFavori(d, marie, true)
  setFavori(d, paul, true)
  setDocVisible(d, false)
  setDocVisible(d, true)
  expect(favorisDe(marie).has(d)).toBe(true)
  setDocPlayer(d, marie)
  expect(favorisDe(marie).has(d)).toBe(true)
  expect(favorisDe(paul).has(d)).toBe(false)
})

it('une séance copiée à l’état actuel garde les étoiles, au départ non', () => {
  const d = doc(s1, fichier('Plan'), { visible: true })
  setFavori(d, marie, true)
  const s3 = seance('S3')
  const actuel = copierDoc(d, s2, nouvelleCorrespondance(), 'actuel')!
  copierDoc(d, s3, nouvelleCorrespondance(), 'depart')
  activer(s2)
  expect([...favorisDe(marie)]).toEqual([actuel])
  activer(s3)
  expect(favorisDe(marie).size).toBe(0)
})
