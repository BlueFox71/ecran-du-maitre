// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// import { describe, expect, it } from 'vitest'
// import { AVANCE_ESSAI_MS, ESSAI_MS, phaseNouvelAn } from './nouvelAn'

// const reglage = {
  // on: true,
  // essai: null,
  // ferme: null,
  // photos: [] as string[][],
  // musiques: { decompte: null, minuit: null, apres: null },
  // finMinuit: null as { cible: number; a: number } | null
// }
// const le = (mois: number, jour: number, h: number, m: number, s = 0, ms = 0): number =>
  // new Date(2026, mois, jour, h, m, s, ms).getTime()
// const minuit = new Date(2027, 0, 1).getTime()

// describe('le décompte du Nouvel An', () => {
  // it('ne se passe rien un autre soir', () => {
    // expect(phaseNouvelAn(reglage, le(11, 30, 23, 59, 50)).phase).toBe('rien')
    // expect(phaseNouvelAn(reglage, le(5, 12, 23, 59, 50)).phase).toBe('rien')
  // })

  // it('ne se passe rien le 31 avant 23:55', () => {
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 54, 59)).phase).toBe('rien')
  // })

  // it('met l’horloge en avant à partir de 23:55', () => {
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 55, 0)).phase).toBe('avance')
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 59, 29, 999)).phase).toBe('avance')
  // })

  // it('décompte de 30 à 1 dans les trente dernières secondes', () => {
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 59, 30))).toMatchObject({ phase: 'decompte', reste: 30 })
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 59, 30, 1))).toMatchObject({ phase: 'decompte', reste: 30 })
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 59, 58, 500))).toMatchObject({ phase: 'decompte', reste: 2 })
    // expect(phaseNouvelAn(reglage, le(11, 31, 23, 59, 59, 999))).toMatchObject({ phase: 'decompte', reste: 1 })
  // })

  // it('souhaite la bonne année à minuit, jusqu’à ce que le MJ ferme', () => {
    // expect(phaseNouvelAn(reglage, minuit)).toMatchObject({ phase: 'bonneAnnee', cible: minuit })
    // expect(phaseNouvelAn(reglage, minuit + 60_000).phase).toBe('bonneAnnee')
    // expect(phaseNouvelAn(reglage, minuit + 3 * 3_600_000).phase).toBe('bonneAnnee')
    // expect(phaseNouvelAn({ ...reglage, ferme: minuit }, minuit + 60_000).phase).toBe('rien')
  // })

  // it('sait quand vient la suite : à la fin de la musique de minuit', () => {
    // const avecMusique = { ...reglage, musiques: { decompte: null, minuit: 'm', apres: null } }
    // expect(phaseNouvelAn(avecMusique, minuit)).toMatchObject({ phase: 'bonneAnnee', suite: null })
    // expect(phaseNouvelAn({ ...avecMusique, finMinuit: { cible: minuit, a: minuit + 57_000 } }, minuit)).toMatchObject({
      // suite: minuit + 57_000
    // })
    // /* Une fin dite pour un autre minuit (un essai) ne compte pas. */
    // expect(phaseNouvelAn({ ...avecMusique, finMinuit: { cible: 1, a: 2 } }, minuit)).toMatchObject({ suite: null })
    // /* Sans musique, une minute. */
    // expect(phaseNouvelAn(reglage, minuit)).toMatchObject({ suite: minuit + 60_000 })
  // })

  // it('le 2 janvier, plus rien', () => {
    // expect(phaseNouvelAn(reglage, le(0, 2, 0, 0)).phase).toBe('rien')
  // })

  // it('se tait si la case est décochée', () => {
    // expect(phaseNouvelAn({ ...reglage, on: false }, le(11, 31, 23, 59, 50)).phase).toBe('rien')
  // })

  // it('laisse le MJ fermer la bonne année', () => {
    // expect(phaseNouvelAn({ ...reglage, ferme: minuit }, minuit + 5_000).phase).toBe('rien')
  // })

  // it('joue l’essai en accéléré, même un autre jour et case décochée', () => {
    // const t0 = le(5, 12, 15, 0)
    // const essai = { ...reglage, on: false, essai: t0 + ESSAI_MS }
    // expect(phaseNouvelAn(essai, t0).phase).toBe('avance')
    // expect(phaseNouvelAn(essai, t0 + AVANCE_ESSAI_MS)).toMatchObject({ phase: 'decompte', reste: 30 })
    // expect(phaseNouvelAn(essai, t0 + ESSAI_MS).phase).toBe('bonneAnnee')
    // expect(phaseNouvelAn(essai, t0 + ESSAI_MS + 60_000).phase).toBe('bonneAnnee')
    // expect(phaseNouvelAn({ ...essai, ferme: t0 + ESSAI_MS }, t0 + ESSAI_MS + 1).phase).toBe('rien')
  // })
// })

/* Vitest refuse un fichier sans test : celui-ci tient la place. */
import { describe, it } from 'vitest'
describe.skip('le décompte du Nouvel An (en commentaire)', () => {
  it('à rétablir avec le décompte', () => undefined)
})
