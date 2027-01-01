import { describe, expect, it } from 'vitest'
import { ajouterPause, depuisQuandInactif, type Evenement, type Geste } from './horloge'

const le = (jour: number, h: number, m: number, s = 0): number => new Date(2026, 10, jour, h, m, s).getTime()
const ev = (t: Geste, at: number): Evenement => ({ t, at })

describe('ajouter une pause oubliée', () => {
  const finie = [ev('debut', le(7, 19, 0)), ev('fin', le(7, 23, 30))]

  it('se glisse dans une séance finie', () => {
    expect(ajouterPause(finie, '20:15', '21:00', le(9, 10, 0))).toEqual([
      finie[0],
      ev('pause', le(7, 20, 15)),
      ev('reprise', le(7, 21, 0)),
      finie[1]
    ])
  })

  it('vaut aussi séance en cours, mais pas dans le futur', () => {
    const enCours = [finie[0]]
    expect(ajouterPause(enCours, '20:15', '21:00', le(7, 21, 5))).toHaveLength(3)
    expect(ajouterPause(enCours, '20:15', '21:00', le(7, 20, 50))).toBeNull()
  })

  it('passe minuit, avant, à cheval ou après', () => {
    const tard = [ev('debut', le(7, 21, 0)), ev('fin', le(8, 2, 0))]
    const heures = (de: string, a: string): number[] | undefined =>
      ajouterPause(tard, de, a, le(9, 0, 0))?.slice(1, 3).map((e) => e.at)
    expect(heures('22:00', '22:30')).toEqual([le(7, 22, 0), le(7, 22, 30)])
    expect(heures('23:45', '00:15')).toEqual([le(7, 23, 45), le(8, 0, 15)])
    expect(heures('00:30', '01:00')).toEqual([le(8, 0, 30), le(8, 1, 0)])
  })

  it('refuse hors séance, sur une autre pause, ou sans durée', () => {
    const avecPause = ajouterPause(finie, '20:15', '21:00', le(9, 0, 0))!
    expect(ajouterPause(finie, '18:00', '18:30', le(9, 0, 0))).toBeNull()
    expect(ajouterPause(finie, '23:00', '23:45', le(9, 0, 0))).toBeNull()
    expect(ajouterPause(avecPause, '20:45', '21:15', le(9, 0, 0))).toBeNull()
    expect(ajouterPause(finie, '20:15', '20:15', le(9, 0, 0))).toBeNull()
    expect(ajouterPause(finie, '', '21:00', le(9, 0, 0))).toBeNull()
    expect(ajouterPause([], '20:15', '21:00', le(9, 0, 0))).toBeNull()
  })

  it('une deuxième pause prend sa place dans l’ordre', () => {
    const une = ajouterPause(finie, '20:15', '21:00', le(9, 0, 0))!
    const deux = ajouterPause(une, '22:00', '22:10', le(9, 0, 0))!
    expect(deux.map((e) => e.t)).toEqual(['debut', 'pause', 'reprise', 'pause', 'reprise', 'fin'])
    expect(deux.map((e) => e.at)).toEqual([...deux.map((e) => e.at)].sort((x, y) => x - y))
  })

  it('la minute du départ compte : 19:00 pour un début à 19:00:30', () => {
    const r = ajouterPause([ev('debut', le(7, 19, 0, 30)), finie[1]], '19:00', '19:10', le(9, 0, 0))
    expect(r?.[1]).toEqual(ev('pause', le(7, 19, 0, 30)))
  })
})

describe('proposer la pause quand plus rien ne bouge', () => {
  const debut = ev('debut', le(7, 19, 0))
  const a21h = le(7, 21, 0)

  it('se tait sous cinq minutes, puis donne l’heure du dernier geste', () => {
    expect(depuisQuandInactif([debut], 299, a21h)).toBeNull()
    expect(depuisQuandInactif([debut], 300, a21h)).toBe(le(7, 20, 55))
    expect(depuisQuandInactif([debut], 3600, a21h)).toBe(le(7, 20, 0))
  })

  it('ne dit rien avant la séance, en pause ou finie', () => {
    expect(depuisQuandInactif([], 3600, a21h)).toBeNull()
    expect(depuisQuandInactif([debut, ev('pause', le(7, 19, 30))], 3600, a21h)).toBeNull()
    expect(depuisQuandInactif([debut, ev('fin', le(7, 19, 30))], 3600, a21h)).toBeNull()
  })

  it('ne remonte jamais avant la dernière reprise', () => {
    const repris = (m: number): Evenement[] => [debut, ev('pause', le(7, 20, 0)), ev('reprise', le(7, 20, m))]
    expect(depuisQuandInactif(repris(30), 7200, a21h)).toBe(le(7, 20, 30))
    expect(depuisQuandInactif(repris(57), 7200, a21h)).toBeNull()
  })
})
