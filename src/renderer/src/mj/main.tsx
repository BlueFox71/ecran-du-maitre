import '../styles/fonts'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { BorneErreur } from '../shared/BorneErreur'
import { surveillerErreurs } from '../shared/gardeErreurs'
import { useStore } from './store'

if (import.meta.env.DEV) void import('../shared/devErreurs')

/* Les erreurs que personne n'a rattrapées arrivent en toast, avec « Copier ». */
surveillerErreurs((e) => useStore.getState().toast(e.message, true, e.detail))

createRoot(document.getElementById('root')!).render(
  <BorneErreur bandeau={false}>
    <App />
  </BorneErreur>
)
