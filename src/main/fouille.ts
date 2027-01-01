/**
 * « Fouiller le comptoir » : le joueur devant un meuble demande, le MJ tranche.
 *
 * Le meuble est un inventaire relié au plan (`aFouiller`). Tant qu'il n'est pas
 * ouvert, le téléphone n'en connaît que le nom — jamais s'il contient quelque
 * chose. Le oui du MJ l'ouvre : il devient un inventaire comme le camion, et
 * ceux qui sont à côté y prennent ce qu'ils veulent.
 *
 * Les demandes vivent en mémoire. Elles tombent quand le pion s'éloigne ; un
 * refus aussi, et l'on peut alors redemander en revenant.
 */
import * as chasse from './chasse'
import * as display from './display'
import * as chars from './db/repos/characters'
import * as objets from './db/repos/objets'
import * as players from './db/repos/players'
import { PORTEE_FOUILLE_M } from '@shared/chasse'
import type { DemandeFouille, Inventaire } from '@shared/types'

/** Un meuble à fouiller, tel que le téléphone de celui qui est devant le voit. */
export interface FouilleVue {
  id: number
  nom: string
  etat: 'possible' | 'attente' | 'refusee'
}

interface Demande {
  characterId: number
  inventaireId: number
  refusee: boolean
}
const demandes = new Map<string, Demande>()
const cle = (characterId: number, inventaireId: number): string => `${characterId}:${inventaireId}`

/** Une demande tient un peu plus loin qu'elle ne se propose : un pas de côté ne l'annule pas. */
const PORTEE_TENUE_M = PORTEE_FOUILLE_M * 1.4

const aFouiller = (): Inventaire[] =>
  objets.listInventaires().filter((i) => i.aFouiller && !i.ouvert && i.meubleId)

/** Le monde attend : écran figé, ou noir. */
const suspendu = (): boolean => {
  const d = display.getState()
  return d.frozen || d.slide?.type === 'black'
}

/** Les meubles à fouiller près de ce personnage, le plus proche d'abord, et à combien de mètres. */
function devant(characterId: number, ctx?: chasse.ContexteChasse): { i: Inventaire; d: number }[] {
  const meubles = aFouiller()
  if (!meubles.length) return []
  const c = ctx ?? chasse.contexte()
  /* Son pion doit être sur le plan que la table a sous les yeux. */
  const ici = display.getState().placeId
  if (ici == null || !c.pions.some((p) => p.characterId === characterId && p.placeId === ici && !p.cache)) return []
  return meubles
    .map((i) => ({ i, d: chasse.distanceDuMeuble(characterId, i.meubleId!, c) }))
    .filter((x): x is { i: Inventaire; d: number } => x.d != null && x.d <= PORTEE_TENUE_M)
    .sort((a, b) => a.d - b.d)
}

/** Ce que son téléphone lui propose de fouiller. */
export function pour(characterId: number): FouilleVue[] {
  if (suspendu()) return []
  return devant(characterId)
    .flatMap(({ i, d }): FouilleVue[] => {
      const x = demandes.get(cle(characterId, i.id))
      if (!x && d > PORTEE_FOUILLE_M) return []
      return [{ id: i.id, nom: i.nom, etat: !x ? 'possible' : x.refusee ? 'refusee' : 'attente' }]
    })
    .slice(0, 3)
}

/** Le joueur demande. `null` : le MJ est prévenu ; sinon la raison, à lui montrer. */
export function demander(characterId: number, inventaireId: number): string | null {
  if (!devant(characterId).some(({ i }) => i.id === inventaireId))
    return 'Ton pion n’est plus devant ce meuble.'
  const k = cle(characterId, inventaireId)
  if (!demandes.has(k)) demandes.set(k, { characterId, inventaireId, refusee: false })
  return null
}

/**
 * La réponse du MJ. Oui : le meuble s'ouvre, pour lui et pour ceux qui sont à
 * côté. Rend le nom du meuble ouvert, ou `null` si rien n'a changé de mains.
 */
export function repondre(characterId: number, inventaireId: number, oui: boolean): string | null {
  const d = demandes.get(cle(characterId, inventaireId))
  if (!d) return null
  if (!oui) {
    d.refusee = true
    return null
  }
  const inv = aFouiller().find((i) => i.id === inventaireId)
  for (const [k, x] of demandes) if (x.inventaireId === inventaireId) demandes.delete(k)
  if (!inv) return null
  objets.updateInventaire(inventaireId, { ouvert: true, aFouiller: true })
  objets.noter(inventaireId, `${chars.getCharacter(characterId)?.name ?? '?'} l’a fouillé`)
  return inv.nom
}

/** Les demandes qui n'ont plus d'objet tombent : pion parti, meuble ouvert ou supprimé. */
export function revoir(): void {
  if (!demandes.size || suspendu()) return
  const ctx = chasse.contexte()
  const restent = new Map<number, Set<number>>()
  for (const [k, d] of demandes) {
    let ids = restent.get(d.characterId)
    if (!ids) {
      ids = new Set(devant(d.characterId, ctx).map(({ i }) => i.id))
      restent.set(d.characterId, ids)
    }
    if (!ids.has(d.inventaireId)) demandes.delete(k)
  }
}

/** Ce que le MJ doit trancher, avec ce que le meuble contient. */
export function enAttente(): DemandeFouille[] {
  const attente = [...demandes.values()].filter((d) => !d.refusee)
  if (!attente.length) return []
  const meubles = new Map(aFouiller().map((i) => [i.id, i]))
  const joueurs = players.listPlayers()
  return attente.flatMap((d) => {
    const inv = meubles.get(d.inventaireId)
    if (!inv) return []
    return [
      {
        characterId: d.characterId,
        nom: chars.getCharacter(d.characterId)?.name ?? '?',
        couleur: joueurs.find((p) => p.characterId === d.characterId)?.color ?? null,
        inventaireId: inv.id,
        meuble: inv.nom,
        contenu: objets.contenuInventaire(inv.id).map((o) => (o.qte > 1 ? `${o.nom} ×${o.qte}` : o.nom))
      }
    ]
  })
}

/** Une autre campagne : les numéros ne valent plus rien. */
export function oublier(): void {
  demandes.clear()
}
