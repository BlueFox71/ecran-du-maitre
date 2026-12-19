import { expect, it } from 'vitest'
import { Brouillon } from './brouillon'

interface T {
  nom: string
  n: number
}

/** Un envoi qu'on termine à la main, comme un aller-retour IPC encore en route. */
function envois(): { envoyes: T[]; finir: () => void; envoyer: (x: T) => Promise<void> } {
  const envoyes: T[] = []
  const attente: (() => void)[] = []
  return {
    envoyes,
    finir: () => attente.splice(0).forEach((f) => f()),
    envoyer: (x) => {
      envoyes.push(x)
      return new Promise<void>((r) => attente.push(r))
    }
  }
}

it('une modification faite pendant un envoi garde la précédente', () => {
  const e = envois()
  const b = new Brouillon<T>({ nom: 'Choc', n: 1 }, e.envoyer)
  void b.modifier({ nom: 'Prix' })
  void b.modifier((x) => ({ ...x, n: 2 }))
  expect(e.envoyes.at(-1)).toEqual({ nom: 'Prix', n: 2 })
})

it('une valeur reçue pendant un envoi ne remplace pas le brouillon', async () => {
  const e = envois()
  const b = new Brouillon<T>({ nom: 'Choc', n: 1 }, e.envoyer)
  const fini = b.modifier({ nom: 'Prix' })
  b.recevoir({ nom: 'Choc', n: 1 })
  expect(b.courant.nom).toBe('Prix')
  e.finir()
  await fini
  b.recevoir({ nom: 'Autre', n: 3 })
  expect(b.courant).toEqual({ nom: 'Autre', n: 3 })
})
