/**
 * Ce que l'enregistrement d'une construction change au calque d'un lieu.
 *
 * Les traits tirés de la construction portent un `constructionId` ; on les apparie par
 * lui plutôt que de tout effacer et tout recréer. C'est ce qui garde l'état
 * de partie : une porte ouverte en séance, verrouillée par le MJ, nommée
 * « Porte de la cave », reste la même ligne — seuls sa place et sa largeur
 * suivent la construction. Les traits faits main (`constructionId` nul), eux,
 * n'entrent jamais dans le plan : un rideau tracé dans l'éditeur survit à
 * tous les réenregistrements.
 */
import type { CalqueDerive, MurDerive, OuvertureDerivee } from './construction'
import type { Mur, Ouverture } from './types'

export interface PlanSynchro {
  murs: { ajouter: MurDerive[]; modifier: { id: number; d: MurDerive }[]; retirer: number[] }
  ouvertures: {
    ajouter: OuvertureDerivee[]
    modifier: { id: number; d: OuvertureDerivee }[]
    retirer: number[]
  }
}

function apparier<D extends { constructionId: string }, L extends { id: number; constructionId?: string | null }>(
  voulus: D[],
  lignes: L[]
): { ajouter: D[]; modifier: { id: number; d: D }[]; retirer: number[] } {
  const parConstruction = new Map<string, L>()
  for (const l of lignes) if (l.constructionId) parConstruction.set(l.constructionId, l)
  const ajouter: D[] = []
  const modifier: { id: number; d: D }[] = []
  const vus = new Set<string>()
  for (const d of voulus) {
    vus.add(d.constructionId)
    const l = parConstruction.get(d.constructionId)
    if (l) modifier.push({ id: l.id, d })
    else ajouter.push(d)
  }
  const retirer = lignes.filter((l) => l.constructionId && !vus.has(l.constructionId)).map((l) => l.id)
  return { ajouter, modifier, retirer }
}

export function planDeSynchro(derive: CalqueDerive, murs: Mur[], ouvertures: Ouverture[]): PlanSynchro {
  return {
    murs: apparier(derive.murs, murs),
    ouvertures: apparier(derive.ouvertures, ouvertures)
  }
}

/* ---------------- le verrou, hors de la construction ---------------- */

/** Un mur de la construction ne se modifie que dans la construction : il serait réécrit au prochain enregistrement. */
export function murVerrouille(m: Mur): boolean {
  return !!m.constructionId
}

/** Ce qu'on peut changer d'une porte de la construction ailleurs que dans la construction : son état de partie, son nom. */
const ETAT_DE_PARTIE = new Set(['ouverte', 'verrouillee', 'nom'])

export function modifOuvertureAutorisee(o: Ouverture, patch: Record<string, unknown>): boolean {
  return !o.constructionId || Object.keys(patch).every((k) => ETAT_DE_PARTIE.has(k))
}
