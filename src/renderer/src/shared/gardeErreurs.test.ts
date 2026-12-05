import { describe, expect, it } from 'vitest'
import { estBruit } from './gardeErreurs'

describe('estBruit', () => {
  it('laisse passer un vrai défaut', () => {
    expect(estBruit("Cannot read properties of undefined (reading 'x')")).toBe(false)
    expect(estBruit('Refusé.', 'Error')).toBe(false)
  })
  it('écarte le réseau qui cille', () => {
    for (const m of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed', 'signal is aborted without reason', 'net::ERR_CONNECTION_RESET', 'ResizeObserver loop completed with undelivered notifications.'])
      expect(estBruit(m)).toBe(true)
    expect(estBruit('x', 'AbortError')).toBe(true)
  })
  it('écarte un message vide', () => expect(estBruit('')).toBe(true))
})
