import { Component, type ErrorInfo, type ReactNode } from 'react'
import { BoutonCopier } from './BoutonCopier'
import { BandeauErreur } from './BandeauErreur'
import { messageDe } from './copierErreur'

interface Etat {
  erreur: Error | null
  composants: string
}

/**
 * La racine de chaque page : si un composant jette, on montre un panneau
 * calme avec de quoi copier l'erreur et recharger, au lieu d'un écran vide.
 * Le bandeau des erreurs attrapées au vol y est aussi, sauf au poste du MJ
 * qui a ses toasts (`bandeau={false}`).
 */
export class BorneErreur extends Component<{ children: ReactNode; bandeau?: boolean }, Etat> {
  state: Etat = { erreur: null, composants: '' }

  static getDerivedStateFromError(erreur: unknown): Partial<Etat> {
    return { erreur: erreur instanceof Error ? erreur : new Error(messageDe(erreur)) }
  }

  componentDidCatch(erreur: Error, info: ErrorInfo): void {
    this.setState({ composants: info.componentStack ?? '' })
    console.error(erreur, info.componentStack)
  }

  render(): ReactNode {
    const { erreur, composants } = this.state
    if (!erreur) {
      return (
        <>
          {this.props.children}
          {this.props.bandeau === false ? null : <BandeauErreur />}
        </>
      )
    }
    const detail = [erreur.stack, composants && `Pile des composants :${composants}`]
      .filter(Boolean)
      .join('\n\n')
    return (
      <div className="err-panneau" role="alert">
        <div className="err-carte">
          <h1>Quelque chose a cassé</h1>
          <p>Ce n’est pas ta faute. Copie l’erreur et colle-la à Claude pour qu’il la corrige.</p>
          <pre className="err-msg">{erreur.message || erreur.name}</pre>
          <div className="err-actions">
            <BoutonCopier message={erreur.message || erreur.name} detail={detail} />
            <button type="button" className="err-copier err-recharger" onClick={() => window.location.reload()}>
              Recharger
            </button>
          </div>
        </div>
      </div>
    )
  }
}
