/**
 * Les bruitages de la table, fabriqués à la volée : le d20 qui tombe, la
 * porte qui s'ouvre ou se ferme, les pas d'un pion qui marche.
 *
 * Aucun fichier : chaque son est un petit assemblage de bruit filtré et de
 * notes brèves, tiré un peu au hasard à chaque fois — deux pas de suite ne
 * sonnent jamais tout à fait pareil. Ils passent par la fenêtre du MJ, comme
 * tout le son de la partie (`Sonorisation.tsx`), pesés par le volume général
 * et par celui des bruitages (Paramètres › Sons).
 *
 * D'où ils partent :
 * - **le d20** : un dé de plus dans `display.des` — il tombe sur l'écran de
 *   la table, et le son suit ses rebonds (`d20.css`) ;
 * - **la porte** : le processus principal la signale (`main/bruitages.ts`) ;
 * - **les pas** : un déplacement, un pas — un appui sur une flèche (téléphone
 *   ou pilote du MJ) fait entendre un pied. Un pion qui marche sans s'arrêter
 *   (flèche tenue, joystick) en fait un par jeton parcouru. Un pion posé ailleurs d'un
 *   coup ne marche pas : il ne fait pas de bruit.
 *
 * Écran gelé : les joueurs ne voient rien bouger, ils n'entendent rien.
 */
import type { DisplayState } from '@shared/types'
import { lireDemarche, parcouru, type BruitageSignal, type Demarche } from '@shared/bruitages'
import { SAUT_MAX } from '../shared/pionsLisses'
import { CHUTE_MS } from '../shared/D20'
import { useStore } from './store'
import { useSons } from './sons'

/* ============================================================
   L'atelier du son
   ============================================================ */

let ctx: AudioContext | null = null
let souffle: AudioBuffer | null = null

function atelier(): AudioContext {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Une seconde de bruit blanc, tirée une fois : chaque son en lit un bout ailleurs. */
function bruitBlanc(c: AudioContext): AudioBuffer {
  if (souffle && souffle.sampleRate === c.sampleRate) return souffle
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  souffle = b
  return b
}

const hasard = (a: number, b: number): number => a + Math.random() * (b - a)

/** Une sortie : le volume du bruitage, et sa place gauche-droite. */
function sortie(c: AudioContext, gain: number, pan = 0): AudioNode {
  const g = c.createGain()
  g.gain.value = gain
  const p = c.createStereoPanner()
  p.pan.value = Math.max(-0.8, Math.min(0.8, pan))
  g.connect(p).connect(c.destination)
  /* Le plus long (la porte, le dé) dure moins de deux secondes : on débranche ensuite. */
  window.setTimeout(() => {
    g.disconnect()
    p.disconnect()
  }, 4000)
  return g
}

/** Une enveloppe : monte en `attaque`, retombe en `duree`. */
function enveloppe(c: AudioContext, t: number, gain: number, attaque: number, duree: number): GainNode {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attaque)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attaque + duree)
  return g
}

/** Une bouffée de bruit filtré : le frottement, le choc, le souffle. */
function bouffee(
  c: AudioContext,
  vers: AudioNode,
  t: number,
  o: { type: BiquadFilterType; f: number; q?: number; gain: number; attaque?: number; duree: number }
): void {
  const src = c.createBufferSource()
  src.buffer = bruitBlanc(c)
  const fl = c.createBiquadFilter()
  fl.type = o.type
  fl.frequency.value = o.f
  fl.Q.value = o.q ?? 0.8
  const env = enveloppe(c, t, o.gain, o.attaque ?? 0.003, o.duree)
  src.connect(fl).connect(env).connect(vers)
  const fin = t + (o.attaque ?? 0.003) + o.duree + 0.02
  src.start(t, Math.random() * 0.8)
  src.stop(fin)
}

/** Une note brève qui s'éteint : la résonance du dé, le coup sourd du sol. */
function note(
  c: AudioContext,
  vers: AudioNode,
  t: number,
  o: { f: number; vers?: number; gain: number; duree: number; type?: OscillatorType }
): void {
  const osc = c.createOscillator()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.f, t)
  if (o.vers) osc.frequency.exponentialRampToValueAtTime(o.vers, t + o.duree)
  const env = enveloppe(c, t, o.gain, 0.002, o.duree)
  osc.connect(env).connect(vers)
  osc.start(t)
  osc.stop(t + o.duree + 0.03)
}

/* ============================================================
   Les sons
   ============================================================ */

/** Le choc d'un d20 de résine sur la table. */
function choc(c: AudioContext, vers: AudioNode, t: number, g: number): void {
  bouffee(c, vers, t, { type: 'bandpass', f: hasard(2800, 3800), q: 1.4, gain: 0.9 * g, duree: 0.02 })
  note(c, vers, t, { f: hasard(2300, 2900), gain: 0.18 * g, duree: 0.05 })
  note(c, vers, t, { f: hasard(3900, 4600), gain: 0.1 * g, duree: 0.035 })
  note(c, vers, t, { f: 190, vers: 120, gain: 0.35 * g, duree: 0.04 })
}

/** Le d20 qui tombe : trois rebonds, là où l'animation touche le sol, puis il se cale. */
function d20(c: AudioContext, vers: AudioNode, t0: number): void {
  const s = CHUTE_MS / 1000
  const contacts: [number, number][] = [
    [0.4, 1],
    [0.63, 0.5],
    [0.79, 0.26]
  ]
  for (const [k, g] of contacts) {
    const t = t0 + k * s
    choc(c, vers, t, g)
    /* Il roule un peu entre deux rebonds : deux petits accrocs d'arête. */
    choc(c, vers, t + hasard(0.04, 0.06), g * 0.25)
    if (g > 0.4) choc(c, vers, t + hasard(0.08, 0.11), g * 0.15)
  }
  /* Il se cale sur une face. */
  choc(c, vers, t0 + 0.86 * s, 0.12)
  choc(c, vers, t0 + 0.89 * s, 0.07)
}

/** Le loquet : la poignée qui tourne, le pêne qui claque. Métal sec, pas de note. */
function loquet(c: AudioContext, vers: AudioNode, t: number, g: number): void {
  bouffee(c, vers, t, { type: 'bandpass', f: hasard(2600, 3200), q: 3, gain: 0.45 * g, attaque: 0.001, duree: 0.012 })
  bouffee(c, vers, t + 0.002, { type: 'bandpass', f: hasard(5200, 6000), q: 4, gain: 0.25 * g, attaque: 0.001, duree: 0.02 })
  bouffee(c, vers, t, { type: 'lowpass', f: 700, gain: 0.2 * g, attaque: 0.001, duree: 0.025 })
}

/**
 * Le grincement d'un gond : un frottement qui accroche et lâche, des dizaines
 * de fois par seconde. Chaque lâcher est un petit claquement qui résonne dans
 * le bois ; leur rythme, irrégulier, fait la plainte. On le calcule
 * échantillon par échantillon : moins d'une seconde de son, c'est instantané.
 *
 * `de` et `a` : la cadence des accrocs au début et à la fin (par seconde) —
 * une porte qu'on pousse lentement grince grave, puis monte.
 */
function grincement(
  c: AudioContext,
  vers: AudioNode,
  t: number,
  duree: number,
  g: number,
  de: number,
  a: number
): void {
  const sr = c.sampleRate
  const n = Math.floor(duree * sr)
  const buf = c.createBuffer(1, n, sr)
  const d = buf.getChannelData(0)
  /* Les résonances du bois et de la ferrure, tirées pour cette porte-là. */
  const modes = [
    { f: hasard(700, 900), tau: 0.004, a: 1 },
    { f: hasard(1500, 1800), tau: 0.0028, a: 0.6 },
    { f: hasard(2600, 3100), tau: 0.0016, a: 0.3 }
  ]
  const ondule = [hasard(0, 6), hasard(0, 6)]
  let pos = 0
  while (pos < duree) {
    const k = pos / duree
    /* La cadence glisse de `de` à `a`, avec un frémissement de la main. */
    const cadence =
      (de + (a - de) * k) * (1 + 0.18 * Math.sin(ondule[0] + pos * 9) + 0.1 * Math.sin(ondule[1] + pos * 23))
    /* Monte vite, tient, retombe à la fin. */
    const env = Math.min(1, k / 0.15) * Math.min(1, (1 - k) / 0.25)
    const amp = env * hasard(0.55, 1)
    const i0 = Math.floor(pos * sr)
    const long = Math.min(n - i0, Math.floor(0.018 * sr))
    for (const m of modes) {
      const w = (2 * Math.PI * m.f * hasard(0.97, 1.03)) / sr
      const amort = Math.exp(-1 / (m.tau * sr))
      let e = amp * m.a
      for (let j = 0; j < long; j++) {
        d[i0 + j] += e * Math.sin(w * j)
        e *= amort
      }
    }
    pos += 1 / Math.max(8, cadence)
  }
  let max = 0
  for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(d[i]))
  const src = c.createBufferSource()
  src.buffer = buf
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 350
  const gn = c.createGain()
  gn.gain.value = (0.55 * g) / (max || 1)
  src.connect(hp).connect(gn).connect(vers)
  src.start(t)
}

/** Le battant contre le chambranle : un coup de bois, sourd et court. */
function coupDeBois(c: AudioContext, vers: AudioNode, t: number, g: number): void {
  bouffee(c, vers, t, { type: 'lowpass', f: 320, gain: 1 * g, attaque: 0.002, duree: 0.12 })
  bouffee(c, vers, t, { type: 'bandpass', f: hasard(160, 200), q: 4, gain: 0.9 * g, attaque: 0.002, duree: 0.16 })
  bouffee(c, vers, t, { type: 'bandpass', f: hasard(420, 520), q: 3, gain: 0.35 * g, attaque: 0.001, duree: 0.07 })
  /* Le cadre qui vibre un peu. */
  bouffee(c, vers, t + 0.015, { type: 'bandpass', f: 1100, q: 2, gain: 0.12 * g, attaque: 0.001, duree: 0.05 })
}

function porteQuiSOuvre(c: AudioContext, vers: AudioNode, t: number): void {
  loquet(c, vers, t, 0.8)
  loquet(c, vers, t + hasard(0.07, 0.1), 0.6)
  grincement(c, vers, t + 0.15, hasard(0.7, 1), 1, hasard(25, 35), hasard(70, 110))
}

function porteQuiSeFerme(c: AudioContext, vers: AudioNode, t: number): void {
  grincement(c, vers, t, hasard(0.28, 0.38), 0.6, hasard(80, 100), hasard(45, 60))
  const coup = t + 0.4
  coupDeBois(c, vers, coup, 1)
  loquet(c, vers, coup + 0.012, 0.9)
}

/** Un pas, selon la démarche. `pied` alterne : le gauche et le droit ne tapent pas pareil. */
function unPas(c: AudioContext, vers: AudioNode, t: number, d: Demarche, pied: number): void {
  const g = hasard(0.8, 1) * (pied ? 0.92 : 1)
  const v = hasard(0.92, 1.08)
  switch (d) {
    case 'normal':
      bouffee(c, vers, t, { type: 'lowpass', f: 900 * v, gain: 0.7 * g, attaque: 0.006, duree: 0.07 })
      note(c, vers, t, { f: 110 * v, vers: 70, gain: 0.4 * g, duree: 0.06 })
      bouffee(c, vers, t + 0.04, { type: 'bandpass', f: 1600 * v, q: 0.9, gain: 0.18 * g, duree: 0.05 })
      break
    case 'talons':
      /* La pointe du talon sur un sol dur : un claquement sec qui résonne un
         peu, sans note — une note pure sonnait « bip ». Une seule frappe :
         la semelle qui suivait s'entendait comme un second pas. */
      bouffee(c, vers, t, { type: 'highpass', f: 5500, gain: 0.35 * g, attaque: 0.0005, duree: 0.005 })
      bouffee(c, vers, t, { type: 'bandpass', f: 2300 * v, q: 7, gain: 0.9 * g, attaque: 0.0008, duree: 0.035 })
      bouffee(c, vers, t, { type: 'bandpass', f: 3700 * v, q: 6, gain: 0.45 * g, attaque: 0.0008, duree: 0.022 })
      bouffee(c, vers, t, { type: 'lowpass', f: 480, gain: 0.3 * g, attaque: 0.001, duree: 0.03 })
      break
    case 'bottes':
      bouffee(c, vers, t, { type: 'lowpass', f: 520 * v, gain: 1 * g, attaque: 0.004, duree: 0.11 })
      note(c, vers, t, { f: 82 * v, vers: 52, gain: 0.75 * g, duree: 0.12 })
      bouffee(c, vers, t + 0.06, { type: 'bandpass', f: 1250 * v, q: 1.2, gain: 0.22 * g, duree: 0.07 })
      break
    case 'pieds-nus':
      bouffee(c, vers, t, { type: 'lowpass', f: 380 * v, gain: 0.55 * g, attaque: 0.008, duree: 0.05 })
      bouffee(c, vers, t + 0.012, { type: 'bandpass', f: 1800 * v, q: 1, gain: 0.12 * g, duree: 0.012 })
      break
    case 'sabots':
      for (const [dt, k] of [
        [0, 1],
        [0.075, 0.7]
      ] as const) {
        note(c, vers, t + dt, { f: 720 * v, vers: 600 * v, gain: 0.3 * g * k, duree: 0.045 })
        note(c, vers, t + dt, { f: 1180 * v, gain: 0.14 * g * k, duree: 0.03 })
        bouffee(c, vers, t + dt, { type: 'bandpass', f: 2100 * v, q: 1.5, gain: 0.45 * g * k, attaque: 0.001, duree: 0.016 })
      }
      break
    case 'griffes':
      bouffee(c, vers, t, { type: 'lowpass', f: 420 * v, gain: 0.3 * g, duree: 0.03 })
      for (const dt of [0, 0.022, 0.041])
        bouffee(c, vers, t + dt + hasard(0, 0.006), { type: 'highpass', f: 4800 * v, gain: 0.35 * g, attaque: 0.001, duree: 0.006 })
      break
    case 'aucun':
      break
  }
}

/* ============================================================
   Jouer, au volume de la table
   ============================================================ */

function volume(): number {
  const b = useStore.getState().reglages.bruitages
  return b.volume * (useSons.getState().regie?.general ?? 0.8)
}

/** Les pas restent en fond : bien plus bas que le dé ou la porte. */
const VOLUME_PAS = 0.35

type Essai = 'de' | 'porte-ouvre' | 'porte-ferme' | Demarche

/** Faire entendre un bruitage au MJ, depuis les Paramètres — et à la table, qui partage le haut-parleur. */
export function essayer(quoi: Essai): void {
  const c = atelier()
  const pas = quoi !== 'de' && quoi !== 'porte-ouvre' && quoi !== 'porte-ferme'
  const v = sortie(c, (volume() || 0.5) * (pas ? VOLUME_PAS : 1))
  const t = c.currentTime + 0.03
  if (quoi === 'de') d20(c, v, t)
  else if (quoi === 'porte-ouvre') porteQuiSOuvre(c, v, t)
  else if (quoi === 'porte-ferme') porteQuiSeFerme(c, v, t)
  /* Un pied, comme un appui sur une flèche. */
  else unPas(c, v, t, quoi, 0)
}

/* ============================================================
   L'écoute : ce qui bouge à la table
   ============================================================ */

/**
 * Un pas aux flèches avance d'un jeton : c'est la longueur d'un pas. Le pied
 * suivant ne sonne qu'une fois le pion avancé d'à peu près autant — un appui,
 * un pied, si étalées que ses positions arrivent (celles d'un téléphone
 * traversent le réseau, et s'égrènent). Juste en dessous d'un jeton : une
 * flèche tenue sonne à chaque pas, pas un sur deux.
 */
const PAS_JETON = 0.85
/**
 * Jamais plus serrés que cela. Plus long qu'un glissement (250 ms, même
 * étiré par le réseau du téléphone) : un appui ne sonne jamais deux fois,
 * quelle que soit la taille du pas à l'écran.
 */
const CADENCE_S = 0.4
/** Immobile depuis tant de temps, il s'est arrêté : le prochain mouvement est un nouveau déplacement. */
const REPOS_MS = 300

interface Marcheur {
  x: number
  y: number
  /** Quand le dernier pas a sonné, sur l'horloge du son. */
  dernierPas: number
  /** La distance faite depuis, en fraction de largeur d'écran. */
  depuis: number
  /** La dernière fois qu'il a bougé, en ms. */
  bouge: number
  pied: number
}

let branche = false

/** Une fois pour toutes : écouter l'écran et les portes. Rien ne se défait : la fenêtre du MJ vit toute la partie. */
export function brancherBruitages(): void {
  if (branche) return
  branche = true
  /* Une écoute laissée par une version précédente du module (rechargement à
     chaud) : on la lâche, sinon chaque son partirait en double. */
  const g = globalThis as { __lacherBruitages?: () => void }
  g.__lacherBruitages?.()

  const marcheurs = new Map<number, Marcheur>()
  const neuf = (p: { x: number; y: number }): Marcheur => ({ x: p.x, y: p.y, dernierPas: -1, depuis: 0, bouge: 0, pied: 0 })
  let lieu: number | null | undefined
  let desVus: Set<number> | null = null

  const ecouter = (d: DisplayState | null): void => {
    if (!d) return
    const b = useStore.getState().reglages.bruitages
    const gele = d.frozen

    /* ---- le d20 ---- */
    const ids = new Set(d.des.map((x) => x.id))
    if (desVus && !gele && b.des) {
      const nouveaux = d.des.filter((x) => !desVus!.has(x.id))
      if (nouveaux.length) {
        const c = atelier()
        nouveaux.forEach((_, i) => d20(c, sortie(c, volume(), hasard(-0.2, 0.2)), c.currentTime + 0.02 + i * 0.12))
      }
    }
    desVus = ids

    /* ---- les pas ---- */
    if (d.placeId !== lieu || gele) {
      /* Un autre lieu, ou l'écran gelé : on prend les places sans marcher. */
      lieu = gele ? undefined : d.placeId
      marcheurs.clear()
      for (const p of d.pions) marcheurs.set(p.id, neuf(p))
      return
    }
    const maintenant = performance.now()
    const presents = new Set<number>()
    for (const p of d.pions) {
      presents.add(p.id)
      const m = marcheurs.get(p.id)
      if (!m) {
        marcheurs.set(p.id, neuf(p))
        continue
      }
      const dist = parcouru(m, p)
      m.x = p.x
      m.y = p.y
      /* Immobile, ou posé ailleurs d'un coup : il n'a pas marché. */
      if (dist <= 0 || dist > SAUT_MAX) continue
      const repart = maintenant - m.bouge > REPOS_MS
      m.bouge = maintenant
      m.depuis += dist
      const demarche = lireDemarche(p.pas)
      if (!b.pas || demarche === 'aucun') continue
      const c = atelier()
      /* Un nouveau déplacement : un pas tout de suite. En pleine marche : un
         pas par longueur de pas. */
      if (!repart && (m.depuis < PAS_JETON * (d.pionSize / 100) || c.currentTime - m.dernierPas < CADENCE_S)) continue
      m.dernierPas = c.currentTime
      m.depuis = 0
      m.pied = 1 - m.pied
      unPas(c, sortie(c, volume() * VOLUME_PAS, (p.x - 0.5) * 1.3), c.currentTime + 0.01, demarche, m.pied)
    }
    for (const id of marcheurs.keys()) if (!presents.has(id)) marcheurs.delete(id)
  }

  ecouter(useStore.getState().display)
  const lacherEcran = useStore.subscribe((st, avant) => {
    if (st.display !== avant.display) ecouter(st.display)
  })

  const lacherPortes = window.jdr.regieSon.onBruitage((s: BruitageSignal) => {
    if (s.quoi !== 'porte' || !useStore.getState().reglages.bruitages.portes) return
    const c = atelier()
    const v = sortie(c, volume())
    if (s.ouverte) porteQuiSOuvre(c, v, c.currentTime + 0.02)
    else porteQuiSeFerme(c, v, c.currentTime + 0.02)
  })

  /* En développement, un module retouché est rechargé à chaud : l'ancien
     lâche ses écoutes, sinon chaque son partirait deux fois. */
  const lacher = (): void => {
    lacherEcran()
    lacherPortes()
    if (g.__lacherBruitages === lacher) g.__lacherBruitages = undefined
  }
  g.__lacherBruitages = lacher
  import.meta.hot?.dispose(lacher)
}
