import { useEffect, useState } from 'react'
import { CAP, type Direction } from '@shared/fleches'
import type { Pion } from '@shared/types'
import { RosesFleches } from '../../shared/RosesFleches'
import { useStore } from '../store'

/**
 * Piloter un pion depuis son détail, comme le joueur depuis son téléphone : une
 * rose de flèches pour marcher, une autre pour se tourner. Le pas est calculé au
 * poste, là où vivent les murs ; la table le fait glisser d'elle-même.
 */
export function PilotePion({ pion }: { pion: Pion }): JSX.Element {
  /* Décochée, les murs le retiennent comme sur le téléphone. */
  const [traverse, setTraverse] = useState(false)
  const [fermees, setFermees] = useState<Partial<Record<Direction, boolean>>>({})
  /* Les portes qui s'ouvrent ou se ferment changent l'état de la table. */
  const display = useStore((s) => s.display)
  const [defait, setDefait] = useState(0)
  useEffect(() => {
    const h = (): void => setDefait((n) => n + 1)
    window.addEventListener('jdr:defait', h)
    return () => window.removeEventListener('jdr:defait', h)
  }, [])

  /* Les flèches libres d'où il se tient : relues à chaque pas, chaque mur, chaque porte. */
  useEffect(() => {
    let vivant = true
    void window.jdr.pions.voies(pion.id, traverse).then((v) => {
      if (!vivant || !v) return
      setFermees({
        N: !v.N,
        NE: !v.NE,
        E: !v.E,
        SE: !v.SE,
        S: !v.S,
        SO: !v.SO,
        O: !v.O,
        NO: !v.NO
      })
    })
    return () => {
      vivant = false
    }
  }, [pion.id, pion.x, pion.y, pion.rotation, traverse, display, defait])

  return (
    <div className="pp">
      <RosesFleches
        clavier
        cap={pion.rotation}
        fermees={fermees}
        onPas={(d) => void window.jdr.pions.pas(pion.id, d, traverse)}
        onTourner={(d) => void window.jdr.pions.rotate(pion.id, CAP[d])}
      />
      <label className="dp-case pp-suivre" title="Cochée, il passe au travers des murs, des portes fermées et des rideaux">
        <input type="checkbox" checked={traverse} onChange={(e) => setTraverse(e.target.checked)} />
        Traverse les murs
      </label>
    </div>
  )
}
