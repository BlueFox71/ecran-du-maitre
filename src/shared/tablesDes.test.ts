import { describe, expect, it } from 'vitest'
import {
  controlerPlages,
  effetAffiche,
  ligneDe,
  noteEnParagraphes,
  tirer,
  type LigneTable,
  type TypeEffet
} from './tablesDes'

const L = (de: number, a: number, titre = `L${de}`): LigneTable => ({ de, a, titre, description: '', effets: [] })

describe('ligneDe', () => {
  it('trouve la ligne dont la plage couvre le chiffre', () => {
    const lignes = [L(1, 2), L(3, 3)]
    expect(ligneDe(lignes, 2)).toBe(lignes[0])
    expect(ligneDe(lignes, 3)).toBe(lignes[1])
    expect(ligneDe(lignes, 4)).toBeNull()
  })
})

describe('tirer', () => {
  const d20 = { faces: 20, lignes: [L(1, 10), L(11, 20)], sortis: [] as number[] }

  it('va de 1 à la valeur du dé', () => {
    expect(tirer(d20, false, () => 0).n).toBe(1)
    expect(tirer(d20, false, () => 0.999).n).toBe(20)
  })

  it('ne tire que parmi les lignes pas encore sorties, sans répétition', () => {
    const r = tirer({ ...d20, sortis: [1] }, true, () => 0)
    expect(r.n).toBe(11)
    expect(r.ligne?.de).toBe(11)
    expect(r.sortis).toEqual([1, 11])
  })

  it('repart de zéro quand toutes les lignes sont sorties', () => {
    const r = tirer({ ...d20, sortis: [1, 11] }, true, () => 0)
    expect(r.sortis).toEqual([1])
  })

  it('repart de zéro quand les lignes à portée du dé sont toutes sorties', () => {
    const r = tirer({ faces: 6, lignes: [L(1, 3), L(4, 6), L(7, 20)], sortis: [1, 4] }, true, () => 0)
    expect(r.n).toBe(1)
    expect(r.sortis).toEqual([1])
  })

  it('trouve à coup sûr la dernière ligne restante, même étroite', () => {
    const lignes = [L(1, 99), L(100, 100)]
    const r = tirer({ faces: 100, lignes, sortis: [1] }, true, () => 0.3)
    expect(r.n).toBe(100)
  })

  it('ne boucle pas sur une table vide', () => {
    const r = tirer({ faces: 6, lignes: [], sortis: [] }, true, () => 0.5)
    expect(r.n).toBeGreaterThanOrEqual(1)
    expect(r.n).toBeLessThanOrEqual(6)
    expect(r.ligne).toBeNull()
    expect(r.sortis).toEqual([])
  })

  it('finit même quand le chiffre tombe toujours hors des lignes', () => {
    const r = tirer({ faces: 20, lignes: [L(1, 5)], sortis: [] }, true, () => 0.9)
    expect(r.n).toBe(19)
    expect(r.ligne).toBeNull()
  })
})

describe('controlerPlages', () => {
  it('signale les trous, les doublons et ce qui dépasse le dé', () => {
    expect(controlerPlages(6, [L(1, 3), L(3, 4), L(8, 8)])).toEqual({
      manquants: [5, 6],
      chevauches: [3],
      horsDe: [8]
    })
  })
})

describe('effetAffiche', () => {
  const types: TypeEffet[] = [
    { id: 1, ord: 0, nom: 'Choc', couleur: 'rouge', prefixe: true, explication: '' },
    { id: 2, ord: 1, nom: 'Bonus', couleur: 'vert', prefixe: false, explication: '' }
  ]
  it('met le nom devant quand le type le veut', () => {
    expect(effetAffiche({ typeId: 1, texte: 'Moyen −5' }, types)).toEqual({
      texte: 'Moyen −5',
      couleur: 'rouge',
      prefixe: 'Choc'
    })
    expect(effetAffiche({ typeId: 2, texte: 'Guide' }, types).prefixe).toBeNull()
  })
  it('un type inconnu ou absent donne un effet sans type', () => {
    expect(effetAffiche({ typeId: 99, texte: 'x' }, types)).toEqual({ texte: 'x', couleur: null, prefixe: null })
    expect(effetAffiche({ typeId: null, texte: 'x' }, types)).toEqual({ texte: 'x', couleur: null, prefixe: null })
  })
})

describe('noteEnParagraphes', () => {
  it('lit le gras et les paragraphes', () => {
    expect(noteEnParagraphes('**Les chats.** Rien de fort\n\nSuite')).toEqual([
      [
        { gras: true, texte: 'Les chats.' },
        { gras: false, texte: ' Rien de fort' }
      ],
      [{ gras: false, texte: 'Suite' }]
    ])
  })
  it('un ** sans fermeture reste du texte', () => {
    expect(noteEnParagraphes('a **b')).toEqual([[{ gras: false, texte: 'a **b' }]])
  })
})
