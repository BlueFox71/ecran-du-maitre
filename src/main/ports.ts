import { createServer, type Server } from 'node:net'

/**
 * Trouver un port qui s'ouvre.
 *
 * Un port se refuse de deux manières : un autre logiciel le tient
 * (EADDRINUSE), ou Windows l'a réservé (EACCES) — Hyper-V, WSL et Docker
 * retiennent des plages entières, qui changent à chaque démarrage. Dans les
 * deux cas, on passe au suivant plutôt que de laisser l'utilisateur chercher.
 */

/**
 * Les ports de secours des portables, toujours dans le même ordre : un
 * téléphone retrouve ainsi la même adresse d'une fois sur l'autre. Très
 * espacés, pour qu'une seule plage réservée ne les prenne pas tous. Le 0
 * laisse Windows choisir, en tout dernier recours.
 */
export const PORTS_SECOURS = [8777, 17777, 27777, 37777, 0]

const INDISPONIBLE = new Set(['EADDRINUSE', 'EACCES'])

/** Ouvre `serveur` sur le premier port qui l'accepte, et dit lequel. */
export async function ecouterPremier(serveur: Server, ports: number[], hote: string): Promise<number> {
  let derniere: unknown = new Error('Aucun port à essayer.')
  for (const port of new Set(ports)) {
    try {
      await new Promise<void>((ok, ko) => {
        const reussite = (): void => {
          serveur.removeListener('error', echec)
          ok()
        }
        const echec = (e: Error): void => {
          serveur.removeListener('listening', reussite)
          ko(e)
        }
        serveur.once('error', echec)
        serveur.once('listening', reussite)
        serveur.listen(port, hote)
      })
      const a = serveur.address()
      return typeof a === 'object' && a ? a.port : port
    } catch (e) {
      derniere = e
      if (!INDISPONIBLE.has((e as NodeJS.ErrnoException).code ?? '')) throw e
    }
  }
  throw derniere
}

/** Le premier de ces ports qui s'ouvre, essayé puis relâché. */
export async function portLibre(ports: number[], hote = '0.0.0.0'): Promise<number> {
  const s = createServer()
  const port = await ecouterPremier(s, ports, hote)
  await new Promise<void>((ok) => s.close(() => ok()))
  return port
}
