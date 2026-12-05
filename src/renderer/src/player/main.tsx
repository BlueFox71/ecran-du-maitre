import '../styles/fonts'
import { createRoot } from 'react-dom/client'
import { Player } from './Player'
import { BorneErreur } from '../shared/BorneErreur'
import { surveillerPourBandeau } from '../shared/gardeErreurs'

if (import.meta.env.DEV) void import('../shared/devErreurs')
surveillerPourBandeau()

createRoot(document.getElementById('root')!).render(
  <BorneErreur>
    <Player />
  </BorneErreur>
)
