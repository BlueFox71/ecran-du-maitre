import { createServer, Server } from 'node:net'
import { afterEach, expect, it, vi } from 'vitest'
import { ecouterPremier, portLibre } from './ports'

const ouverts: Server[] = []
const serveur = (): Server => {
  const s = createServer()
  ouverts.push(s)
  return s
}
afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(ouverts.splice(0).map((s) => new Promise((ok) => s.close(ok))))
})

/** Un serveur à qui Windows refuse ces ports, comme une plage réservée. */
const refuser = (s: Server, code: string, refuses: number[]): number[] => {
  const essais: number[] = []
  const vrai = s.listen.bind(s) as (p: number, h: string) => Server
  vi.spyOn(s, 'listen').mockImplementation(((p: number, h: string) => {
    essais.push(p)
    if (!refuses.includes(p)) return vrai(p, h)
    queueMicrotask(() => s.emit('error', Object.assign(new Error(code), { code })))
    return s
  }) as never)
  return essais
}

it('garde le port voulu quand il s’ouvre', async () => {
  const p = await portLibre([0], '127.0.0.1')
  expect(await ecouterPremier(serveur(), [p, 0], '127.0.0.1')).toBe(p)
})

it('passe au suivant quand un logiciel tient le port', async () => {
  const pris = await ecouterPremier(serveur(), [0], '127.0.0.1')
  const p = await ecouterPremier(serveur(), [pris, 0], '127.0.0.1')
  expect(p).not.toBe(pris)
  expect(p).toBeGreaterThan(0)
})

it('passe au suivant quand Windows réserve le port, dans l’ordre', async () => {
  const s = serveur()
  const essais = refuser(s, 'EACCES', [7778, 8777])
  expect(await ecouterPremier(s, [7778, 8777, 7778, 0], '127.0.0.1')).toBeGreaterThan(0)
  expect(essais).toEqual([7778, 8777, 0])
  expect(s.listenerCount('error')).toBe(0)
})

it('s’arrête sur une autre erreur, et quand tout est refusé', async () => {
  const a = serveur()
  const essais = refuser(a, 'EADDRNOTAVAIL', [7778])
  await expect(ecouterPremier(a, [7778, 0], '127.0.0.1')).rejects.toThrow('EADDRNOTAVAIL')
  expect(essais).toEqual([7778])
  const b = serveur()
  refuser(b, 'EACCES', [1, 2])
  await expect(ecouterPremier(b, [1, 2], '127.0.0.1')).rejects.toThrow('EACCES')
})
