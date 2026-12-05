import { describe, expect, it } from 'vitest'
import { construireRapport, dateLisible, lieuDeLaPage, messageDe } from './copierErreur'

const date = new Date(2026, 11, 5, 9, 3, 7)

describe('construireRapport', () => {
  it('met en-tête, lieu, version et date, puis le détail', () => {
    const t = construireRapport({
      lieu: 'mj',
      message: 'Missed semicolon',
      detail: 'at app.css:12:3',
      version: '1.18.1',
      date
    })
    expect(t.split('\n')).toEqual([
      'Erreur dans Écran du Maître',
      'Message : Missed semicolon',
      'Où : poste du MJ',
      'Version : 1.18.1',
      'Date : 2026-12-05 09:03:07',
      '',
      'Détail technique :',
      'at app.css:12:3'
    ])
  })

  it('omet le détail quand il n’y en a pas', () => {
    const t = construireRapport({ lieu: 'telephone', message: 'Refusé.', version: '1', date })
    expect(t).not.toContain('Détail')
    expect(t).toContain('Où : téléphone')
  })

  it('nomme l’écran de la table et signale un message vide', () => {
    const t = construireRapport({ lieu: 'table', message: '  ', version: '1', date })
    expect(t).toContain('Où : écran de la table')
    expect(t).toContain('(sans message)')
  })
})

describe('petits outils', () => {
  it('formate la date sur deux chiffres', () => expect(dateLisible(date)).toBe('2026-12-05 09:03:07'))
  it('reconnaît la page', () => {
    expect(lieuDeLaPage('/mobile.html')).toBe('telephone')
    expect(lieuDeLaPage('/player.html')).toBe('table')
    expect(lieuDeLaPage('/index.html')).toBe('mj')
  })
  it('sort un message de tout ce qu’on peut jeter', () => {
    expect(messageDe(new Error('boum'))).toBe('boum')
    expect(messageDe('texte')).toBe('texte')
    expect(messageDe({ a: 1 })).toBe('{"a":1}')
  })
})
