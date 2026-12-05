/// <reference types="vite/client" />
import type { JdrApi } from '../../preload/index'

declare global {
  interface Window {
    jdr: JdrApi
  }
}

/** La version de package.json, posée par Vite (electron.vite.config.ts). */
declare const __APP_VERSION__: string

export {}
