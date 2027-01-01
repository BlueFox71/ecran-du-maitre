/** Les gestes de l'horloge de séance, et leur heure (`HorlogeSeance.tsx`). */
export type Geste = 'debut' | 'pause' | 'reprise' | 'fin'
export interface Evenement {
  t: Geste
  at: number
}

/** L'heure `hhmm` posée le jour de `jour`, décalée de `plus` jours. */
function leJour(jour: number, hhmm: string, plus = 0): number {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(jour)
  d.setDate(d.getDate() + plus)
  d.setHours(h, m, 0, 0)
  return d.getTime()
}

/**
 * Ajouter après coup une pause qu'on a oublié de cliquer, de `de` à `a`
 * (« 20:15 », « 21:00 »). Elle doit tenir dans un temps joué : entre un départ
 * (début, reprise) et l'arrêt qui le suit, ou maintenant. Une heure de fin
 * plus petite que celle de début passe minuit. `null` si elle ne tient nulle
 * part : hors de la séance, ou à cheval sur une autre pause.
 */
export function ajouterPause(evs: Evenement[], de: string, a: string, maintenant: number): Evenement[] | null {
  if (!/^\d\d:\d\d$/.test(de) || !/^\d\d:\d\d$/.test(a) || de === a) return null
  /* Du plus récent au plus ancien : une séance de plus d'un jour a deux « 20:15 ». */
  for (let i = evs.length - 1; i >= 0; i--) {
    if (evs[i].t !== 'debut' && evs[i].t !== 'reprise') continue
    const bas = evs[i].at
    const haut = evs[i + 1]?.at ?? maintenant
    /* On saisit à la minute : 20:15 vaut pour un départ à 20:15:30. */
    const basMinute = new Date(bas).setSeconds(0, 0)
    for (let jour = 0; leJour(haut, de, -jour) >= basMinute; jour++) {
      const debut = leJour(haut, de, -jour)
      const fin = leJour(debut, a, a < de ? 1 : 0)
      if (fin > haut) continue
      const pause: Evenement[] = [
        { t: 'pause', at: Math.max(bas, debut) },
        { t: 'reprise', at: fin }
      ]
      return [...evs.slice(0, i + 1), ...pause, ...evs.slice(i + 1)]
    }
  }
  return null
}

/** Au bout de combien de temps sans toucher au PC on propose la pause. */
export const SEUIL_INACTIF_S = 5 * 60

/**
 * Depuis quand plus personne ne touche au PC, s'il y a assez longtemps pour
 * proposer la pause ; `null` sinon. Jamais avant le dernier geste de
 * l'horloge : une pause ne commence pas avant la séance.
 */
export function depuisQuandInactif(evs: Evenement[], inactifS: number, maintenant: number): number | null {
  const dernier = evs[evs.length - 1]
  if (!dernier || (dernier.t !== 'debut' && dernier.t !== 'reprise')) return null
  if (!(inactifS >= SEUIL_INACTIF_S)) return null
  const depuis = Math.max(dernier.at, maintenant - inactifS * 1000)
  return maintenant - depuis >= SEUIL_INACTIF_S * 1000 ? depuis : null
}
