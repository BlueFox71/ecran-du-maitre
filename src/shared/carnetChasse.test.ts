import { describe, expect, it } from 'vitest'
import { ENTITES_DEPART, entitesParOutil, INDICES_DEPART, marqueSuivante } from './carnetChasse'

describe('marqueSuivante', () => {
  it('un toucher entoure, le suivant barre, le troisième efface', () => {
    expect(marqueSuivante(null)).toBe('entoure')
    expect(marqueSuivante('entoure')).toBe('barre')
    expect(marqueSuivante('barre')).toBeNull()
  })
})

describe('listes de départ', () => {
  it('les 8 indices et les 18 entités du livre, dans leur ordre', () => {
    expect(INDICES_DEPART).toHaveLength(8)
    expect(ENTITES_DEPART).toHaveLength(18)
    expect(INDICES_DEPART[0]).toBe('EMF élevé')
    expect(INDICES_DEPART.at(-1)).toBe('Planche Ouija')
    expect(INDICES_DEPART).not.toContain('Polaroïd / miroir')
    expect(INDICES_DEPART).not.toContain('Objets manipulés ou lancés')
    expect(INDICES_DEPART).not.toContain('Détecteur de mouvement')
    expect(ENTITES_DEPART[0]).toBe('Fantôme')
    expect(ENTITES_DEPART.at(-1)).toBe('Démon')
  })

  it('aucun doublon', () => {
    expect(new Set(INDICES_DEPART).size).toBe(INDICES_DEPART.length)
    expect(new Set(ENTITES_DEPART).size).toBe(ENTITES_DEPART.length)
  })
})

describe('entitesParOutil', () => {
  it('une entité choisie va sur les outils de ses indices, une seule fois', () => {
    const els = [
      { id: 1, genre: 'indice' as const, nom: 'EMF élevé' },
      { id: 2, genre: 'indice' as const, nom: 'Spirit Box' },
      { id: 3, genre: 'indice' as const, nom: 'Empreintes UV' },
      { id: 10, genre: 'entite' as const, nom: 'Banshee' },
      { id: 11, genre: 'entite' as const, nom: 'Démon' },
      { id: 12, genre: 'entite' as const, nom: 'Oni' }
    ]
    const r = entitesParOutil(els, {
      outils: [
        { indiceId: 1, outil: 'emf' },
        { indiceId: 2, outil: 'spirit' }
      ],
      liens: [
        { entiteId: 10, indiceId: 2 },
        { entiteId: 10, indiceId: 3 },
        { entiteId: 11, indiceId: 1 },
        { entiteId: 11, indiceId: 2 },
        { entiteId: 12, indiceId: 1 }
      ],
      choisies: [10, 11],
      comportements: []
    })
    expect(r.spirit.map((e) => e.nom)).toEqual(['Banshee', 'Démon'])
    expect(r.emf.map((e) => e.nom)).toEqual(['Démon'])
    expect(r.tarot).toEqual([])
  })
})
