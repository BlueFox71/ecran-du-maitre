// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// import { useEffect, useRef, useState } from 'react'
// import type { DisplayState } from '@shared/types'
// import { DECOMPTE_MS, MINUIT_AVANT_MS, phaseNouvelAn } from '../shared/nouvelAn'

// /** La musique de minuit, un peu plus fort que le volume général (le gain passe 1 sans peine). */
// const MINUIT_PLUS_FORT = 1.4

// /**
 // * La musique du décompte s'efface sous celle de minuit : pleine jusqu'à ce que
 // * l'autre parte, elle descend à ce niveau à minuit (son coup final s'entend
 // * encore), puis s'éteint en une seconde.
 // */
// const DECOMPTE_A_MINUIT = 0.35
// const DECOMPTE_EXTINCTION_MS = 1_000

// /**
 // * La musique d'après, au même niveau que celle de minuit : elle est mixée
 // * bien plus fort (−12 dB de moyenne contre −20).
 // */
// const APRES_NIVEAU = 0.6

// /** Sous ce niveau (−40 dB), c'est du silence : on le saute pour enchaîner sans trou. */
// const SEUIL_SILENCE = 0.01

// /** Où le son commence et finit vraiment, en secondes, silences du bord ôtés. */
// function bornesDuSon(buffer: AudioBuffer): { debut: number; fin: number } {
  // const canaux = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
  // const fort = (i: number): boolean => canaux.some((d) => Math.abs(d[i]) > SEUIL_SILENCE)
  // let a = 0
  // while (a < buffer.length && !fort(a)) a++
  // let b = buffer.length - 1
  // while (b > a && !fort(b)) b--
  // return { debut: a / buffer.sampleRate, fin: (b + 1) / buffer.sampleRate }
// }

// /**
 // * Les trois musiques du décompte du Nouvel An, jouées par la fenêtre du MJ
 // * comme tout le son de la partie :
 // * - « musique décompte » part avec les gros chiffres (30 → 1) et s'efface
 // *   quand la suivante arrive ;
 // * - « musique minuit » part une seconde et demie avant minuit, un peu plus
 // *   fort ;
 // * - « musique après minuit » s'enchaîne dès sa dernière note, sans le silence
 // *   qui finit l'une ni celui qui ouvre l'autre.
 // * Le MJ qui ferme « Bonne année ! » les éteint (un fondu d'une seconde).
 // *
 // * Le départ ne passe pas par une minuterie : réduite, la fenêtre du MJ les
 // * ralentit, jusqu'à la minute près. L'horloge du son, elle, ne dort jamais :
 // * la musique décodée d'avance y est posée à l'instant voulu, à l'échantillon
 // * près. Ouverte en retard, elle reprend là où elle en serait.
 // */
// export function useMusiqueNouvelAn(nouvelAn: DisplayState['nouvelAn'] | undefined, general: number): void {
  // /* Le minuit qu'on attend, dès que le décompte l'annonce (l'horloge en avant). */
  // const [cible, setCible] = useState<number | null>(null)

  // useEffect(() => {
    // if (!nouvelAn) return
    // const guetter = (): void => {
      // const p = phaseNouvelAn(nouvelAn, Date.now())
      // /* Une fois annoncé, on le garde : la musique va au bout, phase finie ou pas. */
      // if (p.phase !== 'rien') setCible((c) => (c === p.cible ? c : p.cible))
    // }
    // guetter()
    // if (!nouvelAn.on && nouvelAn.essai === null) return
    // const t = window.setInterval(guetter, 1000)
    // return () => window.clearInterval(t)
  // }, [nouvelAn])

  // const volume = useRef<GainNode | null>(null)
  // /** Éteinte par « Fermer » : le volume général ne la rallume pas. */
  // const eteinte = useRef(false)
  // const generalRef = useRef(general)
  // generalRef.current = general
  // useEffect(() => {
    // if (volume.current && !eteinte.current) volume.current.gain.value = general
  // }, [general])

  // /* « Fermer » sur « Bonne année ! » : la musique s'en va avec. */
  // const fermee = cible !== null && nouvelAn?.ferme === cible
  // useEffect(() => {
    // const g = volume.current
    // if (!fermee || !g || eteinte.current) return
    // eteinte.current = true
    // const t = g.context.currentTime
    // g.gain.cancelScheduledValues(t)
    // g.gain.setValueAtTime(g.gain.value, t)
    // g.gain.linearRampToValueAtTime(0, t + 1)
  // }, [fermee])

  // const decompte = nouvelAn?.musiques.decompte ?? null
  // const minuit = nouvelAn?.musiques.minuit ?? null
  // const apres = nouvelAn?.musiques.apres ?? null

  // useEffect(() => {
    // if (cible === null || (!decompte && !minuit && !apres)) return
    // const ctx = new AudioContext()
    // const gain = ctx.createGain()
    // gain.gain.value = generalRef.current
    // gain.connect(ctx.destination)
    // volume.current = gain
    // eteinte.current = false
    // let fini = false

    // /** L'instant `ms` (heure du PC) sur l'horloge du son. */
    // const surLHorloge = (ms: number): number => Math.max(0, ctx.currentTime + (ms - Date.now()) / 1000)

    // const charger = async (url: string | null): Promise<AudioBuffer | null> =>
      // url ? ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()) : null

    // /**
     // * Pose `buffer` pour que l'instant `depuis` (en secondes dans le fichier)
     // * sonne à `quand` (heure du PC) ; déjà passé, il reprend où il en serait.
     // */
    // const jouer = (buffer: AudioBuffer, quand: number, depuis: number, piste: GainNode): void => {
      // const dans = (quand - Date.now()) / 1000
      // const offset = depuis + Math.max(0, -dans)
      // if (offset >= buffer.duration) return
      // const source = ctx.createBufferSource()
      // source.buffer = buffer
      // source.connect(piste).connect(gain)
      // source.start(dans > 0 ? ctx.currentTime + dans : 0, offset)
    // }

    // const niveau = (valeur: number): GainNode => {
      // const g = ctx.createGain()
      // g.gain.value = valeur
      // return g
    // }

    // /* Chacune part dès qu'elle est prête : la longue d'après ne retient pas les autres. */
    // const pret = async (): Promise<void> => {
      // if (fini) throw new Error('remplacée')
      // if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined)
    // }
    // const signaler = (e: unknown): void => {
      // if (!fini) console.warn('[nouvel an] musique', e)
    // }
    // const departMinuit = cible - MINUIT_AVANT_MS

    // void charger(decompte)
      // .then(async (b) => {
        // await pret()
        // if (!b) return
        // const piste = niveau(1)
        // piste.gain.setValueAtTime(1, surLHorloge(cible - MINUIT_AVANT_MS))
        // piste.gain.linearRampToValueAtTime(DECOMPTE_A_MINUIT, surLHorloge(cible))
        // piste.gain.linearRampToValueAtTime(0, surLHorloge(cible + DECOMPTE_EXTINCTION_MS))
        // jouer(b, cible - DECOMPTE_MS, 0, piste)
      // })
      // .catch(signaler)

    // const bMinuit = charger(minuit)
    // void bMinuit
      // .then(async (b) => {
        // await pret()
        // if (!b) return
        // jouer(b, departMinuit, 0, niveau(MINUIT_PLUS_FORT))
        // /* Les écrans attendent sa dernière note pour lancer le défilé des photos. */
        // void window.jdr.display.nouvelAn({
          // finMinuit: { cible, a: departMinuit + bornesDuSon(b).fin * 1000 }
        // })
      // })
      // .catch(signaler)

    // void Promise.all([bMinuit.catch(() => null), charger(apres)])
      // .then(async ([bm, b]) => {
        // await pret()
        // if (!b) return
        // /* Dès la dernière note de minuit (ou à sa place, s'il n'y en a pas). */
        // const quand = bm ? departMinuit + bornesDuSon(bm).fin * 1000 : departMinuit
        // jouer(b, quand, bornesDuSon(b).debut, niveau(APRES_NIVEAU))
      // })
      // .catch(signaler)

    // return () => {
      // fini = true
      // volume.current = null
      // void ctx.close()
    // }
  // }, [cible, decompte, minuit, apres])
// }
