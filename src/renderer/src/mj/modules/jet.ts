import { useEffect, useMemo, useState } from 'react'
import { templateOf, useStore } from '../store'
import type { StatSpec } from '@shared/types'
import { DE_SEUL, modificateur, nomDuJet, SANS_CARAC } from '@shared/jet'
import { bonusDuJet, sommeBonus, type LigneBonus } from '@shared/modifs'

/** Le dé des statistiques et de la saisie par défaut : le système se joue au d20. */
export const FACES = 20

/**
 * Le geste « noter un jet », détaché de sa mise en page.
 *
 * Il se pose deux fois dans l'application : en grand dans le module Jets de
 * dés, en petit sous le rail pour ne pas changer de page à chaque annonce.
 * Les deux formes partagent cette mécanique — mais chacune garde son propre
 * choix en cours, si bien qu'une saisie commencée dans le rail ne se fait pas
 * effacer par un passage sur le module.
 */
export function useSaisieJet(): {
  perso: ReturnType<typeof useStore.getState>['characters'][number] | null
  charId: number | null
  setCharId: (id: number) => void
  caracs: StatSpec[]
  caracKey: string
  setCaracKey: (k: string) => void
  carac: StatSpec | null
  /** Le jet ne se rapporte à aucune carac : le dé nu. */
  deSeul: boolean
  /** Sur quoi porte le jet, en bref : « FOR », ou « Dé seul ». */
  surQuoi: string
  valeurDe: (key: string) => number
  /** Ce que le jet ajoute au dé : le modificateur de la carac, plus ses bonus et malus. */
  bonusDe: (key: string) => number
  bonus: number
  /** Les bonus et malus du jet en cours, chacun avec sa raison. */
  lignes: LigneBonus[]
  /** Le dé du jet : 20 par défaut. En changer efface la valeur choisie. */
  faces: number
  setFaces: (f: number) => void
  valeur: number | null
  setValeur: (v: number | null) => void
  pret: boolean
  enregistrer: () => Promise<boolean>
} {
  const s = useStore()
  const [charId, setCharId] = useState<number | null>(null)
  const [caracKey, setCaracKey] = useState<string>('')
  const [valeur, setValeur] = useState<number | null>(null)
  const [faces, poserFaces] = useState(FACES)
  const setFaces = (f: number): void => {
    poserFaces(f)
    setValeur(null)
  }

  /** Le premier joueur présent tant qu'on n'a rien choisi, et jamais un disparu ni un PNJ. */
  useEffect(() => {
    const joueurs = joueursDuJet(s.characters)
    if (joueurs.length === 0) {
      if (charId !== null) setCharId(null)
      return
    }
    if (charId === null || !joueurs.some((c) => c.id === charId)) {
      setCharId(joueurs[0].id)
    }
  }, [s.characters, charId])

  const perso = s.characters.find((c) => c.id === charId) ?? null
  const tpl = templateOf(s, perso)

  /**
   * Ce à quoi le jet se rapporte : une caractéristique, ou rien (« Dé seul »).
   * Le système maison n'appuie pas les jets sur les compétences.
   */
  const caracs: StatSpec[] = useMemo(
    () => (tpl?.spec.stats ?? []).map((st) => ({ key: st.key, label: st.label, code: st.code })),
    [tpl]
  )

  const valeurDe = (key: string): number => perso?.data.stats[key] ?? 0
  const stats = tpl?.spec.stats ?? []
  const lignesDe = (key: string): LigneBonus[] =>
    perso ? bonusDuJet(perso.data.modifs, s.objets, perso.id, stats.find((x) => x.key === key) ?? null) : []
  const bonusDe = (key: string): number =>
    modificateur(perso?.data.stats[key] ?? 10) + sommeBonus(lignesDe(key))

  /** Un changement de joueur peut changer de gabarit : la carac suit. */
  useEffect(() => {
    if (caracKey === SANS_CARAC) return
    if (caracs.length === 0) {
      if (caracKey !== '') setCaracKey('')
      return
    }
    if (!caracs.some((x) => x.key === caracKey)) setCaracKey(caracs[0].key)
  }, [caracs, caracKey])

  const carac = caracs.find((x) => x.key === caracKey) ?? null
  const deSeul = caracKey === SANS_CARAC
  const surQuoi = nomDuJet(deSeul ? DE_SEUL : carac?.code?.trim() || carac?.label || '', faces)
  const bonus = carac ? bonusDe(carac.key) : 0
  const lignes = carac ? lignesDe(carac.key) : []
  const pret = !!perso && (!!carac || deSeul) && valeur !== null

  /**
   * Le dé choisi se relâche après coup : deux jets identiques se cliquent deux
   * fois, et un clic distrait sur « Enregistrer » n'écrit pas la ligne en double.
   */
  const enregistrer = async (): Promise<boolean> => {
    if (!perso || (!carac && !deSeul) || valeur === null) return false
    await window.jdr.rolls.record({
      characterId: perso.id,
      label: nomDuJet(carac?.label ?? DE_SEUL, faces),
      system: 'd20-plus',
      target: bonus,
      die: valeur,
      faces,
      /* Le serveur refait le compte et use les bonus « prochain jet ». */
      caracKey: carac?.key ?? null
    })
    setValeur(null)
    await s.refreshRolls()
    if (perso.data.modifs?.length) await s.refreshCharacters()
    return true
  }

  return {
    perso,
    charId,
    setCharId,
    caracs,
    caracKey,
    setCaracKey,
    carac,
    deSeul,
    surQuoi,
    valeurDe,
    bonusDe,
    bonus,
    lignes,
    faces,
    setFaces,
    valeur,
    setValeur,
    pret,
    enregistrer
  }
}

/** Qui peut jeter : les joueurs présents à la séance, pas les PNJ. */
export function joueursDuJet<T extends { kind: string; present?: boolean }>(persos: T[]): T[] {
  return persos.filter((c) => c.kind !== 'pnj' && c.present)
}
