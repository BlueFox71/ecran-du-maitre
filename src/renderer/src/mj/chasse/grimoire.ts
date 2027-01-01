/**
 * Le grimoire du MJ, lu depuis le poste : les lignes du carnet (indices et
 * entités) et ce que lui seul y attache — l'outil de chaque indice, les
 * indices de chaque entité, les entités choisies pour la séance.
 *
 * Relu quand le carnet change (d'ici ou d'un téléphone), après un Ctrl+Z, quand
 * on change de séance (les entités choisies sont les siennes), et
 * quand une autre vue du poste vient de le modifier : les Paramètres et les
 * Outils de chasse peuvent être ouverts l'un après l'autre sans se contredire.
 */
import { useEffect, useState } from 'react'
import { useStore } from '../store'
import type { ElementCarnet, GrimoireCarnet } from '@shared/carnetChasse'

const EVENEMENT = 'grimoire-change'

export interface Grimoire {
  elements: ElementCarnet[]
  grimoire: GrimoireCarnet
}

const VIDE: GrimoireCarnet = { outils: [], liens: [], choisies: [], comportements: [] }

export function useGrimoire(): [Grimoire, (g: Promise<GrimoireCarnet>) => void] {
  const [elements, setElements] = useState<ElementCarnet[]>([])
  const [grimoire, setGrimoire] = useState<GrimoireCarnet>(VIDE)
  const seance = useStore((s) => s.session?.id)

  useEffect(() => {
    let vivant = true
    const relire = (): void => {
      void window.jdr.carnetChasse.etat().then((c) => vivant && setElements(c.elements))
      void window.jdr.carnetChasse.grimoire().then((g) => vivant && setGrimoire(g))
    }
    relire()
    const fin = window.jdr.carnetChasse.onChange(relire)
    const finDefaire = window.jdr.defaire.onEtat(relire)
    window.addEventListener(EVENEMENT, relire)
    return () => {
      vivant = false
      fin()
      finDefaire()
      window.removeEventListener(EVENEMENT, relire)
    }
  }, [seance])

  /** Une modification envoyée : on prend sa réponse, et les autres vues relisent. */
  const appliquer = (p: Promise<GrimoireCarnet>): void =>
    void p.then((g) => {
      setGrimoire(g)
      window.dispatchEvent(new Event(EVENEMENT))
    })

  return [{ elements, grimoire }, appliquer]
}
