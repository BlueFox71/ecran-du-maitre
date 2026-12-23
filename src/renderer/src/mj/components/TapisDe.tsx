import { useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { useStore } from '../store'
import { DeAuDoigt, DeJete } from '../../shared/DeAuDoigt'
import type { Roulant } from '@shared/lancer'

/** Un dé en train de rouler : d'où il part, et le chiffre qu'il montrait. */
interface EnRoute {
  jet: Roulant
  depuis: number
  coup: number
}

/**
 * Le mini-écran où le MJ lance un dé : le dé attend là, s'attrape à la souris,
 * y roule et s'y pose. Le geste fait son chemin ; le chiffre vient de `tirer`.
 */
export function TapisDe({
  faces,
  tire,
  couleur,
  inactif = false,
  seul,
  tirer,
  onPose,
  children
}: {
  faces: number
  /** Le dernier chiffre tiré, que le dé montre au repos ; `null` : pas encore lancé. */
  tire: number | null
  /** La couleur d'un personnage ; à défaut, celle que le MJ a choisie. */
  couleur?: string | null
  inactif?: boolean
  /** De quoi le lancer sans la souris : le bouton de la fenêtre. */
  seul: MutableRefObject<(() => void) | null>
  /** Appelé au départ du dé ; rend le chiffre sur lequel il va se poser. */
  tirer: () => Promise<number>
  onPose: () => void
  /** Ce qui se lit à côté du dé. */
  children: ReactNode
}): JSX.Element {
  const poste = useStore((s) => s.poste)
  const [route, setRoute] = useState<EnRoute | null>(null)
  const [valeur, setValeur] = useState<number | null>(null)
  const ecran = useRef<HTMLDivElement>(null)
  const coups = useRef(0)

  const lancer = async (jet: Roulant): Promise<void> => {
    if (route) return
    setRoute({ jet, depuis: tire ?? faces, coup: ++coups.current })
    setValeur(null)
    try {
      setValeur(await tirer())
    } catch {
      /* Rien n'est tiré : le dé revient à sa place. À `tirer` de dire pourquoi. */
      setRoute(null)
    }
  }

  return (
    <div className="jm-ecran" ref={ecran}>
      <div
        className={`jm-de c-${couleur ?? 'neutral'}`}
        style={couleur ? undefined : { ['--d20-couleur' as string]: poste.mjDe }}
      >
        {route ? (
          <DeJete
            key={route.coup}
            jet={route.jet}
            faces={faces}
            valeur={valeur}
            depuis={route.depuis}
            decor={poste.mjDeDecor}
            cadre={ecran}
            onPose={() => {
              setRoute(null)
              onPose()
            }}
          />
        ) : (
          <DeAuDoigt
            faces={faces}
            tire={tire}
            decor={poste.mjDeDecor}
            inactif={inactif}
            cadre={ecran}
            seul={seul}
            onLancer={(jet) => void lancer(jet)}
          />
        )}
      </div>
      {children}
    </div>
  )
}
