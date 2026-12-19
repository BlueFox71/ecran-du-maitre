import { expect, it } from 'vitest'
import { separerRate } from './competence'

it('sépare la ligne « Raté : » de l’effet', () => {
  expect(separerRate('Pose un cristal.\nRaté : le cristal reste terne.')).toEqual({
    effet: 'Pose un cristal.',
    rate: 'le cristal reste terne.'
  })
})

it('garde ce qui suit le raté dans l’effet', () => {
  expect(separerRate('Utilise-les.\nRaté : rien ne s’arrête.\nEn arme : 1D4 PV.')).toEqual({
    effet: 'Utilise-les.\nEn arme : 1D4 PV.',
    rate: 'rien ne s’arrête.'
  })
})

it('sans ligne « Raté », l’effet reste entier', () => {
  expect(separerRate('Colle 3 lames.')).toEqual({ effet: 'Colle 3 lames.', rate: null })
  expect(separerRate('')).toEqual({ effet: '', rate: null })
})

it('accepte « Echec », sans accent ni majuscule', () => {
  expect(separerRate('Observe.\nechec: il a l’air honnête.')).toEqual({ effet: 'Observe.', rate: 'il a l’air honnête.' })
})
