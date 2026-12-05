/**
 * Dev seulement : un bouton « Copier l'erreur » dans le voile d'erreur de Vite
 * (`vite-error-overlay`, un élément personnalisé à shadow root : une erreur de
 * PostCSS, un import cassé…). Chargé par chaque page derrière
 * `import.meta.env.DEV` : il n'entre jamais dans une version publiée.
 */
import { construireRapport, copierTexte, lieuDeLaPage } from './copierErreur'

const MARQUE = 'data-copier-erreur'

function texte(racine: ParentNode, selecteur: string): string {
  return (racine.querySelector(selecteur)?.textContent ?? '').trim()
}

function rapportDuVoile(racine: ShadowRoot): string {
  const message = texte(racine, '.message-body') || texte(racine, '.message')
  const fichier = texte(racine, '.file')
  const cadre = texte(racine, '.frame')
  const pile = texte(racine, '.stack')
  let detail = [fichier && `Fichier : ${fichier}`, cadre, pile].filter(Boolean).join('\n\n')
  /* Une version de Vite qui change ses classes : on prend tout le voile. */
  if (!message && !detail) {
    const fenetre = racine.querySelector('.window') ?? racine
    detail = (fenetre.textContent ?? '').replace(/Copier l’erreur|Copié/g, '').trim()
  }
  return construireRapport({ lieu: lieuDeLaPage(), message: message || '(erreur Vite)', detail })
}

function equiper(voile: Element): void {
  const racine = voile.shadowRoot
  if (!racine || racine.querySelector(`[${MARQUE}]`)) return
  const bouton = document.createElement('button')
  bouton.setAttribute(MARQUE, '')
  bouton.type = 'button'
  bouton.textContent = 'Copier l’erreur'
  bouton.style.cssText =
    'position:absolute;top:12px;right:12px;z-index:1;padding:5px 12px;font:600 12px sans-serif;' +
    'color:#fff;background:#3a2f16;border:1px solid #d8a94a;border-radius:6px;cursor:pointer;'
  bouton.addEventListener('click', async () => {
    const ok = await copierTexte(rapportDuVoile(racine))
    bouton.textContent = ok ? 'Copié' : 'Copie impossible'
    setTimeout(() => (bouton.textContent = 'Copier l’erreur'), 2000)
  })
  const fenetre = racine.querySelector('.window') as HTMLElement | null
  if (fenetre) {
    fenetre.style.position ||= 'relative'
    fenetre.appendChild(bouton)
  } else {
    racine.appendChild(bouton)
  }
}

function chercher(): void {
  document.querySelectorAll('vite-error-overlay').forEach(equiper)
}

/* Le voile est ajouté directement au body : inutile d'écouter tout l'arbre. */
new MutationObserver(chercher).observe(document.body, { childList: true })
chercher()
