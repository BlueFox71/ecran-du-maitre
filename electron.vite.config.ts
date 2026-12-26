import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { portLibre } from './src/main/ports'

/* La version, pour le rapport « Copier l'erreur » : le téléphone n'a pas de
   preload, et package.json est la seule source. */
const { version } = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version: string }

/* Windows réserve parfois 5173 (Hyper-V, WSL, Docker) : on prend alors le
   suivant, sans quoi `npm run dev` ne démarre pas. */
const PORTS_DEV = [5173, 5300, 15173, 25173]

export default defineConfig(async ({ command }) => ({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: { input: { index: resolve(__dirname, 'src/main/index.ts') } }
    },
    resolve: { alias: { '@shared': resolve(__dirname, 'src/shared') } }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts') } }
    },
    resolve: { alias: { '@shared': resolve(__dirname, 'src/shared') } }
  },
  renderer: {
    root: 'src/renderer',
    plugins: [react()],
    define: { __APP_VERSION__: JSON.stringify(version) },
    /* Les téléphones des joueurs chargent l'application depuis le réseau
       local : en développement, le serveur de Vite doit écouter ailleurs que
       sur localhost, sinon eux ne le voient pas. */
    server: { host: true, ...(command === 'serve' ? { port: await portLibre(PORTS_DEV) } : {}) },
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'src/renderer/src'),
        '@shared': resolve(__dirname, 'src/shared')
      }
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          player: resolve(__dirname, 'src/renderer/player.html'),
          mobile: resolve(__dirname, 'src/renderer/mobile.html'),
          examen: resolve(__dirname, 'src/renderer/examen.html')
        }
      }
    }
  }
}))
