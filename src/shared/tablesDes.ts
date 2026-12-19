/**
 * Les tables de dés du MJ : ce qu'on lance au Paravent pour décider de ce qui
 * arrive. Une séance range ses tables en groupes ; une table a son dé et ses
 * lignes, chacune couvrant une plage du dé. Les effets sont du texte que le MJ
 * applique lui-même ; leur type (configuré par la campagne) ne donne que la
 * couleur, le nom devant et la légende.
 */

export const FACES_TABLE = [4, 6, 8, 10, 12, 20, 100] as const

export type CouleurEffet = 'rouge' | 'ambre' | 'vert' | 'bleu' | 'violet' | 'gris'

export const COULEURS_EFFET: { id: CouleurEffet; nom: string }[] = [
  { id: 'rouge', nom: 'Rouge' },
  { id: 'ambre', nom: 'Ambre' },
  { id: 'vert', nom: 'Vert' },
  { id: 'bleu', nom: 'Bleu' },
  { id: 'violet', nom: 'Violet' },
  { id: 'gris', nom: 'Gris' }
]

export interface TypeEffet {
  id: number
  ord: number
  nom: string
  couleur: CouleurEffet
  /** Le nom s'écrit devant le texte : « Choc · Moyen −5 ». */
  prefixe: boolean
  /** Ce que dit la légende du Paravent. */
  explication: string
}

export interface EffetLigne {
  /** Null, ou un type qui n'existe plus : l'effet est « sans type ». */
  typeId: number | null
  texte: string
}

export interface LigneTable {
  de: number
  a: number
  titre: string
  description: string
  effets: EffetLigne[]
}

export interface GroupeDes {
  id: number
  sessionId: number
  ord: number
  nom: string
}

export interface TableDes {
  id: number
  sessionId: number
  groupeId: number
  ord: number
  nom: string
  note: string
  faces: number
  lignes: LigneTable[]
  /** Les lignes déjà sorties (leur `de`), pour « Pas deux fois le même ». */
  sortis: number[]
}

export interface ContenuDes {
  groupes: GroupeDes[]
  tables: TableDes[]
}

export interface TirageDes {
  id: number
  sessionId: number
  tableId: number | null
  tableNom: string
  n: number
  titre: string
  at: string
}

export interface ResultatTirage {
  n: number
  ligne: LigneTable | null
  tirage: TirageDes
  table: TableDes
}

export function ligneDe(lignes: LigneTable[], n: number): LigneTable | null {
  return lignes.find((l) => n >= l.de && n <= l.a) ?? null
}

/**
 * Un jet du dé de la table. Sans répétition, on tire parmi les chiffres dont
 * la ligne n'est pas encore sortie (ou qu'aucune ligne ne couvre) : la
 * dernière ligne restante sort à coup sûr. Quand toutes les lignes à portée
 * du dé sont sorties, le compte repart de zéro.
 */
export function tirer(
  t: Pick<TableDes, 'faces' | 'lignes' | 'sortis'>,
  sansRepetition: boolean,
  rand: () => number = Math.random
): { n: number; ligne: LigneTable | null; sortis: number[] } {
  if (!sansRepetition) {
    const n = 1 + Math.floor(rand() * t.faces)
    return { n, ligne: ligneDe(t.lignes, n), sortis: t.sortis }
  }
  const aPortee = t.lignes.filter((l) => l.de <= t.faces && l.a >= 1)
  let sortis = aPortee.length > 0 && aPortee.every((l) => t.sortis.includes(l.de)) ? [] : [...t.sortis]
  const libres: number[] = []
  for (let n = 1; n <= t.faces; n++) {
    const l = ligneDe(t.lignes, n)
    if (!l || !sortis.includes(l.de)) libres.push(n)
  }
  const n = libres.length ? libres[Math.floor(rand() * libres.length)] : 1 + Math.floor(rand() * t.faces)
  const ligne = ligneDe(t.lignes, n)
  if (ligne && !sortis.includes(ligne.de)) sortis = [...sortis, ligne.de]
  return { n, ligne, sortis }
}

/** Ce qui cloche dans les plages : chiffres sans ligne, en double, au-delà du dé. */
export function controlerPlages(
  faces: number,
  lignes: LigneTable[]
): { manquants: number[]; chevauches: number[]; horsDe: number[] } {
  const compte = new Map<number, number>()
  const horsDe = new Set<number>()
  for (const l of lignes)
    for (let n = l.de; n <= l.a; n++) {
      if (n < 1 || n > faces) horsDe.add(n)
      else compte.set(n, (compte.get(n) ?? 0) + 1)
    }
  const manquants: number[] = []
  const chevauches: number[] = []
  for (let n = 1; n <= faces; n++) {
    const c = compte.get(n) ?? 0
    if (c === 0) manquants.push(n)
    else if (c > 1) chevauches.push(n)
  }
  return { manquants, chevauches, horsDe: [...horsDe].sort((a, b) => a - b) }
}

export function effetAffiche(
  e: EffetLigne,
  types: TypeEffet[]
): { texte: string; couleur: CouleurEffet | null; prefixe: string | null } {
  const t = e.typeId == null ? undefined : types.find((x) => x.id === e.typeId)
  if (!t) return { texte: e.texte, couleur: null, prefixe: null }
  return { texte: e.texte, couleur: t.couleur, prefixe: t.prefixe ? t.nom : null }
}

/** La note d'une table : une ligne vide sépare deux paragraphes, `**…**` met en gras. */
export function noteEnParagraphes(note: string): { gras: boolean; texte: string }[][] {
  return note
    .split(/\n\s*\n/)
    .map((p) => p.replace(/^\n+|\n+$/g, ''))
    .filter((p) => p.length > 0)
    .map((p) => {
      const morceaux: { gras: boolean; texte: string }[] = []
      const re = /\*\*(.+?)\*\*/gs
      let i = 0
      for (let m = re.exec(p); m; m = re.exec(p)) {
        if (m.index > i) morceaux.push({ gras: false, texte: p.slice(i, m.index) })
        morceaux.push({ gras: true, texte: m[1] })
        i = m.index + m[0].length
      }
      if (i < p.length) morceaux.push({ gras: false, texte: p.slice(i) })
      return morceaux
    })
}
