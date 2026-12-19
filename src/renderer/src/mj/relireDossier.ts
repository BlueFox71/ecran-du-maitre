import { useStore } from './store'

/**
 * Relire le dossier de la campagne : la surveillance du disque suit d'ordinaire
 * seule ; ce geste la double quand un texte a été écrit ailleurs et qu'on veut
 * le voir tout de suite. Partagé par la Chronologie (« Relire le dossier ») et
 * le bouton « Synchroniser le projet » du mode développeur.
 */
export async function relireDossier(): Promise<void> {
  const s = useStore.getState()
  await window.jdr.library.rescan()
  const nouveaux = await window.jdr.timeline.adopterTextes()
  await Promise.all([s.refreshLibrary(), s.refreshTimeline(), s.refreshAnnexes()])
  s.toast(
    nouveaux
      ? `${nouveaux} moment${nouveaux > 1 ? 's' : ''} ajouté${nouveaux > 1 ? 's' : ''} depuis le dossier.`
      : 'Textes relus.'
  )
}
