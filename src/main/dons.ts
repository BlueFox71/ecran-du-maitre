/**
 * Un joueur tend un objet à un autre, à côté de lui.
 *
 * Rien ne change de main tant que l'autre n'a pas dit oui : l'offre attend
 * ici, en mémoire, et l'objet reste à celui qui le tend. Elle tombe d'elle-même
 * s'il s'en défait, ou si les deux pions s'éloignent.
 */
import * as chasse from './chasse'
import * as objets from './db/repos/objets'
import { refusSac } from '@shared/sac'

export interface Don {
  id: number
  /** Les deux personnages : celui qui tend, celui à qui on tend. */
  de: number
  a: number
  placementId: number
}

/** Ce qu'il est advenu d'une offre : dit un moment à celui qui l'a faite. */
export interface IssueDon {
  id: number
  oui: boolean
  a: number
  nom: string
  quand: number
}

const DIT_MS = 10_000
let suite = 0
const offres = new Map<number, Don>()
/** La dernière réponse reçue par chacun de ceux qui ont tendu quelque chose. */
const issues = new Map<number, IssueDon>()

/** L'objet et la distance permettent-ils encore ce don ? `null` : oui. */
function empeche(d: Omit<Don, 'id'>): string | null {
  if (objets.exemplaire(d.placementId)?.port !== 'pj' || objets.porteurDe(d.placementId) !== d.de)
    return 'Cet objet n’est plus disponible.'
  if (!chasse.voisinsDe(d.de).includes(d.a)) return 'Vous êtes trop loin l’un de l’autre.'
  return null
}

/** Les offres qui tiennent toujours ; les autres sont oubliées. */
export function enCours(): Don[] {
  for (const d of offres.values()) if (empeche(d)) offres.delete(d.id)
  return [...offres.values()]
}

/** Tendre l'objet. Un même objet ne se tend qu'à une personne : la nouvelle offre remplace l'autre. */
export function proposer(de: number, a: number, placementId: number): string | null {
  const non = empeche({ de, a, placementId })
  if (non) return non
  const plein = objets.empecheDeDonner(placementId, a)
  if (plein) {
    const dit = refusSac(plein)
    if (dit === null) throw plein
    return dit
  }
  for (const d of offres.values()) if (d.placementId === placementId) offres.delete(d.id)
  const id = ++suite
  offres.set(id, { id, de, a, placementId })
  return null
}

/** Celui qui tendait l'objet se ravise. */
export function annuler(id: number, de: number): void {
  if (offres.get(id)?.de === de) offres.delete(id)
}

/**
 * La réponse de celui à qui on le tend. Oui : un exemplaire passe dans ses
 * poches. Poches pleines, l'offre reste — il peut encore dire non.
 */
export function repondre(id: number, a: number, oui: boolean): { erreur: string } | { don: Don; nom: string } {
  const d = offres.get(id)
  if (!d || d.a !== a) return { erreur: 'Cette offre n’est plus valable.' }
  const nom = objets.exemplaire(d.placementId)?.nom ?? 'l’objet'
  if (oui) {
    const non = empeche(d)
    if (non) {
      offres.delete(id)
      return { erreur: non }
    }
    try {
      objets.donner(d.placementId, { port: 'pj', characterId: a }, 1)
    } catch (e) {
      const dit = refusSac(e)
      if (dit === null) throw e
      return { erreur: dit }
    }
  }
  offres.delete(id)
  issues.set(d.de, { id, oui, a, nom, quand: Date.now() })
  return { don: d, nom }
}

export function issueDe(de: number): IssueDon | null {
  const i = issues.get(de)
  return i && Date.now() - i.quand < DIT_MS ? i : null
}

/** Une autre campagne : les numéros ne valent plus rien. */
export function oublier(): void {
  offres.clear()
  issues.clear()
}
