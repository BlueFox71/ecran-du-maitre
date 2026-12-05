/**
 * Le rapport d'erreur qu'on colle dans une conversation avec Claude.
 *
 * Partout où l'application montre une erreur, un bouton « Copier l'erreur »
 * met dans le presse-papiers un petit texte brut : le message, où ça s'est
 * passé, la version, l'heure, puis le détail technique. Assez pour qu'on
 * corrige sans poser de question.
 */

/** Quelle page a rencontré l'erreur. */
export type Lieu = 'mj' | 'table' | 'telephone'

export const NOM_LIEU: Record<Lieu, string> = {
  mj: 'poste du MJ',
  table: 'écran de la table',
  telephone: 'téléphone'
}

/** Défini par Vite (voir electron.vite.config.ts) ; absent sous les tests. */
declare const __APP_VERSION__: string | undefined

export function versionApp(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'inconnue'
}

/** Le lieu d'après la page chargée : index.html, player.html ou mobile.html. */
export function lieuDeLaPage(chemin: string = window.location.pathname): Lieu {
  if (/mobile/i.test(chemin)) return 'telephone'
  if (/player/i.test(chemin)) return 'table'
  return 'mj'
}

export interface EntreeRapport {
  lieu: Lieu
  message: string
  /** Pile d'appels, fichier:ligne, pile des composants… tel quel. */
  detail?: string
  version?: string
  date?: Date
}

const deux = (n: number): string => String(n).padStart(2, '0')

/** « 2026-12-05 14:03:22 », à l'heure de la machine. */
export function dateLisible(d: Date): string {
  return (
    `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} ` +
    `${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())}`
  )
}

/** Le texte à coller. Fonction pure : tout vient de ses paramètres. */
export function construireRapport(e: EntreeRapport): string {
  const lignes = [
    'Erreur dans Écran du Maître',
    `Message : ${e.message.trim() || '(sans message)'}`,
    `Où : ${NOM_LIEU[e.lieu]}`,
    `Version : ${e.version ?? versionApp()}`,
    `Date : ${dateLisible(e.date ?? new Date())}`
  ]
  const detail = e.detail?.trim()
  if (detail) lignes.push('', 'Détail technique :', detail)
  return lignes.join('\n')
}

/** Le rapport d'une erreur de maintenant, sur la page courante. */
export function rapportPour(message: string, detail?: string, lieu: Lieu = lieuDeLaPage()): string {
  return construireRapport({ lieu, message, detail })
}

export function messageDe(err: unknown): string {
  if (err instanceof Error) return err.message || err.name
  if (typeof err === 'string') return err
  try {
    return JSON.stringify(err) ?? String(err)
  } catch {
    return String(err)
  }
}

export function detailDe(err: unknown): string | undefined {
  return err instanceof Error ? err.stack : undefined
}

/**
 * Copie un texte. `navigator.clipboard` n'existe qu'en contexte sûr (https ou
 * localhost) : la page du téléphone, servie en http sur le réseau local, n'y a
 * pas droit. On retombe alors sur une zone de texte cachée et `execCommand`.
 */
export async function copierTexte(texte: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texte)
      return true
    }
  } catch {
    /* refusé : on essaie l'autre voie */
  }
  const zone = document.createElement('textarea')
  zone.value = texte
  zone.setAttribute('readonly', '')
  zone.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;'
  document.body.appendChild(zone)
  const focus = document.activeElement as HTMLElement | null
  try {
    zone.select()
    zone.setSelectionRange(0, texte.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    zone.remove()
    focus?.focus?.()
  }
}
