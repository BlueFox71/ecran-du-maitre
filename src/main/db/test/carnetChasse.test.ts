import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, pj, seance } from './base'
import * as carnet from '../repos/carnetChasse'
import * as reglages from '../repos/reglages'
import * as chars from '../repos/characters'
import { ENTITES_DEPART, INDICES_DEPART } from '@shared/carnetChasse'

beforeEach(() => ouvrirBaseEssai())
afterEach(() => fermerBaseEssai())

const noms = (genre: 'indice' | 'entite'): string[] =>
  carnet
    .elements()
    .filter((e) => e.genre === genre)
    .map((e) => e.nom)

it('les listes de départ ne se posent qu’une fois', () => {
  expect(carnet.poserListesDeDepart()).toBe(true)
  expect(noms('indice')).toEqual([...INDICES_DEPART])
  expect(noms('entite')).toEqual([...ENTITES_DEPART])
  for (const e of carnet.elements()) carnet.retirerElement(e.id)
  expect(carnet.poserListesDeDepart()).toBe(false)
  expect(carnet.elements()).toEqual([])
})

it('pas de listes de départ pour une campagne WoW', () => {
  reglages.poser('regles', 'wow')
  expect(carnet.poserListesDeDepart()).toBe(false)
  expect(carnet.elements()).toEqual([])
})

it('ajouter, renommer, ordonner', () => {
  const a = carnet.ajouterElement('indice', 'EMF élevé')!
  const b = carnet.ajouterElement('indice', '  Odeur de soufre ')!
  expect(b.nom).toBe('Odeur de soufre')
  expect(noms('indice')).toEqual(['EMF élevé', 'Odeur de soufre'])
  expect(carnet.ajouterElement('entite', '  ')).toBeNull()
  carnet.renommerElement(a.id, 'EMF niveau 5')
  carnet.renommerElement(a.id, '   ')
  carnet.ordonner('indice', [b.id, a.id])
  expect(noms('indice')).toEqual(['Odeur de soufre', 'EMF niveau 5'])
})

it('les marques suivent la séance active', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  const c = pj('Anna')
  const e = carnet.ajouterElement('indice', 'Spirit Box')!.id
  activer(s1)
  carnet.marquer(c, e, 'entoure')
  activer(s2)
  expect(carnet.marquesDeLaSeance()).toEqual([])
  activer(s1)
  expect(carnet.marquesDeLaSeance()).toEqual([{ characterId: c, elementId: e, etat: 'entoure' }])
})

it('marquer null efface, marquer deux fois remplace', () => {
  const c = pj('Anna')
  const e = carnet.ajouterElement('entite', 'Banshee')!.id
  carnet.marquer(c, e, 'entoure')
  carnet.marquer(c, e, 'barre')
  expect(carnet.marquesDeLaSeance()).toEqual([{ characterId: c, elementId: e, etat: 'barre' }])
  carnet.marquer(c, e, null)
  expect(carnet.marquesDeLaSeance()).toEqual([])
})

it('les marques d’un personnage sont les siennes sur tous ses appareils', () => {
  const c = pj('Anna')
  const e = carnet.ajouterElement('indice', 'Empreintes UV')!.id
  carnet.marquer(c, e, 'entoure')
  carnet.marquer(c, e, 'entoure')
  expect(carnet.marquesDeLaSeance()).toHaveLength(1)
})

it('retirer un élément emporte ses marques', () => {
  const c = pj('Anna')
  const e = carnet.ajouterElement('indice', 'Orbes sur caméra')!.id
  carnet.marquer(c, e, 'barre')
  carnet.retirerElement(e)
  expect(carnet.marquesDeLaSeance()).toEqual([])
})

it('refuse un élément qui n’est pas de la campagne', () => {
  const c = pj('Anna')
  expect(carnet.marquer(c, 999999, 'entoure')).toBe(false)
  expect(carnet.marquesDeLaSeance()).toEqual([])
})

it('le carnet vu ne montre que les présents, et un absent ne marque pas', () => {
  const anna = pj('Anna')
  const bob = pj('Bob')
  const e = carnet.ajouterElement('indice', 'Spirit Box')!.id
  expect(carnet.marquer(anna, e, 'entoure')).toBe(true)
  expect(carnet.marquer(bob, e, 'barre')).toBe(true)
  chars.setPresent(bob, false)
  expect(carnet.estPresent(bob)).toBe(false)
  expect(carnet.estPresent(anna)).toBe(true)
  const vu = carnet.vu()
  expect(vu.marques).toEqual([{ characterId: anna, elementId: e, etat: 'entoure' }])
  expect(vu.joueurs.map((j) => j.nom)).toEqual(['Anna'])
  expect(vu.joueurs[0].initiales).toBe('A')
  expect(vu.joueurs[0].color).toBeTruthy()
})

it('le grimoire : outils d’office, liens, entités choisies par séance', () => {
  carnet.poserListesDeDepart()
  const id = (nom: string): number => carnet.elements().find((e) => e.nom === nom)!.id
  const g0 = carnet.grimoire()
  expect(g0.outils).toContainEqual({ indiceId: id('EMF élevé'), outil: 'emf' })
  expect(g0.outils.some((o) => o.indiceId === id('Empreintes UV'))).toBe(false)

  expect(carnet.poserOutil(id('Empreintes UV'), 'tarot')).toBe(true)
  expect(carnet.poserOutil(id('Banshee'), 'emf')).toBe(false)
  expect(carnet.lier(id('Banshee'), id('Spirit Box'), true)).toBe(true)
  expect(carnet.lier(id('Spirit Box'), id('Banshee'), true)).toBe(false)
  carnet.lier(id('Banshee'), id('Spirit Box'), true)

  const s1 = seance('S1')
  const s2 = seance('S2')
  activer(s1)
  carnet.choisir([id('Banshee'), id('Banshee'), id('EMF élevé')])
  expect(carnet.grimoire().choisies).toEqual([id('Banshee')])
  activer(s2)
  expect(carnet.grimoire().choisies).toEqual([])
  activer(s1)

  const g = carnet.grimoire()
  const sb = id('Spirit Box')
  expect(g.liens).toContainEqual({ entiteId: id('Banshee'), indiceId: sb })
  expect(g.outils).toContainEqual({ indiceId: id('Empreintes UV'), outil: 'tarot' })
  carnet.lier(id('Banshee'), sb, false)
  expect(carnet.grimoire().liens).not.toContainEqual({ entiteId: id('Banshee'), indiceId: sb })

  /* Retirer l'indice emporte ses liens. */
  carnet.retirerElement(sb)
  expect(carnet.grimoire().liens.some((l) => l.indiceId === sb)).toBe(false)
})

it('un indice du livre retapé à la main retrouve son outil', () => {
  const e = carnet.ajouterElement('indice', ' Planche Ouija ')!
  expect(carnet.grimoire().outils).toEqual([{ indiceId: e.id, outil: 'planche' }])
})

it('les listes de départ posent les indices de chaque entité, d’après le livre', () => {
  carnet.poserListesDeDepart()
  const nom = new Map(carnet.elements().map((e) => [e.id, e.nom]))
  const id = (n: string): number => carnet.elements().find((e) => e.nom === n)!.id
  const indicesDe = (entite: string): string[] =>
    carnet
      .grimoire()
      .liens.filter((l) => l.entiteId === id(entite))
      .map((l) => nom.get(l.indiceId)!)
      .sort()
  /* « Voix et murmures » n'est pas un indice de départ : il est ignoré. */
  expect(indicesDe('Banshee')).toEqual(['Traces dans le sel'])
  expect(indicesDe('Revenant')).toEqual(['EMF élevé', 'Planche Ouija', 'Spirit Box'])
})

it('le comportement d’une entité : d’après le livre au départ, puis celui du MJ', () => {
  carnet.poserListesDeDepart()
  const id = (n: string): number => carnet.elements().find((e) => e.nom === n)!.id
  const de = (n: string): string | undefined =>
    carnet.grimoire().comportements.find((c) => c.entiteId === id(n))?.texte
  expect(de('Hantu')).toMatch(/froid/)
  expect(carnet.poserComportement(id('Hantu'), '  Frileux.  ')).toBe(true)
  expect(de('Hantu')).toBe('Frileux.')
  carnet.poserComportement(id('Hantu'), '   ')
  expect(de('Hantu')).toBeUndefined()
  expect(carnet.poserComportement(id('EMF élevé'), 'non')).toBe(false)
  /* Le carnet des téléphones n'en porte rien. */
  expect(JSON.stringify(carnet.vu())).not.toMatch(/froid/)
})
