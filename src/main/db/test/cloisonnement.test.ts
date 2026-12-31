import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  activer, compter, doc, famille, fermerBaseEssai, fichier, inventaire, lieu, objet, onglet,
  joueur, lu, ouvrirBaseEssai, pj, placer, seance
} from './base'
import { getDb } from '../index'
import * as objets from '../repos/objets'
import * as pochette from '../repos/pochette'
import * as timeline from '../repos/timeline'
import * as chars from '../repos/characters'
import { copierObjet, nouvelleCorrespondance } from '../repos/copieSeance'
import { reinitialiser } from '../../reinitialiser'
import { FAMILLES_LIVREES } from '@shared/types'

beforeEach(() => {
  ouvrirBaseEssai()
})
afterEach(() => fermerBaseEssai())

const db = (): ReturnType<typeof getDb> => getDb()

it('une séance neuve est vide', () => {
  const s1 = seance('S1')
  activer(s1)
  const f = famille(s1, 'Cercle')
  const o = objet(s1, 'Bougie', f)
  placer(o, s1, { port: 'inventaire', inventaireId: inventaire(s1, 'Camion') })
  doc(s1, fichier('Plan'), { ongletId: onglet(s1, 'Indices') })
  expect(objets.listObjets()).toHaveLength(1)

  timeline.createSession('S2')

  expect(objets.listObjets()).toEqual([])
  expect(objets.listFamilles()).toEqual([])
  expect(objets.listInventaires()).toEqual([])
  expect(pochette.listPochette()).toEqual([])
  expect(pochette.listOnglets()).toEqual([])
})

it('entrer dans une séance ne recopie pas les affaires', () => {
  const s1 = seance('S1')
  activer(s1)
  const ana = pj('Ana')
  placer(objet(s1, 'Lampe'), s1, { port: 'pj', characterId: ana })
  chars.preparerSeance(s1)
  const s2 = timeline.createSession('S2').id
  chars.preparerSeance(s2)
  expect(compter(`SELECT COUNT(*) AS n FROM objet_placement WHERE session_id = ?`, s2)).toBe(0)
})

it('créer un objet le range dans la séance ouverte', () => {
  const s1 = seance('S1')
  activer(s1)
  const f = objets.addFamille({ nom: 'Cercle' })
  const o = objets.addObjet({ nom: 'Bougie', familleId: f.id })
  const i = objets.addInventaire('Camion')
  pochette.createOnglet('Indices')
  pochette.addDoc(fichier('Plan'), null, null)
  for (const [t, id] of [['objet_famille', f.id], ['objet', o.id], ['inventaire', i.id]] as const)
    expect((db().prepare(`SELECT session_id AS s FROM ${t} WHERE id = ?`).get(id) as any).s, t).toBe(s1)
  expect(compter(`SELECT COUNT(*) AS n FROM pochette WHERE session_id = ?`, s1)).toBe(1)
  expect(compter(`SELECT COUNT(*) AS n FROM pochette_onglet WHERE session_id = ?`, s1)).toBe(1)
})

it('modifier un objet ne touche pas l’autre séance', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  const o = objet(s1, 'Lampe')
  const copie = copierObjet(o, s2, nouvelleCorrespondance())
  activer(s2)
  objets.updateObjet(copie, { nom: 'X' })
  expect((db().prepare(`SELECT nom FROM objet WHERE id = ?`).get(o) as any).nom).toBe('Lampe')
  expect(objets.listObjets().map((x) => x.nom)).toEqual(['X'])
})

it('un projet neuf garde ses familles livrées', () => {
  expect(objets.listFamilles().map((f) => f.nom)).toEqual(FAMILLES_LIVREES.map((f) => f.nom))
  expect(compter(`SELECT COUNT(*) AS n FROM objet_famille WHERE session_id IS NULL`)).toBe(0)
})

it('réinitialiser ne range que la séance ouverte', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  const ana = pj('Ana')
  const ici = (s: number): number => {
    const l = lieu('Grenier', s)
    return placer(objet(s, 'Clé'), s, { port: 'pj', characterId: ana, init: { port: 'lieu', placeId: l } })
  }
  const p1 = ici(s1)
  const p2 = ici(s2)
  activer(s2)
  reinitialiser({
    objets: true, jaugesPj: false, jaugesPnj: false, modifs: false, journalJauges: false, journalJets: false
  } as any)
  expect((db().prepare(`SELECT port FROM objet_placement WHERE id = ?`).get(p2) as any).port).toBe('lieu')
  expect((db().prepare(`SELECT port FROM objet_placement WHERE id = ?`).get(p1) as any).port).toBe('pj')
})

it('un document montré par défaut le reste après la réinitialisation, et dans une copie', () => {
  const s1 = seance('S1')
  activer(s1)
  const garde = doc(s1, fichier('Règles'))
  const autre = doc(s1, fichier('Lettre'), { visible: true })
  const montres = (): [number, boolean][] =>
    pochette.listPochette().map((d): [number, boolean] => [d.id, d.visible]).sort((a, b) => a[0] - b[0])

  /* Le marquer le montre ; le cacher en jeu n'y change rien pour la suite. */
  pochette.setDocParDefaut(garde, true)
  expect(montres()).toEqual([[garde, true], [autre, true]])
  pochette.setDocVisible(garde, false)
  reinitialiser({ pochette: true } as any)
  expect(montres()).toEqual([[garde, true], [autre, false]])

  const copie = timeline.dupliquerSeance(s1, 'Copie', null, new Map(), false).id
  activer(copie)
  expect(pochette.listPochette().map((d) => [d.parDefaut, d.visible]).sort()).toEqual([[false, false], [true, true]])

  /* Ne plus le garder : la prochaine réinitialisation le remet en réserve. */
  activer(s1)
  pochette.setDocParDefaut(garde, false)
  expect(montres()).toEqual([[garde, true], [autre, false]])
  reinitialiser({ pochette: true } as any)
  expect(montres()).toEqual([[garde, false], [autre, false]])
})

it('réinitialiser remet la partie de la séance ouverte à son départ, et elle seule', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  const rien = {
    objets: false, jaugesPj: false, jaugesPnj: false, modifs: false, journalJauges: false, journalJets: false,
    etatSm: false, surlignages: false, pionsPj: false, sons: false, mots: false, tiragesTables: false, jetsMj: false
  }
  const partie = (s: number): { lieu: number; sous: number; porte: number; trouve: number; doc: number } => {
    const l = lieu('Manoir', s)
    const sous = Number(
      db()
        .prepare(`INSERT INTO place (campaign_id, name, parent_id) VALUES ((SELECT campaign_id FROM place WHERE id = ?), 'Cave', ?)`)
        .run(l, l).lastInsertRowid
    )
    db().prepare(`UPDATE place SET seen = 1 WHERE id IN (?, ?)`).run(l, sous)
    const mur = Number(db().prepare(`INSERT INTO mur (place_id, pts) VALUES (?, '[]')`).run(sous).lastInsertRowid)
    const porte = Number(
      db().prepare(`INSERT INTO ouverture (mur_id, ouverte, verrouillee) VALUES (?, 1, 0)`).run(mur).lastInsertRowid
    )
    const trouve = placer(objet(s, 'Clé'), s, { port: 'lieu', placeId: l, etat: 'cache' })
    db().prepare(`UPDATE objet_placement SET etat = 'trouve' WHERE id = ?`).run(trouve)
    db().prepare(`INSERT INTO beat (session_id, title, done) VALUES (?, 'Arrivée', 1)`).run(s)
    db().prepare(`INSERT INTO lieu_scenario (place_id, titre, fait) VALUES (?, 'Le cri', 1)`).run(sous)
    const d = doc(s, fichier('Lettre'), { visible: true })
    const lea = joueur(`Léa ${s}`)
    lu(d, lea)
    db().prepare(`INSERT INTO pochette_favori (pochette_id, player_id) VALUES (?, ?)`).run(d, lea)
    return { lieu: l, sous, porte, trouve, doc: d }
  }
  const a = partie(s1)
  const b = partie(s2)
  for (const x of [a, b]) db().prepare(`UPDATE place SET nom_montre = 1 WHERE id = ?`).run(x.sous)
  activer(s2)
  reinitialiser({ ...rien, objets: true, lieux: true, nomsPieces: true, portes: true, empreintes: true, pochette: true, coches: true, carnet: true })

  const val = (sql: string, id: number): unknown => Object.values(db().prepare(sql).get(id) as object)[0]
  for (const [x, attendu] of [[b, 0], [a, 1]] as const) {
    expect(val(`SELECT seen FROM place WHERE id = ?`, x.lieu)).toBe(attendu)
    expect(val(`SELECT seen FROM place WHERE id = ?`, x.sous)).toBe(attendu)
    expect(val(`SELECT nom_montre FROM place WHERE id = ?`, x.sous)).toBe(attendu)
    expect(val(`SELECT ouverte FROM ouverture WHERE id = ?`, x.porte)).toBe(attendu)
    expect(val(`SELECT visible FROM pochette WHERE id = ?`, x.doc)).toBe(attendu)
    expect(val(`SELECT COUNT(*) FROM pochette_lu WHERE pochette_id = ?`, x.doc)).toBe(attendu)
    expect(val(`SELECT COUNT(*) FROM pochette_favori WHERE pochette_id = ?`, x.doc)).toBe(attendu)
    expect(val(`SELECT etat FROM objet_placement WHERE id = ?`, x.trouve)).toBe(attendu ? 'trouve' : 'cache')
    expect(val(`SELECT fait FROM lieu_scenario WHERE place_id = ?`, x.sous)).toBe(attendu)
  }
  expect(compter(`SELECT COUNT(*) AS n FROM beat WHERE session_id = ? AND done = 1`, s2)).toBe(0)
  expect(compter(`SELECT COUNT(*) AS n FROM beat WHERE session_id = ? AND done = 1`, s1)).toBe(1)
})
