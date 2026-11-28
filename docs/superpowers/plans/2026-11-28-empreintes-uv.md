# Empreintes UV — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le MJ cache des empreintes dans un plan ; une lampe UV allumée qui les touche alerte le MJ, qui décide Ne pas montrer / Flou / Net ; révélées, elles apparaissent au téléphone (dans le faisceau) et sur la table, et le MJ peut les transposer dans la pochette.

**Architecture:** Une table `empreinte` (sur le modèle de `passage`, migration 106), un moteur côté main (`main/empreintes.ts`, sur le modèle de `main/sons.ts`) qui recalcule à chaque mouvement de pion / lampe allumée avec la géométrie partagée (`champDeVision`), les empreintes révélées voyagent dans le `CalqueBrouillard` (donc table, moniteur, paravent et téléphone les reçoivent), l'alerte suit le modèle `DemandesDePorte`.

**Tech Stack:** Electron, React, better-sqlite3, vitest (`npm test` → `scripts/vitest-electron.mjs`), TypeScript.

**Spec:** `docs/superpowers/specs/2026-11-28-empreintes-uv-design.md`

## Global Constraints

- Tout le texte visible est en français, au ton de l'app ; identifiants et commentaires en français, comme le reste du code.
- Coordonnées d'une empreinte : **fractions du plan** (comme `passage.x/y`). Les pions sont en fractions de l'écran : passer par `pionSurPlan` (`src/shared/chasse.ts`).
- Lampe UV = effet « Éclaire » de teinte `TEINTE_UV = '#7b5cff'` (libellé « UV »).
- États d'une empreinte : `'cache' | 'flou' | 'net'`. Jugée une fois : seul `'cache'` réalerte, et seulement quand un faisceau UV **revient** sur elle (passage non-éclairée → éclairée).
- Numéro de photo par **séance**, attribué au transfert, jamais deux fois pour la même empreinte.
- Onglet de pochette : exactement `Empreintes UV`. Document à toute la table (`player_id` NULL), visible.
- Bloc d'édition seulement sur plan bâti (`p.construit`), à côté de « Zones de chasse ».
- Taille d'une empreinte dessinée : `TAILLE_EMPREINTE_M = 0.6` m, sur la largeur du plan (`echelleDe(placeId).metres`, à défaut `LARGEUR_PLAN_DEFAUT_M`).
- Version : passer `package.json` à **1.18.0** et réécrire `RELEASE_NOTES.md` (règles du CLAUDE.md) ; ne rien publier.
- Travail sur une branche `empreintes-uv` créée depuis `paravent-un-visuel`.

## Review Focus

1. Un joueur qui balaie la pièce en tournant son pion : une seule alerte par empreinte en attente, pas une rafale (test moteur « pas de doublon »).
2. Ctrl+Z après un jugement du MJ ou un transfert ne doit pas défaire l'état de jeu (canaux hors du suivi) ; Ctrl+Z après pose/déplacement d'une empreinte la défait.
3. Mur entre la lampe et l'empreinte : aucune alerte (test moteur « derrière un mur »).
4. Copie / import de séance : les empreintes suivent le lieu, remises à `'cache'` sans photo (test repo).
5. Une empreinte supprimée pendant qu'elle est en attente : l'alerte disparaît (test moteur).

---

### Task 1: Le modèle partagé et la géométrie UV

**Files:**
- Create: `src/shared/empreintes.ts`, `src/shared/empreintes.test.ts`
- Modify: `src/shared/types.ts` (TEINTES_LUMIERE, `CalqueBrouillard.porteurs`, `CalqueBrouillard.empreintes?`)
- Modify: `src/renderer/src/shared/Brouillard.tsx` (importer `dansPolygone` depuis le partagé au lieu de sa copie locale)

**Interfaces — Produces:**
```ts
export const TEINTE_UV = '#7b5cff'
export const TAILLE_EMPREINTE_M = 0.6
export type EtatEmpreinte = 'cache' | 'flou' | 'net'
export interface Empreinte { id: number; placeId: number; x: number; y: number; imageItemId: number | null; etat: EtatEmpreinte; photo: number | null }
/** Ce que la table et les téléphones reçoivent : une empreinte révélée. */
export interface EmpreinteVue { id: number; x: number; y: number; url: string; flou: boolean; taille: number /* part de la largeur */ }
export interface Pt { x: number; y: number }
export function dansPolygone(pts: Pt[], x: number, y: number): boolean
/** Les faisceaux UV allumés, en pixels du plan. `yeux` en fractions du plan, cap en degrés (0 = haut). */
export function faisceauxUv(
  g: { murs: Mur[]; ouvertures: Ouverture[]; porteurs: CalqueBrouillard['porteurs'] },
  yeux: { characterId: number; x: number; y: number; cap: number }[],
  w: number, h: number
): { characterId: number; pts: Pt[] }[]
/** Pour chaque empreinte touchée, qui l'éclaire. */
export function eclairees(empreintes: { id: number; x: number; y: number }[], faisceaux: { characterId: number; pts: Pt[] }[], w: number, h: number): Map<number, number[]>
/** Le nom de la pièce (lieu enfant dont la `zone` contient le point), sinon `null`. */
export function pieceDe(pt: [number, number], pieces: { nom: string; zone: [number, number][] | null }[]): string | null
```
Dans `types.ts` : `porteurs` gagne `uv: boolean` ; `CalqueBrouillard` gagne `empreintes?: EmpreinteVue[]` ; `TEINTES_LUMIERE` gagne `{ cle: TEINTE_UV, label: 'UV' }` (définir la constante dans `types.ts` et la réexporter depuis `empreintes.ts` si l'import circulaire gêne).

- [ ] **Step 1: Tests** dans `src/shared/empreintes.test.ts` :
  - `faisceauxUv` ignore un porteur `uv: false` et un porteur sans œil ; rend un polygone pour un porteur `uv: true`.
  - `eclairees` : œil en (0.5, 0.5), cap 90 (vers la droite), faisceau 30°, rayon 0.3, plan 1000×1000 → empreinte (0.6, 0.5) touchée par ce personnage ; (0.4, 0.5) non ; (0.95, 0.5) non (hors portée).
  - Même scène avec un mur vertical de (0.55, 0.3) à (0.55, 0.7) → (0.6, 0.5) non touchée.
  - `pieceDe([0.2,0.2], [{nom:'Cuisine', zone:[[0,0],[0.5,0],[0.5,0.5],[0,0.5]]}])` → `'Cuisine'` ; point hors de toute zone → `null`.
- [ ] **Step 2:** `npm test -- src/shared/empreintes.test.ts` → échec (module absent).
- [ ] **Step 3:** Implémenter. `faisceauxUv` reprend exactement le calcul des faisceaux de `regardsDes` (`barrieres(murs,'vue',enPx,ouvertures).concat(bords(w,h))`, `champDeVision(murs, c, cap, p.ouverture ?? 360, p.rayon * w)`), filtré sur `p.uv`. `pieceDe` s'appuie sur `dansForme` de `@shared/pieces`. Déplacer `dansPolygone` ici et l'importer dans `Brouillard.tsx`.
- [ ] **Step 4:** `npm test -- src/shared/empreintes.test.ts` → PASS ; `npx tsc --noEmit -p tsconfig.web.json` et `-p tsconfig.node.json` (ou `npm run typecheck` s'il existe) sans erreur.
- [ ] **Step 5:** Commit `feat(empreintes): modèle partagé et faisceaux UV`.

### Task 2: La lampe UV dans les porteurs et les fiches d'objet

**Files:**
- Modify: `src/main/db/repos/lumieres.ts` (`porteursDeLumiere` → `uv: teinte === TEINTE_UV`)
- Modify: `src/renderer/src/mj/modules/Objets.tsx` (la puce « UV » apparaît d'elle-même via `TEINTES_LUMIERE` ; vérifier le rendu, rien d'autre)
- Test: `src/main/db/test/empreintes.test.ts` (créé ici, enrichi ensuite)

- [ ] **Step 1: Test** : un objet `{ tete: 'Éclaire', detail: '5 m 30°', teinte: TEINTE_UV }` porté en main, allumé → `porteursDeLumiere(30)` rend `uv: true`, `ouverture: 30` ; même objet en teinte `#8fb8ff` → `uv: false`. Mettre l'objet en main comme le font les tests existants de `lumieres`/`objets` (chercher un test qui crée un `objet_placement` `etat='porte'`).
- [ ] **Step 2:** lancer → FAIL. **Step 3:** implémenter. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(empreintes): une lampe en teinte UV`.

### Task 3: Table, dépôt et IPC d'édition

**Files:**
- Modify: `src/main/db/schema.ts` (migration **109**)
- Create: `src/main/db/repos/empreintes.ts`
- Modify: `src/main/db/repos/places.ts` (`copierLieu`, `recalerApresRognage`)
- Modify: `src/main/ipc/index.ts`, `src/preload/index.ts`, `src/main/defaire.ts`
- Test: `src/main/db/test/empreintes.test.ts`

Migration 109 :
```sql
CREATE TABLE empreinte (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  place_id      INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
  x             REAL    NOT NULL,
  y             REAL    NOT NULL,
  image_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL,
  etat          TEXT    NOT NULL DEFAULT 'cache' CHECK (etat IN ('cache','flou','net')),
  photo         INTEGER,
  pochette_item_id INTEGER  -- l'image déjà transposée (Task 7) : pas de doublon
);
CREATE INDEX idx_empreinte_place ON empreinte(place_id);
```
(Vérifier le nom réel de la table des items de bibliothèque avant d'écrire la FK.)

**Interfaces — Produces (repo `empreintes.ts`):**
```ts
listEmpreintes(placeId: number | null): Empreinte[]
getEmpreinte(id: number): Empreinte | null
addEmpreinte(input: { placeId: number; x: number; y: number; imageItemId: number | null }): Empreinte
updateEmpreinte(id: number, patch: { x?: number; y?: number; imageItemId?: number | null }): Empreinte | null
removeEmpreinte(id: number): void
juger(id: number, etat: EtatEmpreinte): Empreinte | null
/** Attribue le prochain numéro de la séance si l'empreinte n'en a pas ; rend le numéro. */
numeroterPhoto(id: number): number | null
```
IPC (préfixe `empreintes:`) : `of`, `add`, `update`, `remove` ; preload `window.jdr.empreintes.{of,add,update,remove}`. Ajouter `empreintes` à `MODULES` dans `defaire.ts` ; mettre `empreintes:juger` et `empreintes:transposer` (Task 4/7) dans `CANAUX_HORS`, et une regex `/^UPDATE "empreinte" SET "(etat|photo)"=/` dans `INVERSES_DU_JEU` (vérifier la forme exacte des regex existantes).

- [ ] **Step 1: Tests** :
  - add/list/update/remove ; `x`,`y` bornés à [0,1].
  - `numeroterPhoto` : deux empreintes de deux lieux de la même séance → 1 puis 2 ; rappeler sur la première → 1 (pas de nouveau numéro) ; une empreinte d'une autre séance repart à 1.
  - `copierLieu` (copie de séance, sans `suite`) : l'empreinte copiée est `'cache'`, `photo` NULL, mêmes x/y/image.
  - `recalerApresRognage(rdc, 1, 1, { x: 0, y: 0, w: 2, h: 1 })` : (0.5, 0.5) → (0.25, 0.5) (même attente que le test des passages).
- [ ] **Step 2:** FAIL. **Step 3:** implémenter (copier le style de `passages.ts` ; dans `copierLieu`, faire comme `lumiere` avec remise à zéro de l'état de jeu). **Step 4:** PASS + typecheck.
- [ ] **Step 5:** Commit `feat(empreintes): table, dépôt et édition`.

### Task 4: Le moteur — détection, alerte, jugement

**Files:**
- Create: `src/main/empreintes.ts`
- Modify: `src/main/ipc/index.ts` (brancher comme `chasse.brancher()` l.~1025 ; IPC `empreintes:juger`), `src/main/project.ts` (remise à zéro à la fermeture, comme `chasse`), `src/main/mobile.ts` (`/api/allumer` → `empreintes.recalculer()`), `src/main/db/repos/murs.ts` (`calqueDe` → `empreintes: empreintesVues(placeId)`), `src/preload/index.ts` (`empreintes.juger`, `empreintes.onAttente`)
- Test: `src/main/db/test/moteurEmpreintes.test.ts`

**Interfaces — Produces:**
```ts
export interface AlerteEmpreinte { empreinteId: number; characterId: number; perso: string; piece: string; vignette: string /* url jdr:// */ }
export function brancher(): void          // display.ecouterPions(recalculer)
export function recalculer(): void         // lieu affiché, pions, porteurs UV, empreintes 'cache'
export function attentes(): AlerteEmpreinte[]
export function juger(id: number, etat: EtatEmpreinte): void  // repo.juger, retire l'attente, calqueABouge si révélée
export function oublier(): void            // fermeture de campagne
/** Pour calqueDe : les empreintes révélées du lieu, url jdr://media, taille en part de largeur. */
export function empreintesVues(placeId: number | null): EmpreinteVue[]
```
Règles du moteur :
- État en mémoire : `eclaireesAvant: Map<empreinteId, Set<characterId>>`, `attente: Map<empreinteId, AlerteEmpreinte>`.
- À chaque `recalculer`, pour chaque empreinte `'cache'` du lieu affiché (et de ses pièces → stockées sur le plan parent, utiliser le même `planDe` que les passages) : si un personnage l'éclaire maintenant et ne l'éclairait pas avant, et qu'aucune attente n'existe pour elle → créer l'attente. Une empreinte qui n'existe plus ou n'est plus `'cache'` sort de `attente`.
- Après tout changement de `attente` : `display.versMj('empreintes:attente', attentes())`.
- `juger(id,'cache')` : retire l'attente, l'empreinte reste cachée ; elle réalertera au prochain retour d'un faisceau.
- Les pions viennent du même endroit que `main/chasse.ts` (`contexte()` / `pionsPartout()`), convertis avec `pionSurPlan(p, w/h, display.ratioEcran())`, `cap = p.rotation`.
- La pièce : `pieceDe` sur les lieux enfants du plan (`places.listPlaces()` filtrés sur `parentId`, champ `zone`) ; à défaut, le nom du plan.

- [ ] **Step 1: Tests** (rendre la géométrie injectable : `recalculerAvec(pions, calque, w, h)` interne exportée pour les tests) :
  - faisceau qui touche → une attente avec le bon personnage et la bonne pièce.
  - `recalculer` répété sans mouvement → toujours une seule attente.
  - `juger(id,'cache')` puis faisceau toujours dessus → pas de nouvelle attente ; faisceau qui sort puis revient → nouvelle attente.
  - `juger(id,'flou')` → `empreintesVues` la contient avec `flou: true` ; faisceau qui repasse → pas d'attente.
  - mur entre les deux → pas d'attente.
  - empreinte supprimée pendant l'attente → `attentes()` vide après `recalculer`.
- [ ] **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** PASS + typecheck.
- [ ] **Step 5:** Commit `feat(empreintes): le moteur alerte le MJ`.

### Task 5: L'alerte au paravent et la liste dans le volet

**Files:**
- Create: `src/renderer/src/mj/components/Empreintes.tsx` (`DemandesEmpreintes`, `EmpreintesDuLieu`)
- Modify: `src/renderer/src/mj/App.tsx` (monter `DemandesEmpreintes` à côté de `DemandesDePorte`, l.~335)
- Modify: `src/renderer/src/mj/components/ObjetsDeScene.tsx` (section « Empreintes UV » sous `AppareilsDuParavent`, l.~156)
- Modify: `src/renderer/src/styles/app.css`

Contenu :
- `DemandesEmpreintes` : une carte `role="alert"` par attente, au style de `DemandesDePorte` : vignette, « **{perso}** éclaire une empreinte — {pièce} », trois boutons **Ne pas montrer** / **Flou** / **Net** → `window.jdr.empreintes.juger(id, 'cache'|'flou'|'net')`.
- `EmpreintesDuLieu({ placeId })` : liste des empreintes du lieu (`empreintes.of(planDe(placeId))`, relue sur `jdr:defait` et sur `calqueRev` du store) : vignette (floutée si `flou`), pièce, état (« Cachée », « En attente », « Floue », « Nette »). Pour une révélée : bouton **Transposer à la pochette** (Task 7) — remplacé par « Photo n°N » une fois fait — et **Recacher** (`juger(id,'cache')`). Section absente si le lieu n'a aucune empreinte.

- [ ] **Step 1:** Implémenter. **Step 2:** typecheck + `npm test` complet → PASS.
- [ ] **Step 3:** Vérifier à l'écran avec la séance de référence dev (« Référence dev — La scierie ») : poser une empreinte (Task 6 si déjà faite, sinon par `window.jdr.empreintes.add` dans la console), une lampe UV en main d'un PJ, tourner le pion → l'alerte apparaît une fois ; Flou → la ligne passe « Floue ».
- [ ] **Step 4:** Commit `feat(empreintes): alerte et liste au paravent`.

### Task 6: Le bloc « Lampe UV » en mode plan

**Files:**
- Create: `src/renderer/src/mj/chasse/CalqueEmpreintes.tsx` (`useEmpreintes`, `CalqueEmpreintes`, `VoletEmpreintes`) sur le modèle de `CalquePassages.tsx`
- Modify: `src/renderer/src/mj/modules/Places.tsx` (outil `'empreinte'` à côté de `'mesure'` : `choisirOutil`, Échap, indications de la barre du haut, calque, volet ; bloc dans l'onglet « Objets et PNJ » juste sous « Zones de chasse », l.~4196, même condition `p.construit`)
- Create: `resources/empreintes/.gitkeep` ; Modify: `src/main/vault.ts` (hôte `jdr://empreintes/<fichier>` comme `jdr://construction`), `electron-builder.yml` (`extraResources` : `resources/empreintes`)
- Modify: `src/main/ipc/index.ts`, `src/preload/index.ts` : `empreintes:galerie` → `{ fichier: string; url: string }[]` (PNG/WebP de `resources/empreintes`) ; `empreintes:adopter(fichier)` → `itemId` (copie dans `dossierDeLApp(null, 'Empreintes UV')` via `importInto`, puis `itemByPath` ; réutilise l'item s'il existe déjà) ; `empreintes:lampe` → crée l'objet « Lampe UV » (`addObjet` + `updateObjet` avec l'effet `{ tete: 'Éclaire', detail: '5 m 30°', teinte: TEINTE_UV }`).
- Test: ajouter à `src/main/db/test/empreintes.test.ts` : `adopter` deux fois le même fichier → même `itemId`.

Comportement :
- Le bloc : galerie de vignettes (pack livré) + « Choisir dans la bibliothèque… » (sélecteur d'images existant de la campagne) + bouton « Ajouter une lampe UV à la réserve ». Choisir une image arme l'outil ; chaque clic sur le plan pose une empreinte avec cette image. Galerie vide : phrase « Aucune image livrée — prends-en une dans la bibliothèque ».
- Le calque, visible quand l'outil est armé : toutes les empreintes du plan (cachées comprises) avec leur image et une pastille d'état ; glisser pour déplacer ; clic pour sélectionner → dans le volet : changer l'image, supprimer.
- Ctrl+Z : relire sur `jdr:defait`.

- [ ] **Step 1:** test `adopter` → FAIL → implémenter → PASS.
- [ ] **Step 2:** Implémenter le bloc, le calque, le volet.
- [ ] **Step 3:** typecheck + `npm test` → PASS ; à l'écran : poser, déplacer, changer l'image, supprimer, Ctrl+Z.
- [ ] **Step 4:** Commit `feat(empreintes): poser les empreintes en mode plan`.

### Task 7: Révélation à la table et au téléphone, transfert à la pochette

**Files:**
- Modify: `src/renderer/src/shared/Slide.tsx` (`Framed` : couche `empreintesVues` **au-dessus** de l'ombre, à côté de `piecesVues`, l.~2300 ; image carrée de côté `taille * nat.w` centrée sur (x,y), `filter: blur(…)` si `flou`, halo violet en `drop-shadow`)
- Modify: `src/main/mobile.ts` (`/api/calque` : remapper `empreintes[].url` comme les images d'objets)
- Modify: `src/renderer/src/mobile/Mobile.tsx` (`Plan` : au-dessus de l'ombre, les empreintes révélées découpées par un `clipPath` = union des `faisceauxUv(calque, yeux, w, h)` — `yeux` = tous les pions du lieu, le sien en pose prédite comme `yeux` l.~3538)
- Modify: `src/main/ipc/index.ts`, `src/preload/index.ts`, `src/main/empreintes.ts` : `empreintes:transposer(id, png: Uint8Array)` → `{ photo: number }`
- Modify: `src/main/db/repos/pochette.ts` : `ongletEmpreintes(): number` (le trouve ou le crée, sur le modèle de `suivreInventaires` l.~365)
- Modify: `src/renderer/src/mj/components/Empreintes.tsx` (le bouton Transposer)

Transfert :
- Côté paravent : charger l'image, dessiner sur un canvas 1024×1180 une photo au fond sombre (image 1024×1024, `ctx.filter = 'blur(18px)'` si floue), bandeau du bas « Photo n°{N} — {pièce} » ; le numéro vient d'un premier appel `empreintes:numero(id)` → `numeroterPhoto` ; puis `toBlob('image/png')` → `empreintes:transposer(id, octets)`.
- Côté main : si une photo de cette empreinte est déjà dans la pochette, ne rien ajouter ; sinon `ecrireImageDeLApp(dossierDeLApp(null,'Empreintes UV'), 'Photo n°{N} — {pièce}.png', octets)`, `itemByPath`, `addDoc(itemId, null, ongletEmpreintes())`, `setDocVisible(doc, true)`, puis `mobile.broadcast()` et `display.versMj('pochette:changee', null)`. La règle « pas de doublon » s'appuie sur la colonne `empreinte.pochette_item_id` (migration 109) : renseignée au premier transfert, elle fait refuser les suivants. `copierLieu` la remet à NULL.
- Test (repo/moteur) : `transposer` deux fois → un seul document dans l'onglet « Empreintes UV » ; l'onglet est créé une fois.

- [ ] **Step 1:** test transfert → FAIL → implémenter → PASS.
- [ ] **Step 2:** Couches table et téléphone.
- [ ] **Step 3:** typecheck + `npm test` → PASS ; à l'écran (dev + un téléphone/navigateur sur l'adresse mobile) : Flou puis Net, la table montre l'empreinte, le téléphone ne la montre que dans le faisceau ; Transposer → document « Photo n°1 — … » dans l'onglet « Empreintes UV » du téléphone.
- [ ] **Step 4:** Commit `feat(empreintes): révélation et pochette`.

### Task 8: Version et notes

**Files:** `package.json` (1.18.0), `RELEASE_NOTES.md`

- [ ] **Step 1:** `git log v1.17.0..HEAD --oneline` (ou la dernière étiquette existante) pour couvrir tout ce qui a changé.
- [ ] **Step 2:** Réécrire `RELEASE_NOTES.md` (marqueur `<!-- version: 1.18.0 -->`, sections Nouveautés / Améliorations / Corrections, écrit pour le MJ). **Le faire valider par l'utilisateur ; ne pas publier.**
- [ ] **Step 3:** Commit `chore: 1.18.0 — empreintes UV`.
