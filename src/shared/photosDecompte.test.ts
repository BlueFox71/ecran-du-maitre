// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// import { describe, expect, it } from 'vitest'
// import { creneauDesPhotos, groupesDePhotos, musiquesDuDossier } from './photosDecompte'

// describe('groupesDePhotos', () => {
  // it('range par numéro, pas par ordre alphabétique', () => {
    // expect(groupesDePhotos(['10.jpg', '2.jpg', '1.jpg', '12.png'])).toEqual([
      // ['1.jpg'],
      // ['2.jpg'],
      // ['10.jpg'],
      // ['12.png']
    // ])
  // })

  // it('met ensemble les photos du même numéro', () => {
    // expect(groupesDePhotos(['9 (2).jpg', '8 (1).jpg', '9 (1).jpg', '8 (2).jpg'])).toEqual([
      // ['8 (1).jpg', '8 (2).jpg'],
      // ['9 (1).jpg', '9 (2).jpg']
    // ])
  // })

  // it('laisse de côté ce qui n’est pas une photo numérotée', () => {
    // expect(groupesDePhotos(['desktop.ini', 'Thumbs.db', 'fond.jpg', '3.JPG'])).toEqual([['3.JPG']])
  // })
// })

// describe('musiquesDuDossier', () => {
  // it('reconnaît les deux musiques par leur nom, accents ou pas', () => {
    // expect(
      // musiquesDuDossier(['1.jpg', 'musique décompte.mp3', 'Musique Minuit.MP3', 'musique après minuit.mp3'])
    // ).toEqual({
      // decompte: 'musique décompte.mp3',
      // minuit: 'Musique Minuit.MP3',
      // apres: 'musique après minuit.mp3'
    // })
  // })

  // it('sans musique, rien ne joue', () => {
    // expect(musiquesDuDossier(['1.jpg', 'musique minuit.txt'])).toEqual({ decompte: null, minuit: null, apres: null })
  // })
// })

// describe('creneauDesPhotos', () => {
  // /* Trente secondes de décompte, treize groupes : 25 s de photos. */
  // const creneau = (ecoule: number): ReturnType<typeof creneauDesPhotos> => creneauDesPhotos(13, 30_000, ecoule)

  // it('partage le temps avant les cinq dernières secondes', () => {
    // expect(creneau(0)).toEqual({ index: 0, dureeMs: 25_000 / 13 })
    // expect(creneau(25_000 - 1)?.index).toBe(12)
  // })

  // it('passe la fin des groupes pendant les secondes nues', () => {
    // expect(creneau(25_000)?.index).toBe(13)
    // expect(creneau(29_999)?.index).toBeGreaterThanOrEqual(13)
  // })

  // it('sans photos, rien', () => {
    // expect(creneauDesPhotos(0, 30_000, 1000)).toBeNull()
  // })
// })

/* Vitest refuse un fichier sans test : celui-ci tient la place. */
import { describe, it } from 'vitest'
describe.skip('les photos du décompte (en commentaire)', () => {
  it('à rétablir avec le décompte', () => undefined)
})
