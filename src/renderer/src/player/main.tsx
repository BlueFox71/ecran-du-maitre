import '../styles/fonts'
import { createRoot } from 'react-dom/client'
import { Player } from './Player'
import { BorneErreur } from '../shared/BorneErreur'
import { surveillerPourBandeau } from '../shared/gardeErreurs'

if (import.meta.env.DEV) void import('../shared/devErreurs')
/* Les joueurs regardent cet écran : un rejet de promesse (un réseau qui cille)
   n'y montre rien, seuls les vrais plantages s'y affichent. */
surveillerPourBandeau({ rejets: false })

createRoot(document.getElementById('root')!).render(
  <BorneErreur>
    <Player />
  </BorneErreur>
)
