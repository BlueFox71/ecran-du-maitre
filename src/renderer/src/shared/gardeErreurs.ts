import { detailDe, messageDe } from './copierErreur'

/**
 * Les erreurs que personne n'a rattrapées : `error` (un geste qui jette) et
 * `unhandledrejection` (une promesse qui échoue sans `catch`). Chaque page
 * choisit où les montrer : un toast au poste du MJ, un bandeau ailleurs.
 */
export interface ErreurAttrapee {
  message: string
  detail?: string
}

/** Un même message ne remonte qu'une fois dans cet intervalle : une boucle ne doit pas inonder l'écran. */
const FENETRE_DOUBLONS = 5000

/**
 * Les bruits sans conséquence, que le navigateur signale mais qu'on ne peut
 * rien y faire : une boucle de ResizeObserver, et surtout le réseau qui
 * cille (un wifi qui lâche, un flux SSE qui se reconnecte, une requête
 * annulée) — rien là qui soit un défaut de l'application.
 */
const BRUITS =
  /ResizeObserver loop|Failed to fetch|NetworkError|Network request failed|Load failed|network error|ERR_(NETWORK|INTERNET|CONNECTION|CONNECTION_RESET|CONNECTION_REFUSED|EMPTY_RESPONSE)|EventSource|aborted|signal is aborted|The operation was aborted|The user aborted/i

export function estBruit(message: string, nom = ''): boolean {
  return !message || nom === 'AbortError' || nom === 'NetworkError' || BRUITS.test(message)
}

export interface OptionsGarde {
  /** Faux sur l'écran de la table : les joueurs n'y voient que les vrais plantages. */
  rejets?: boolean
}

export function surveillerErreurs(surface: (e: ErreurAttrapee) => void, { rejets = true }: OptionsGarde = {}): void {
  const vus = new Map<string, number>()
  const signaler = (e: ErreurAttrapee, nom = ''): void => {
    if (estBruit(e.message, nom)) return
    const maintenant = Date.now()
    const dernier = vus.get(e.message)
    if (dernier !== undefined && maintenant - dernier < FENETRE_DOUBLONS) return
    vus.set(e.message, maintenant)
    if (vus.size > 50) for (const [m, t] of vus) if (maintenant - t >= FENETRE_DOUBLONS) vus.delete(m)
    surface(e)
  }

  window.addEventListener('error', (ev) => {
    const message = ev.error !== undefined && ev.error !== null ? messageDe(ev.error) : ev.message
    const lieu = ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : ''
    const pile = detailDe(ev.error)
    signaler({ message, detail: pile ?? (lieu || undefined) }, ev.error instanceof Error ? ev.error.name : '')
  })
  if (!rejets) return
  window.addEventListener('unhandledrejection', (ev) => {
    /* Un autre écouteur (le refus d'un sac plein, au poste du MJ) a pu la
       prendre en charge : il le dit par `preventDefault`, mais après nous,
       car il s'abonne plus tard. On regarde donc une fois la livraison finie. */
    setTimeout(() => {
      if (ev.defaultPrevented) return
      signaler(
        { message: messageDe(ev.reason), detail: detailDe(ev.reason) },
        ev.reason instanceof Error ? ev.reason.name : ''
      )
    }, 0)
  })
}

/* ---------------- le bandeau (table et téléphone) ---------------- */

let courante: (ErreurAttrapee & { id: number }) | null = null
let numero = 0
const abonnes = new Set<() => void>()

export const erreurBandeau = {
  lire: () => courante,
  abonner(f: () => void): () => void {
    abonnes.add(f)
    return () => abonnes.delete(f)
  },
  poser(e: ErreurAttrapee): void {
    courante = { ...e, id: ++numero }
    abonnes.forEach((f) => f())
  },
  fermer(): void {
    courante = null
    abonnes.forEach((f) => f())
  }
}

/** Table et téléphone : les erreurs attrapées vont au bandeau. */
export function surveillerPourBandeau(options?: OptionsGarde): void {
  surveillerErreurs((e) => erreurBandeau.poser(e), options)
}

