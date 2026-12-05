# Déplacer un pion aux flèches — plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le disque de pilotage (et l'anneau) par deux roses de 8 flèches — « marcher » (un pas = la largeur d'un pion, le pion regarde où il va) et « tourner » (sur place) — au détail du pion (MJ), dans l'aperçu/essai de la construction du plan et au téléphone ; griser les directions bouchées ; aimanter les portes ; retirer le réglage d'allure.

**Architecture:** Toute la géométrie d'un pas (8 directions, pas droit sans glissement, aimant des portes, voies ouvertes) est **une** fonction pure dans `src/shared/fleches.ts`, testée, appelée à l'identique par le poste (IPC), la construction (renderer) et le téléphone. Un composant React `RosesFleches` dessine les deux roses ; un utilitaire `glisser` anime le pas en ≈ 250 ms.

**Tech Stack:** Electron + electron-vite, React 18, TypeScript, better-sqlite3, Vitest (`npm test -- <fichier>` passe par le Node d'Electron).

**Spec:** `docs/superpowers/specs/2026-12-05-fleches-pion-design.md` — à lire avant chaque tâche.

## Global Constraints

- Un pas = la largeur d'un pion **sur la carte**, en pixels de la carte : `longueur = (pionCarte / 100) * w` où `pionCarte` = `pionSurLaCarte(pionPourcent, w, h)` (`src/main/mobile.ts:1073`) — c'est déjà `lieu.pion` au téléphone.
- Diagonale = même longueur qu'un pas droit (composantes × 1/√2), en pixels, jamais en fractions.
- Cap : 0° = haut, sens horaire (N 0, NE 45, E 90, SE 135, S 180, SO −135, O −90, NO −45, ramené dans (−180, 180]) — la convention actuelle de `rotation`.
- Glissement d'un pas : **250 ms**.
- Murs : `barrieres(..., 'pas', ...)`, **marge 2**, **rayon `Math.max(w, h) * RAYON_PION`** — les mêmes valeurs aux trois endroits et au poste (`retenuParLesMurs`).
- Pas de glissement le long des murs : une flèche va strictement dans sa direction.
- Une flèche est grisée si le pas réellement possible fait **moins de 1 px de carte**.
- Aimant : portée **1,5 pas** du segment de la porte ; portes ouvertes **et** fermées (`nature === 'porte'`).
- MJ « Traverse les murs » : aucune flèche grisée, pas complet borné au cadre, aimant appliqué.
- La colonne SQL `place.allure` reste en base, plus lue. Pas de migration.
- Textes visibles en français, tutoiement, apostrophe typographique (’), comme le reste de l'app.
- Commits : messages `feat(fleches): …` / `refactor(allure): …`, terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Pion déjà collé à un mur, ou posé dans un mur** (porte refermée sur lui) : il doit pouvoir s'éloigner — la flèche opposée au mur reste active. → test `fleches.test.ts › colle au mur, on peut s'éloigner`.
2. **Coin de pièce / diagonale vers un angle** : la diagonale bouchée est grisée, les deux droites qui longent restent actives (pas de glissement caché). → test `diagonale dans un coin`.
3. **Plan sans murs ni taille connue** (`w/h` null → carré de 1000, aucun mur) : 8 flèches actives, pas borné au cadre (0.01–0.99 en fractions). → test `sans murs, bornes du cadre`.
4. **Appuis rapides pendant un glissement** : chaque appui enchaîne depuis la **cible** du pas en cours (pas depuis la position animée), sinon les pas raccourcissent et dérivent. → test `glisser › un second appui part de la cible`.
5. **Écran figé au téléphone (`etat.gele`)** et **pion d'un autre lieu** : toutes les flèches grisées, aucun envoi. → vérifié à la main en tâche 5 (étape de vérification).

---

## Fichiers

- Create `src/shared/fleches.ts` — directions, `pasDroit`, `aimantPortes`, `faireUnPas`, `voiesOuvertes`. Test : `src/shared/fleches.test.ts`.
- Create `src/renderer/src/shared/glisser.ts` — animation d'un pas. Test : `src/renderer/src/shared/glisser.test.ts`.
- Create `src/renderer/src/shared/RosesFleches.tsx` — les deux roses (MJ et construction ; le téléphone le réutilise avec sa propre classe CSS).
- Modify `src/main/ipc/index.ts` (`pions:marcher` ~1856, `pions:allure` ~1903), `src/preload/index.ts` (~547, ~568), `src/main/mobile.ts` (`lieuVu` ~1079), `src/main/db/repos/echelle.ts`, `src/shared/types.ts` (`EchellePlan`, `ALLURE_*`).
- Modify `src/renderer/src/mj/components/PilotePion.tsx` (réécrit), `DetailPion.tsx`, `src/renderer/src/mj/modules/Places.tsx` (~2662–2785, `Pilote` ~5390, allure ~5212–5382), `Pupitre.tsx` (~1882), `src/renderer/src/mobile/Mobile.tsx` (~3199–3420, ~4049–4097), `src/renderer/src/styles/app.css`, `mobile.css`.
- Delete `src/renderer/src/mj/components/AllurePions.tsx`.

---

### Task 1: La géométrie d'un pas (`src/shared/fleches.ts`)

**Files:**
- Create: `src/shared/fleches.ts`
- Test: `src/shared/fleches.test.ts`

**Interfaces:**
- Consumes: `Barriere`, `Pt`, `seCroisent`, `distanceAuSegment` de `src/shared/murs.ts`.
- Produces:
  ```ts
  export type Direction = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SO' | 'O' | 'NO'
  export const DIRECTIONS: readonly Direction[] // dans cet ordre
  export const VECTEUR: Record<Direction, Pt>   // unitaire, y vers le bas
  export const CAP: Record<Direction, number>   // degrés, cf. contraintes
  export interface PortePx { a: Pt; b: Pt }
  export interface Terrain {
    murs: Barriere[] | null      // null : aucun mur (ou traverse)
    portes: PortePx[]
    cadre: { w: number; h: number }
    longueur: number             // pixels de carte
    marge: number                // 2
    rayon: number                // max(w,h) * RAYON_PION
  }
  export function pasDroit(murs: Barriere[], de: Pt, cible: Pt, cadre: {w:number;h:number}, marge: number, rayon: number): Pt
  export function aimantPortes(portes: PortePx[], de: Pt, cible: Pt, longueur: number): Pt
  export function faireUnPas(t: Terrain, de: Pt, d: Direction): { pose: Pt; cap: number }
  export function voiesOuvertes(t: Terrain, de: Pt): Record<Direction, boolean>
  ```
  Tout en **pixels de carte**.

- [ ] **Step 1: Écrire les tests qui échouent** (`src/shared/fleches.test.ts`, cadre `{ w: 1000, h: 700 }`, `longueur = 60`, `marge = 2`, `rayon = 1000 * RAYON_PION`)

  ```ts
  it('le pas droit fait la longueur, la diagonale aussi', () => {
    // sans murs, de (500,350) : E → (560,350) ; NE → (500+60/√2, 350−60/√2) (toBeCloseTo 6)
    // CAP de la réponse : E 90, NE 45, N 0, O -90
  })
  it('mur à moins d’un pas : on avance jusqu’au contact', () => {
    // mur vertical x=530 ; de (500,350) E → 530 - rayon - marge < pose.x < 530, pose.y === 350
  })
  it('pas de glissement le long du mur', () => {
    // mur horizontal y=340 de x=0 à 1000 ; de (500,345) N → pose.x === 500 (pas de dérive en x)
    // et NE → pose.x - 500 ≈ 345 - pose.y (strictement sur la diagonale)
  })
  it('colle au mur, on peut s’éloigner', () => {
    // mur vertical x=500.5, de (500,350) : voiesOuvertes → E false, O true, N true, S true
  })
  it('diagonale dans un coin', () => {
    // murs x=503 (vertical) et y=347 (horizontal), de (500,350) — déjà plus près que le rayon (4) :
    // NE false ; E false ; N false ; S, O, SO true
  })
  it('sans murs, bornes du cadre', () => {
    // murs null, de (990,350) E → pose.x <= 1000 - marge ; voiesOuvertes : 8 × true
    // de (999,350) avec marge 2 → E false (moins de 1 px possible)
  })
  it('aimant : un pas qui longe une porte s’arrête en face', () => {
    // porte a(600,300) b(640,300) (milieu x=620), de (580,330), E (cible 640,330) → pose (620,330)
  })
  it('aimant : pas de prise si la porte est trop loin ou déjà en face', () => {
    // même porte, de (580, 300+100) → 1,5 pas = 90 < 100 : pose (640,400)
    // de (620,330) N → pas aimanté (déjà aligné) : pose.y < 330 normalement
  })
  it('aimant puis murs : la porte fermée retient le pas suivant', () => {
    // mur y=300 x 0..1000 (porte fermée = mur plein) ; de (620,330) N → pose.y ≈ 300 + rayon + marge (contact), voie N true
  })
  ```

- [ ] **Step 2: Lancer, vérifier l'échec**

  Run: `npm test -- src/shared/fleches.test.ts`
  Expected: FAIL — `Cannot find module './fleches'`.

- [ ] **Step 3: Implémenter `src/shared/fleches.ts`**

  - `pasDroit` : comme la fin de `pasContraint` (`murs.ts:206-255`) — même prédicat `passe` (croisement + rayon), même `dedans` — **sans** les essais `enLargeur`/`enHauteur`. Dichotomie sur 12 itérations (plus fine que les 6 de `pasContraint`, un pas fait ~60 px).
  - `aimantPortes` — l'algorithme :
    ```
    s = cible − de ; meilleure = 1
    pour chaque porte : m = milieu(a,b) ; u = (b−a)/|b−a|
      si distanceAuSegment(de, a, b) > 1.5 × longueur : suivante
      t0 = (de−m)·u ; t1 = (cible−m)·u
      si |t0| < 0.5 ou signe(t0) === signe(t1) : suivante   // déjà en face, ou on ne passe pas devant
      f = t0 / (t0 − t1) ; si 0 < f < meilleure : meilleure = f
    rendre de + s × meilleure
    ```
  - `faireUnPas` : `cible = de + VECTEUR[d] × longueur` → `aimantPortes` → si `murs`, `pasDroit`, sinon borné au cadre par la marge. `cap = CAP[d]`.
  - `voiesOuvertes` : pour chaque direction, `faireUnPas` puis ouverte si `hypot(pose − de) >= 1`.

- [ ] **Step 4: Lancer, vérifier le succès**

  Run: `npm test -- src/shared/fleches.test.ts src/shared/murs.test.ts`
  Expected: PASS (murs.test.ts inchangé, toujours vert).

- [ ] **Step 5: Commit**

  ```bash
  git add src/shared/fleches.ts src/shared/fleches.test.ts
  git commit -m "feat(fleches): la géométrie d'un pas aux flèches"
  ```

---

### Task 2: Le pas au poste (IPC) et la taille du pion sur la carte

**Files:**
- Modify: `src/main/mobile.ts` (exporter un `terrainDuLieu`), `src/main/ipc/index.ts:1853-1868`, `src/preload/index.ts:547-548`, `src/shared/types.ts:100-120` (`EchellePlan`), `src/main/ipc/index.ts:1892` (`places:echelle`)

**Interfaces:**
- Consumes: `Terrain`, `Direction`, `faireUnPas`, `voiesOuvertes`, `PortePx` (Task 1) ; `calqueDe`, `repereDuPlan`, `pionVersPlan`, `planVersPionDuLieu`, `pionSurLaCarte`, `echelleDe` dans `main/mobile.ts` ; `bordsOuverture` (`@shared/ouvertures`).
- Produces:
  ```ts
  // main/mobile.ts
  export function terrainDuLieu(placeId: number, traverse: boolean): Terrain
  // preload : window.jdr.pions
  pas: (id: number, d: Direction, traverse: boolean) => Promise<{ x: number; y: number; rotation: number } | null>
  voies: (id: number, traverse: boolean) => Promise<Record<Direction, boolean> | null>
  // EchellePlan gagne :
  pionCarte: number   // la taille d'un pion en % de la LARGEUR DE LA CARTE (pionSurLaCarte)
  ```
  `pas` rend la pose **en fractions d'écran** (repère des pions), après `movePion` + `tournerPion` + `display.refreshPions()`.

- [ ] **Step 1: Implémenter `terrainDuLieu`** dans `main/mobile.ts`, à côté de `retenuParLesMurs` : `murs = traverse || !cal.murs.length ? null : barrieres(cal.murs, 'pas', enPx, cal.ouvertures)` ; `portes` = les ouvertures `nature === 'porte'` via `bordsOuverture(mur, o)` en pixels (comme `Mobile.tsx:3160-3172`) ; `longueur = (lieuVu(placeId).pion / 100) * w` ; marge 2 ; rayon `Math.max(w,h) * RAYON_PION`.
- [ ] **Step 2: Ajouter les IPC `pions:pas` et `pions:voies`** dans `ipc/index.ts` à côté de `pions:marcher` (qu'on garde : le glissé souris et d'autres appels peuvent s'en servir — vérifier par grep ; s'il n'a plus d'appelant après la tâche 3, le supprimer en tâche 3). Traduction : `pionVersPlan` → px → `faireUnPas` → fractions de carte → `planVersPionDuLieu`.
- [ ] **Step 3: Ajouter `pionCarte` à `EchellePlan`**, rempli dans le handler `places:echelle` (main) : `{ ...e, pionCarte: pionSurLaCarte(e.pionPourcent, w, h) }` avec `repereDuPlan`.
- [ ] **Step 4: Preload** : `pas`, `voies` dans `pions`, typés avec `Direction`.
- [ ] **Step 5: Vérifier**

  Run: `npm run typecheck`
  Expected: aucune erreur.

- [ ] **Step 6: Commit**

  ```bash
  git add src/main src/preload src/shared/types.ts
  git commit -m "feat(fleches): le pas d'un pion calculé au poste"
  ```

---

### Task 3: Les roses, et le détail du pion côté MJ

**Files:**
- Create: `src/renderer/src/shared/glisser.ts`, `src/renderer/src/shared/glisser.test.ts`, `src/renderer/src/shared/RosesFleches.tsx`
- Modify: `src/renderer/src/mj/components/PilotePion.tsx` (réécrit), `src/renderer/src/styles/app.css` (classes `.pp*` → nouvelles `.rf*`)

**Interfaces:**
- Consumes: `Direction`, `DIRECTIONS`, `CAP` (Task 1) ; `window.jdr.pions.pas/voies` (Task 2).
- Produces:
  ```ts
  // glisser.ts — anime une pose de `de` vers `vers` en `ms`, interpolation linéaire, rappelle onPose à chaque image et une dernière fois exactement sur `vers`.
  export function creerGlisseur(onPose: (p: { x: number; y: number }) => void, ms = 250): {
    aller(de: { x: number; y: number }, vers: { x: number; y: number }): void
    cible(): { x: number; y: number } | null   // la cible du pas en cours, null au repos
    arreter(): void
  }
  // RosesFleches.tsx
  export function RosesFleches(props: {
    onPas: (d: Direction) => void
    onTourner: (d: Direction) => void
    fermees?: Partial<Record<Direction, boolean>> // true : flèche de marche grisée
    toutGrise?: boolean
    cap?: number           // pour marquer la flèche « tourner » la plus proche du regard
    clavier?: boolean      // flèches + pavé numérique (MJ)
    classe?: string        // 'rf' (poste) ou 'm-rf' (téléphone)
  }): JSX.Element
  ```
  Rose = grille 3×3, centre vide. Clavier : ArrowUp/Down/Left/Right et Numpad8/2/4/6 → N/S/O/E ; Numpad7/9/1/3 → NO/NE/SO/SE ; une direction grisée ne fait rien au clavier non plus. `aria-label` par flèche (« Un pas vers le nord-est », « Regarder vers l’est »).

- [ ] **Step 1: Test qui échoue** `glisser.test.ts` (fake timers / `requestAnimationFrame` mocké) :
  ```ts
  it('arrive exactement sur la cible en 250 ms', ...)        // dernier onPose === vers
  it('un second appui part de la cible', ...)                // aller(A,B) puis à 100 ms cible() === B
  ```
- [ ] **Step 2:** `npm test -- src/renderer/src/shared/glisser.test.ts` → FAIL (module absent).
- [ ] **Step 3: Implémenter `glisser.ts`**, puis `RosesFleches.tsx` et son CSS (`.rf`, `.rf-rose`, `.rf-marcher` plus grande que `.rf-tourner`, flèche grisée visiblement : opacité + curseur `not-allowed`, `disabled` réel).
- [ ] **Step 4:** `npm test -- src/renderer/src/shared/glisser.test.ts` → PASS.
- [ ] **Step 5: Réécrire `PilotePion.tsx`** : garde la case « Traverse les murs », **supprime** « Regarder où il va », l'anneau, le disque, l'allure et `ALLURE_CHANGEE`. Un appui « marcher » : `window.jdr.pions.pas(pion.id, d, traverse)` ; le glissement visible vient du lissage de la table (`pionsLisses`) — vérifier à l'œil à l'étape 7 qu'un pas glisse en ≈ 250 ms à la table ; sinon, envoyer 4–5 positions intermédiaires via `pions.move` pendant `creerGlisseur`. Un appui « tourner » : `window.jdr.pions.rotate(pion.id, CAP[d])`. `fermees` = `voies(pion.id, traverse)`, relu à chaque changement de `pion.x/y/rotation`, de `traverse`, et des murs/portes (s'abonner au même rafraîchissement que le reste du détail).
- [ ] **Step 6:** si `pions:marcher` n'a plus d'appelant (`grep -rn "pions.marcher\|pions:marcher" src`), le supprimer de l'IPC et du preload.
- [ ] **Step 7: Vérifier dans l'app** (`npm run dev`, séance « Référence dev — La scierie », menu Mode développeur) : ouvrir le détail d'un pion ; 8 pas, regard qui suit ; rose « tourner » sans déplacement ; contre un mur, flèche grisée ; « Traverse les murs » → tout actif ; clavier et pavé numérique.
- [ ] **Step 8:** `npm run typecheck` → OK. Commit :
  ```bash
  git add src/renderer src/main src/preload
  git commit -m "feat(fleches): le détail du pion se mène aux flèches"
  ```

---

### Task 4: La construction du plan — aperçu et essai

**Files:**
- Modify: `src/renderer/src/mj/modules/Places.tsx` (~2662–2785 boucles `pousseApercu`/`pousseEssai` ; composant `Pilote` ~5390–5440 et ses deux usages ~4071 et ~5319 ; bouton « Essayer au pilote » ~5366), `src/renderer/src/styles/app.css` (`.pe-pilote*`)

**Interfaces:**
- Consumes: `faireUnPas`, `voiesOuvertes`, `Terrain`, `PortePx` (Task 1) ; `creerGlisseur`, `RosesFleches` (Task 3) ; `ech.pionCarte` (Task 2) ; `barrieresApercu`, `natCarte`, `mu.ouvertures`, `mu.liste`, `bordsOuverture`.

- [ ] **Step 1: Construire le `Terrain` de la construction** dans un `useMemo` : `murs = barrieresApercu`, `portes` depuis `mu.ouvertures` (nature `porte`) via `bordsOuverture`, `cadre = natCarte ?? {w:1000,h:1000}`, `longueur = ((ech?.pionCarte ?? 6) / 100) * cadre.w`, marge 2, rayon `max(w,h) * RAYON_PION`. *(Aujourd'hui la construction n'utilise pas de rayon : l'ajouter pour être identique au téléphone.)*
- [ ] **Step 2: Remplacer les deux boucles `requestAnimationFrame`** par un pas : `faireUnPas(terrain, pose_px, d)` → `creerGlisseur` vers la pose (aperçu : `setPoseApercu` ; essai : `mu.setEssai({...e, x, y, cap})`). Aperçu et essai : le cap suit toujours le pas (le bouton `essai.marche` de `Murs.tsx:4201` ne concerne plus que le glissé souris — mettre à jour son `title` : « Au glissé de la souris, le pion tourne la tête dans le sens de sa marche »).
- [ ] **Step 3: Remplacer `Pilote`** par `RosesFleches` (`clavier` actif, `fermees` = `voiesOuvertes(terrain, pose_px)` en `useMemo`). Note sous les roses : aperçu « Un appui, un pas : le pion du MJ marche comme celui d’un joueur sur son téléphone, et les murs le retiennent. » ; essai « Un appui, un pas : le pion d’essai marche comme celui d’un joueur sur son téléphone, et les murs le retiennent. » Bouton : « Essayer aux flèches », `title` « Pose le pion du MJ sur le plan et fais-le marcher aux flèches ». Le `title` de l'aperçu de taille (~5479) : « …ou fais-le marcher aux flèches ».
- [ ] **Step 4: Vérifier dans l'app** : construction d'un plan avec une porte ; aperçu et essai ; longer le mur → arrêt en face de la porte ; porte ouverte → on la traverse au pas suivant ; fermée → contact.
- [ ] **Step 5:** `npm run typecheck` → OK. Commit `feat(fleches): la construction du plan s'essaie aux flèches`.

---

### Task 5: Le pupitre du téléphone

**Files:**
- Modify: `src/renderer/src/mobile/Mobile.tsx` (~3199–3420 boucle et gestes ; JSX ~4049–4097), `src/renderer/src/styles/mobile.css` (~1258 « le pupitre »)

**Interfaces:**
- Consumes: Task 1 (`faireUnPas`, `voiesOuvertes`, `Terrain`, `CAP`) ; `creerGlisseur`, `RosesFleches` (Task 3, `classe="m-rf"`, sans `clavier`) ; existants : `barrieresPas`, `portes` (`Mobile.tsx:3160`), `nat`, `etat.lieu.pion`, `pousser`, `chemin`, `poseRef`, `capVise`, `aEnvoyer`, `bute`.

- [ ] **Step 1: Le terrain du téléphone** : `murs = barrieresPas`, `portes = portes.map(p => ({a: p.a, b: p.b}))`, `longueur = (etat.lieu.pion / 100) * nat.w`, marge 2, rayon comme aujourd'hui (`Mobile.tsx:3245`).
- [ ] **Step 2: Remplacer la poussée continue** : supprimer `pousse`, `prendreManche`, `prendreAnneau`, `ALLURE`, `allure`. Un appui « marcher » : `faireUnPas` depuis `glisseur.cible() ?? pose` (en px) → `creerGlisseur` qui écrit `poseRef` et pousse chaque position dans `chemin.current` puis `aEnvoyer = true` (le battement existant envoie à `CADENCE_MS`) ; `capVise = CAP[d]`. Un appui « tourner » : `capVise = CAP[d]` (le pivot existant à PIVOT °/s fait le reste).
- [ ] **Step 3: Flèches grisées** : `fermees = voiesOuvertes(...)` en `useMemo` sur `pose`, `barrieresPas`, `portes`, `nat`, `etat.lieu.pion` ; `toutGrise = !mien || etat.gele`.
- [ ] **Step 4: Porte verrouillée** : quand une direction est fermée et qu'une porte **verrouillée** coupe le segment `pose → pose + VECTEUR[d] × longueur` (réutiliser le test `seCroisent` de `Mobile.tsx:3256`), afficher `bute` = « Porte verrouillée : le maître du jeu est prévenu. » tant que c'est le cas. Le poste est prévenu par la proximité (`surveillerPorte`, `main/mobile.ts:538`) — rien à changer.
- [ ] **Step 5: Note d'aide** (`Mobile.tsx:4094`) : « Un appui sur une flèche, un pas ; la petite rose te tourne sans bouger. Deux tapes sur le plan montrent un point à la table. » Flèches de la rose « marcher » ≥ 44 px.
- [ ] **Step 6: Vérifier sur téléphone** (ou navigateur à `http://<ip>:7778`, taille mobile) : pas, regard, rose tourner, flèche grisée contre un mur, porte verrouillée → message ; écran figé par le MJ → tout grisé ; pion sur un autre lieu → pas de roses actives.
- [ ] **Step 7:** `npm run typecheck` → OK. Commit `feat(fleches): le téléphone mène son pion aux flèches`.

---

### Task 6: Retirer l'allure

**Files:**
- Delete: `src/renderer/src/mj/components/AllurePions.tsx`
- Modify: `src/renderer/src/mj/modules/Pupitre.tsx` (~9, ~1845–1882), `src/renderer/src/mj/modules/Places.tsx` (imports ~82–83 ; bloc « Allure des pions » ~5212–5382, prop `onAllure` ~4179 et ~5186–5198), `src/main/ipc/index.ts:1903` (`pions:allure`), `src/preload/index.ts:568-569`, `src/main/db/repos/echelle.ts` (`poserAllure`, lecture de `allure` ~78–91), `src/shared/types.ts:113-126`, `src/main/mobile.ts` (`lieuVu.allure`), `src/renderer/src/mobile/Mobile.tsx:254` (`allure?` du type), `src/renderer/src/shared/pionsLisses.test.ts:23` (commentaire seulement si le test n'en dépend pas).

- [ ] **Step 1:** Supprimer tout ce qui précède ; garder le commentaire de `schema.ts:1702-1706` en ajoutant « (plus lue depuis le passage aux flèches, décembre 2026) ».
- [ ] **Step 2:** `grep -rn "allure\|ALLURE" src --include=*.ts --include=*.tsx` → ne reste que les sens sans rapport (`Murs.tsx` « allure="ligne" », couleurs, `imageStats`, `Lueur`, `Sonotheque`, `Minuteries`, `CalqueSons`, `IllustrationFiche`, CSS) et le commentaire de schéma.
- [ ] **Step 3:** `npm run typecheck` et `npm test` → OK (la suite complète).
- [ ] **Step 4:** Commit `refactor(allure): l'allure des pions s'en va avec le disque`.

---

### Task 7: Vérification d'ensemble

- [ ] **Step 1:** `npm run typecheck` → 0 erreur ; `npm test` → tout vert (coller la sortie).
- [ ] **Step 2:** Dans l'app, sur « Référence dev — La scierie » : les trois endroits, les cinq points de la Review Focus, et la table (écran des joueurs) : le pion glisse à chaque pas, sans saut.
- [ ] **Step 3:** Pas de montée de version ni de `RELEASE_NOTES.md` dans ce plan : ce sera fait à la publication (cf. `CLAUDE.md`).
