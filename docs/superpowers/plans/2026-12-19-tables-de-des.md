# Tables de dés — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un onglet « Tables » au Paravent où le MJ lance sur des tables de dés préparées dans les Paramètres, séance par séance, avec des types d'effets configurés par la campagne.

**Architecture:** Logique pure (tirage, plages, note) dans `src/shared/tablesDes.ts`. Stockage SQLite (migration 114) et dépôt `src/main/db/repos/tablesDes.ts`, exposés en IPC `tablesDes:*` et dans le preload sous `window.jdr.tablesDes`. Deux vues React : la rubrique « Tables de dés » des Paramètres et le composant `TablesParavent` branché dans `COTES` de `Pupitre.tsx`. Le tirage se fait dans le processus principal, qui tient l'historique et les « déjà sortis ».

**Tech Stack:** Electron, React 18, TypeScript, better-sqlite3, vitest (via `node scripts/vitest-electron.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-19-tables-de-des-design.md`

## Global Constraints

- Tout le texte visible est en français, avec l'apostrophe typographique ’ comme dans le reste de l'app.
- La migration prend l'id **114** : 111 à 113 existent déjà dans l'arbre de travail, non commitées.
- **Aucun commit par tâche.** La branche `fleches-pion` porte du travail non commité de Jules dans les mêmes fichiers (`schema.ts`, `types.ts`, `ipc/index.ts`, `preload/index.ts`, `Pupitre.tsx`, `reinitialiser.ts`, `ReinitSeance.tsx`, `timeline.ts`, `app.css`). On ne commite qu'à la fin, si Jules le décide. Ne jamais faire `git stash`, `git checkout --` ou `git add` sur ces fichiers.
- Dés permis : `[4, 6, 8, 10, 12, 20, 100]`, 20 par défaut.
- Couleurs des types : `'rouge' | 'ambre' | 'vert' | 'bleu' | 'violet' | 'gris'`.
- Au plus **60** tirages gardés par séance.
- Le tirage n'envoie rien vers l'écran des joueurs, les téléphones ou la table `roll`.
- Vérification de chaque tâche : `npm run typecheck`, puis les tests nommés.

## Review Focus

1. **Une table sans ligne, ou dont aucune ligne ne couvre le chiffre tiré** : « Pas deux fois le même » ne doit pas boucler sans fin, et le tirage affiche « Aucune ligne pour N ». Le test est dans la tâche 1.
2. **Un type d'effet supprimé alors qu'il sert encore** : l'effet s'affiche sans type (texte gris, sans préfixe) et ne fait pas planter le rendu. Les tests sont dans les tâches 1 et 2.
3. **Un dé changé après la saisie des lignes** (d20 vers d6) : les lignes au-delà de 6 ne sortent jamais, l'avertissement de plages les signale, et rien ne plante. Le test est dans la tâche 1.
4. **Une séance supprimée** : ses groupes, tables et tirages partent avec elle, et les types restent. Le test est dans la tâche 2.
5. **Espace tapé dans un champ** (recherche, note) pendant que l'onglet Tables est ouvert : pas de tirage. Vérification manuelle dans la tâche 6.

---

### Task 1: Logique partagée des tables

**Files:**
- Create: `src/shared/tablesDes.ts`
- Test: `src/shared/tablesDes.test.ts`

**Interfaces:**
- Produces:
```ts
export const FACES_TABLE = [4, 6, 8, 10, 12, 20, 100] as const
export type CouleurEffet = 'rouge' | 'ambre' | 'vert' | 'bleu' | 'violet' | 'gris'
export const COULEURS_EFFET: { id: CouleurEffet; nom: string }[]   // noms : Rouge, Ambre, Vert, Bleu, Violet, Gris
export interface TypeEffet { id: number; ord: number; nom: string; couleur: CouleurEffet; prefixe: boolean; explication: string }
export interface EffetLigne { typeId: number | null; texte: string }
export interface LigneTable { de: number; a: number; titre: string; description: string; effets: EffetLigne[] }
export interface GroupeDes { id: number; sessionId: number; ord: number; nom: string }
export interface TableDes { id: number; sessionId: number; groupeId: number; ord: number; nom: string; note: string; faces: number; lignes: LigneTable[]; sortis: number[] }
export interface ContenuDes { groupes: GroupeDes[]; tables: TableDes[] }
export interface TirageDes { id: number; sessionId: number; tableId: number | null; tableNom: string; n: number; titre: string; at: string }
export interface ResultatTirage { n: number; ligne: LigneTable | null; tirage: TirageDes; table: TableDes }
export function ligneDe(lignes: LigneTable[], n: number): LigneTable | null
export function tirer(t: Pick<TableDes, 'faces' | 'lignes' | 'sortis'>, sansRepetition: boolean, rand?: () => number): { n: number; ligne: LigneTable | null; sortis: number[] }
export function controlerPlages(faces: number, lignes: LigneTable[]): { manquants: number[]; chevauches: number[]; horsDe: number[] }
export function effetAffiche(e: EffetLigne, types: TypeEffet[]): { texte: string; couleur: CouleurEffet | null; prefixe: string | null }
export function noteEnParagraphes(note: string): { gras: boolean; texte: string }[][]
```

- [ ] **Step 1: Write the failing tests** in `src/shared/tablesDes.test.ts`:
  - `ligneDe` : avec des lignes `{de:1,a:2}` et `{de:3,a:3}`, 2 donne la première, 3 la seconde et 4 donne `null`.
  - `tirer` avec `rand = () => 0` sur un d20 donne `n === 1` ; avec `rand = () => 0.999`, `n === 20`.
  - `tirer` sans répétition : lignes `{de:1,a:10}` et `{de:11,a:20}`, `sortis: [1]`, et un `rand` qui rend 0 puis 0.6 → `n === 13`, `sortis` devient `[1, 11]`.
  - `tirer` sans répétition quand toutes les lignes sont dans `sortis` : le compte repart, et `sortis` rendu vaut `[ligne.de]`.
  - `tirer` sur `lignes: []` sans répétition : rend un `n` entre 1 et `faces`, `ligne === null` et `sortis` inchangé, sans boucler.
  - `tirer` avec `lignes: [{de:1,a:5}]` sur un d20 et un `rand` qui rend toujours 0.9 : il finit (au plus 200 essais), `n === 19` et `ligne === null`.
  - `controlerPlages(6, [{de:1,a:3},{de:3,a:4},{de:8,a:8}])` → `{ manquants: [5, 6], chevauches: [3], horsDe: [8] }`.
  - `effetAffiche` : type `prefixe: true` nommé « Choc » → `prefixe === 'Choc'` ; `prefixe: false` → `prefixe === null` ; `typeId` inconnu ou `null` → `{ couleur: null, prefixe: null }`.
  - `noteEnParagraphes('**Les chats.** Rien de fort\n\nSuite')` → `[[{gras:true,texte:'Les chats.'},{gras:false,texte:' Rien de fort'}],[{gras:false,texte:'Suite'}]]` ; un `**` sans fermeture reste du texte normal.

- [ ] **Step 2: Run them to verify they fail**

Run: `node scripts/vitest-electron.mjs src/shared/tablesDes.test.ts`
Expected: FAIL, module introuvable.

- [ ] **Step 3: Implement `src/shared/tablesDes.ts`**

`tirer` : `n = 1 + Math.floor(rand() * faces)`. Sans répétition, on relance tant que la ligne trouvée a son `de` dans `sortis`, avec au plus 200 essais. Si toutes les lignes sont déjà sorties, on repart de `[]` avant de tirer. On n'ajoute `ligne.de` à `sortis` que si une ligne a été trouvée. Une ligne simple est un retour à la ligne normal dans un paragraphe ; une ligne vide sépare deux paragraphes.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node scripts/vitest-electron.mjs src/shared/tablesDes.test.ts`
Expected: PASS.

---

### Task 2: Base, dépôt et duplication de séance

**Files:**
- Modify: `src/main/db/schema.ts` (ajouter la migration 114 en fin de `MIGRATIONS`)
- Create: `src/main/db/repos/tablesDes.ts`
- Modify: `src/main/db/repos/timeline.ts` (dans `dupliquerSeance`, juste après la copie de `sm_evenement`)
- Test: `src/main/db/test/tablesDes.test.ts`

**Interfaces:**
- Consumes: les types et `tirer` de la tâche 1.
- Produces (dans `repos/tablesDes.ts`) :
```ts
export function listTypes(): TypeEffet[]
export function ecrireType(t: Omit<TypeEffet, 'id' | 'ord'> & { id?: number }): TypeEffet[]
export function effacerType(id: number): TypeEffet[]
export function rangerTypes(ids: number[]): TypeEffet[]
export function usagesType(id: number): number          // nombre d'effets qui le citent, toutes séances
export function contenu(sessionId: number): ContenuDes   // groupes et tables triés par ord, id
export function ecrireGroupe(g: { id?: number; sessionId: number; nom: string }): ContenuDes
export function effacerGroupe(id: number): ContenuDes    // emporte ses tables
export function rangerGroupes(sessionId: number, ids: number[]): ContenuDes
export function ecrireTable(t: Omit<TableDes, 'id' | 'ord' | 'sortis' | 'sessionId'> & { id?: number }): ContenuDes  // sessionId lu dans le groupe ; changer groupeId déplace la table en fin du groupe cible
export function effacerTable(id: number): ContenuDes
export function rangerTables(groupeId: number, ids: number[]): ContenuDes
export function copierTable(id: number, versSessionId: number): void
export function tirer(tableId: number, sansRepetition: boolean, rand?: () => number): ResultatTirage
export function tirages(sessionId: number): TirageDes[]  // du plus récent au plus ancien
export function effacerTirages(sessionId: number): number // vide aussi les sortis des tables de la séance ; rend le nombre de tirages effacés
export function copierTablesSeance(srcId: number, dstId: number, suite: boolean): void
```

Migration 114 : trois tables, en suivant le style commenté de la migration 88 (`sm_evenement`).
- `effet_type` (id, campaign_id NOT NULL → campaign ON DELETE CASCADE, ord, nom, couleur TEXT, prefixe INTEGER, explication TEXT NOT NULL DEFAULT '').
- `de_groupe` (id, campaign_id, session_id NOT NULL → game_session ON DELETE CASCADE, ord, nom).
- `de_table` (id, campaign_id, session_id NOT NULL → game_session ON DELETE CASCADE, groupe_id NOT NULL → de_groupe ON DELETE CASCADE, ord, nom, note TEXT NOT NULL DEFAULT '', faces INTEGER NOT NULL DEFAULT 20, lignes TEXT NOT NULL DEFAULT '[]' en JSON de `LigneTable[]`, sortis TEXT NOT NULL DEFAULT '[]').
- `de_tirage` (id, session_id NOT NULL → game_session ON DELETE CASCADE, table_id → de_table ON DELETE SET NULL, table_nom, n, titre, at TEXT).

Elle ajoute aussi les index sur `(session_id, ord)` et `de_tirage(session_id, id)`.

- [ ] **Step 1: Write the failing tests** in `src/main/db/test/tablesDes.test.ts`, sur le modèle de `empreintes.test.ts` (`ouvrirBaseEssai`, `seance`, `activer`) :
  - « types : créer, ranger, effacer » : après deux `ecrireType`, `rangerTypes([b, a])` rend `[b, a]` ; `effacerType(a)` laisse `[b]`.
  - « un type effacé laisse ses effets intacts » : une table dont un effet a `typeId: a` ; après `effacerType(a)`, `contenu(s).tables[0].lignes[0].effets[0]` vaut toujours `{ typeId: a, texte: 'Moyen −5' }`, et `usagesType(a)` valait 1 avant.
  - « une table appartient à la séance de son groupe » : `contenu(s2)` ne voit pas la table de `s`.
  - « effacer un groupe emporte ses tables ».
  - « copierTable va dans le groupe du même nom, créé au besoin » : la première copie crée le groupe « Colère » dans `s2`, la seconde le réutilise (un seul groupe) ; la copie a `sortis: []`, et modifier la copie ne change pas l'original.
  - « tirer note l'historique et les sortis » : avec `rand = () => 0`, `tirer(t, true)` rend `n === 1` ; `tirages(s)[0]` a `n: 1`, `tableNom`, `titre` ; `contenu(s).tables[0].sortis` vaut `[1]`.
  - « l'historique garde 60 tirages » : 65 `tirer`, puis `tirages(s).length === 60`.
  - « effacerTirages vide l'historique et les sortis » : retour 2 après deux tirages ; ensuite `tirages(s)` est vide et `sortis` vaut `[]`.
  - « supprimer la séance emporte tout sauf les types » : `DELETE FROM game_session WHERE id = ?` vide `de_groupe`, `de_table` et `de_tirage` pour elle, et `listTypes()` garde son type.
  - « dupliquerSeance copie les tables ; la suite garde les tirages » : en appelant `copierTablesSeance(s, s2, false)`, `s2` a ses tables, avec `sortis: []` et aucun tirage ; avec `copierTablesSeance(s, s3, true)`, on retrouve les mêmes `sortis` et les tirages (rattachés aux copies des tables).

- [ ] **Step 2: Run them to verify they fail**

Run: `node scripts/vitest-electron.mjs src/main/db/test/tablesDes.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the migration and `repos/tablesDes.ts`**

Tout est filtré par `activeCampaignId()`, comme dans `smEvenements.ts`. Après chaque tirage, on supprime les tirages de la séance au-delà des 60 plus récents. `at` est en ISO (`new Date().toISOString()`).

- [ ] **Step 4: Call `copierTablesSeance(srcId, nid, suite)` in `dupliquerSeance`** (`timeline.ts`), dans la transaction, juste après le bloc `sm_evenement`.

- [ ] **Step 5: Run the tests**

Run: `node scripts/vitest-electron.mjs src/main/db/test/tablesDes.test.ts src/main/db/test/schema.test.ts src/main/db/test/duplication.test.ts`
Expected: PASS.

---

### Task 3: IPC, preload, annulation et réinitialisation

**Files:**
- Modify: `src/main/ipc/index.ts` (à côté des canaux `sm:*`, vers la ligne 1274)
- Modify: `src/preload/index.ts` (à côté de `sm:`, vers la ligne 332)
- Modify: `src/main/defaire.ts` (`MODULES` et `CANAUX_HORS`)
- Modify: `src/shared/types.ts` (`ChoixReinit`)
- Modify: `src/main/reinitialiser.ts`
- Modify: `src/renderer/src/mj/components/ReinitSeance.tsx`
- Modify: `src/main/db/test/cloisonnement.test.ts` (ajouter `tiragesTables: false` aux littéraux `ChoixReinit`)
- Test: `src/main/db/test/tablesDes.test.ts` (ajout)

**Interfaces:**
- Consumes: le dépôt de la tâche 2.
- Produces : `window.jdr.tablesDes` avec les mêmes noms et signatures que le dépôt, en promesses, sauf `rand` qui n'est pas exposé. Canaux : `tablesDes:listTypes`, `tablesDes:ecrireType`, `tablesDes:effacerType`, `tablesDes:rangerTypes`, `tablesDes:usagesType`, `tablesDes:contenu`, `tablesDes:ecrireGroupe`, `tablesDes:effacerGroupe`, `tablesDes:rangerGroupes`, `tablesDes:ecrireTable`, `tablesDes:effacerTable`, `tablesDes:rangerTables`, `tablesDes:copierTable`, `tablesDes:tirer`, `tablesDes:tirages`, `tablesDes:effacerTirages`.
- Produces : `ChoixReinit.tiragesTables: boolean` ; le retour de `reinitialiser` gagne `tirages: number`.

- [ ] **Step 1: Write the failing test** (dans `tablesDes.test.ts`) : « la réinitialisation vide les tirages et garde les tables ». Après un `tirer`, `reinitialiser({ ...tousFaux, tiragesTables: true })` rend `tirages: 1`, `tirages(s)` est vide et `contenu(s).tables.length` reste 1. `tousFaux` est le littéral de `cloisonnement.test.ts`, tout à `false`.

- [ ] **Step 2: Run it to verify it fails**

Run: `node scripts/vitest-electron.mjs src/main/db/test/tablesDes.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**
  - Les canaux IPC et le preload.
  - Dans `defaire.ts` : `tablesDes: 'Tables de dés'` dans `MODULES`, et `'tablesDes:tirer'`, `'tablesDes:effacerTirages'` dans `CANAUX_HORS`.
  - `ChoixReinit.tiragesTables` avec la doc « Les tirages des tables de dés de la séance active, et leurs « déjà sortis ». » ; dans `reinitialiser`, `if (c.tiragesTables) tirages = tablesDes.effacerTirages(sid)`.
  - `ReinitSeance.tsx` : la ligne `{ k: 'tiragesTables', nom: 'Vider les tirages des tables', aide: 'Les derniers tirages et les « déjà sortis ». Les tables restent.' }` juste après `journalJets`, et `tiragesTables: true` dans `DEFAUT`.

- [ ] **Step 4: Run the tests and the typecheck**

Run: `npm run typecheck && node scripts/vitest-electron.mjs src/main/db/test/tablesDes.test.ts src/main/db/test/cloisonnement.test.ts`
Expected: PASS, et aucune erreur de type.

---

### Task 4: L'affichage d'un effet et d'une note

**Files:**
- Create: `src/renderer/src/mj/components/tablesDes/Effet.tsx`
- Modify: `src/renderer/src/styles/app.css` (classes préfixées `td-`)

**Interfaces:**
- Consumes: `effetAffiche`, `noteEnParagraphes`, `TypeEffet`, `EffetLigne`, `COULEURS_EFFET` (tâche 1).
- Produces:
```tsx
export function Effet({ e, types }: { e: EffetLigne; types: TypeEffet[] }): JSX.Element  // <span class="td-eff td-eff-<couleur|sans>">Choc · Moyen −5</span>
export function Note({ texte }: { texte: string }): JSX.Element                          // paragraphes, <strong> pour le gras
export function PastilleCouleur({ couleur }: { couleur: CouleurEffet }): JSX.Element
```

- [ ] **Step 1: Implement the three components and their CSS**

Les couleurs reprennent l'essai : rouge `#3a1f1a` / `#f1b3a5` / `#6b3328`, vert `#1d2a1c` / `#b5dcb1` / `#3d5c3a`, bleu `#1b2430` / `#b3cbe2` / `#36506b`. Ambre, violet et gris sont du même ordre, accordés aux variables du thème de `app.css`. Sans type : texte `var(--mute)` sans fond.

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: aucune erreur.

---

### Task 5: La rubrique « Tables de dés » des Paramètres

**Files:**
- Create: `src/renderer/src/mj/components/parametres/rubriques/tablesDes.tsx`
- Create: `src/renderer/src/mj/components/tablesDes/EditeurTable.tsx`
- Modify: `src/renderer/src/mj/components/parametres/registre.tsx` (type `Rubrique`, `RUBRIQUES` juste après `sante`, `REGLAGES`)
- Modify: `src/renderer/src/styles/app.css`

**Interfaces:**
- Consumes: `window.jdr.tablesDes` (tâche 3), `Effet` et `PastilleCouleur` (tâche 4), `controlerPlages` et `FACES_TABLE` (tâche 1).
- Produces: la rubrique `'tables'`, que l'onglet du Paravent ouvre avec `ouvrirParametres('tables')`. Après chaque écriture, l'événement fenêtre `jdr:tables-des` est émis.

Rubrique : `{ id: 'tables', nom: 'Tables de dés', icone: <IconDie />, quoi: 'Les tables qu’on lance au Paravent, séance par séance, et les types d’effets qu’elles citent.' }`.

Elle déclare deux réglages pleins :
- `tables.types` « Types d’effets », avec les mots `['type', 'effet', 'couleur', 'légende', 'choc', 'prix']` ;
- `tables.liste` « Les tables de la séance », avec les mots `['tables', 'dés', 'd20', 'tirage', 'aléatoire', 'palier', 'colère', 'copier', 'séance']`.

- [ ] **Step 1: Implement « Types d’effets »**

Une liste rangeable (même geste de rangement que `smEvenements.tsx`). Chaque type a un nom, un choix de couleur parmi les 6 pastilles, une case « Nom devant le texte », une explication sur plusieurs lignes et un bouton Supprimer. Quand `usagesType(id) > 0`, Supprimer demande confirmation dans l'app (pas de `window.confirm`) : « N effets citent ce type. Ils resteront, sans type. »

- [ ] **Step 2: Implement « Les tables de la séance »**
  - Le sélecteur de séance se comporte comme dans `smEvenements.tsx` : par défaut la séance active.
  - Les groupes : ajouter, renommer, ranger, supprimer. La suppression d'un groupe qui a des tables est confirmée.
  - Dans chaque groupe, les tables repliées par défaut, avec Ajouter une table.
  - `EditeurTable` contient :
    - le nom, le dé (choix dans `FACES_TABLE`), le groupe (choix pour déplacer) et la note sur plusieurs lignes ;
    - les lignes : de, à, titre, description, effets (choix du type ou « Sans type », plus le texte, ajouter ou retirer), ajouter, retirer et ranger une ligne. Une ligne neuve commence juste après la dernière plage ;
    - sous les lignes, l'avertissement `controlerPlages`, discret, quand il y a quelque chose : « Sans ligne : 5, 6 · En double : 3 · Au-delà du d6 : 8 » ;
    - « Copier vers une séance… » (les autres séances de la campagne) et Supprimer la table.
  - L'enregistrement suit le motif de `smEvenements.tsx`. On écoute aussi `jdr:defait` pour relire.

- [ ] **Step 3: Typecheck and run the settings search tests**

Run: `npm run typecheck && node scripts/vitest-electron.mjs src/renderer/src/mj/components/parametres/chercher.test.ts`
Expected: PASS.

---

### Task 6: L'onglet « Tables » du Paravent

**Files:**
- Create: `src/renderer/src/mj/components/tablesDes/TablesParavent.tsx`
- Modify: `src/renderer/src/mj/modules/Pupitre.tsx` (`COTES`, l'union du `useRetenu('cote', …)`, le compteur sous le nom, la branche du `pane-body`)
- Modify: `src/renderer/src/styles/app.css`

**Interfaces:**
- Consumes: `window.jdr.tablesDes` (tâche 3), `Effet` et `Note` (tâche 4), `ouvrirParametres` (registre), `useStore((s) => s.session)`.
- Produces: `export function TablesParavent(): JSX.Element` ; `COTES` gagne `{ id: 'tables', nom: 'Tables', aide: 'les tables de dés de la séance', Icone: IconDie }` en dernier.

- [ ] **Step 1: Implement `TablesParavent`**, de haut en bas, comme dans la spec (« Au Paravent ») :
  - les pastilles par groupe ; la table choisie est retenue avec `localStorage` sous la clé `paravent.tableDes` (même famille que `useRetenu`) ;
  - la `Note` ;
  - le bouton « Lancer le d<faces> » et la case « Pas deux fois le même », retenue sous `paravent.tableDes.sansRepetition`, cochée par défaut ;
  - le résultat : un dé hexagonal qui tourne 0,5 s (le `clip-path` et l'animation de l'essai), le nom de la table, le titre, la description et les `Effet`. Sans effet : « Aucun effet chiffré ». Sans ligne : « Aucune ligne pour N » ;
  - « Voir la table » déplie la table complète, avec la ligne tirée surlignée ;
  - « Derniers tirages » : le chiffre, le titre, l'heure (`heureLocale` de `@shared/heure`) et le nom de la table, plus le lien « effacer » qui appelle `effacerTirages` ;
  - la légende repliable : les types que citent les tables de la séance, avec pastille, nom et explication en `Note` ;
  - une séance sans table : « Aucune table de dés pour cette séance. » avec un bouton « Préparer les tables » qui appelle `ouvrirParametres('tables')` ;
  - relecture à chaque changement de séance et sur l'événement `jdr:tables-des` ;
  - Espace lance quand ce composant est monté, sauf si `document.activeElement` est un `INPUT`, un `TEXTAREA`, un `SELECT` ou un élément `contenteditable`. On appelle `preventDefault`, et on ignore la répétition de touche (`e.repeat`).

- [ ] **Step 2: Wire it in `Pupitre.tsx`**

Le compteur affiche `${n} tables`, ou `1 table` au singulier. Pour obtenir `n`, `TablesParavent` expose `onCompte?: (n: number) => void`, ou bien `Pupitre` relit `contenu`. Les deux conviennent : c'est au constructeur de choisir.

- [ ] **Step 3: Typecheck and run all tests**

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 4: Manual check in the app** (`npm run dev`, séance « Référence dev — La scierie »)
  - créer deux types, un groupe et une table de 3 lignes, dont une avec un type ensuite supprimé ;
  - au Paravent : lancer au bouton puis à Espace, et vérifier que Espace dans le champ de recherche (Ctrl+K) ne lance pas ;
  - « Pas deux fois le même » fait sortir les 3 lignes avant toute répétition ;
  - l'historique survit à un redémarrage ;
  - Réinitialiser la séance le vide ;
  - Ctrl+Z annule la dernière modification d'une table dans les Paramètres ;
  - l'écran des joueurs ne bouge pas pendant un tirage.

---

### Task 7: Les tables de la séance 5 dans la base de la campagne

Une opération faite une seule fois sur les données de Jules, pas du code de l'app. Les scripts vont dans le dossier scratchpad de la session, pas dans le dépôt.

**Files:**
- Create (scratchpad): `extraire-seance5.mjs`, qui lit le HTML de l'essai, évalue le littéral `SEANCES` dans `node:vm` et écrit un JSON au format de la tâche 1 (`<b>`/`</b>` deviennent `**`, `e: [[type, texte]]` devient `{ typeId, texte }`)
- Create (scratchpad): `ecrire-seance5.py`, qui insère ce JSON avec `sqlite3`, en une transaction

Cible : `D:\Documents\JDR\Campagnes\Chasse aux fantômes\.ecran-du-maitre\projet.db`, séance **id 9**.

- [ ] **Step 1: Préalables**

L'app de développement a déjà tourné une fois avec la migration 114 (vérifier que la ligne `id = 114` existe dans `migration`). L'app est fermée. On copie `projet.db` en `projet.avant-tables.db` à côté de l'original.

- [ ] **Step 2: Les types**

S'il n'existe pas encore de types du même nom, on crée Choc (rouge, nom devant), Prix (rouge, nom devant), Bonus (vert, sans nom) et Info (bleu, sans nom). L'explication de Choc reprend mot pour mot la légende de l'essai :
« Le joueur peut résister. Il lance d20 + mod. VLT (isolé −3, lumière près de lui +2) :
· 20 naturel : aucune perte, et +5 SM
· 12 ou plus : la moitié (arrondie au-dessus)
· moins de 12 : toute la perte
· 1 naturel : toute la perte, et encore −5
Tailles : petit −3, moyen −5, gros −10, terreur −15. Perte de 10+ d’un coup : folie passagère possible. »
Les autres explications : Prix « Perte automatique, sans jet, jamais de folie. », Bonus « Un gain pour les joueurs. », Info « Un indice ou un rappel pour le MJ. ».
Correspondance : `choc` → Choc, `prix` → Prix, `ok` → Bonus, `info` → Info.

- [ ] **Step 3: Les groupes et les tables**

On crée Exploration (Palier 1, Palier 2, Palier 3) et Colère (Colère 0, Colère 1-2, Colère 3-4, Colère 5) dans la séance 9, en d20. Le script refuse d'écrire si la séance 9 a déjà un groupe de l'un de ces noms.

- [ ] **Step 4: Vérifier**

Relire en lecture seule. On doit trouver 2 groupes, 7 tables, et pour chaque table des lignes qui couvrent 1 à 20 sans trou (`controlerPlages` vide, recalculé en Python). Ensuite, ouvrir l'app sur la séance 5 et lancer une fois sur « Palier 1 ».
