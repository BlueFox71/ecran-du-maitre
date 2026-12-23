/**
 * Les lecteurs qui jouent en ce moment, tenus par `Sonorisation` et lus par
 * « Ce qui joue » pour montrer la barre de lecture qui avance.
 *
 * Clés : `amb` (l'ambiance), `n<sonId>` (une nappe), `z<zoneId>` (une source
 * posée). Les sons partis une fois sont à part, avec ce qui les a fait partir.
 */
import { create } from 'zustand'
import type { SonJoue } from '@shared/types'

interface Lecteurs {
  pistes: Record<string, HTMLAudioElement>
  /** Les sons partis une fois et qui jouent encore, du plus récent au plus ancien. */
  coups: { j: SonJoue; el: HTMLAudioElement }[]
}

export const useLecteurs = create<Lecteurs>(() => ({ pistes: {}, coups: [] }))

export function poserPiste(cle: string, el: HTMLAudioElement | null): void {
  const { pistes } = useLecteurs.getState()
  if ((pistes[cle] ?? null) === el) return
  const suite = { ...pistes }
  if (el) suite[cle] = el
  else delete suite[cle]
  useLecteurs.setState({ pistes: suite })
}

/** Un son parti une fois ; s'il jouait déjà, il remonte en tête avec son nouveau départ. */
export function ajouterCoup(j: SonJoue, el: HTMLAudioElement): void {
  useLecteurs.setState((s) => ({ coups: [{ j, el }, ...s.coups.filter((c) => c.el !== el)] }))
}

export function retirerCoup(el: HTMLAudioElement): void {
  useLecteurs.setState((s) => ({ coups: s.coups.filter((c) => c.el !== el) }))
}
