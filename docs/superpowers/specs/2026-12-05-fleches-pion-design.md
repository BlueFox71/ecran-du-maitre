# Déplacer un pion aux flèches — conception

*5 décembre 2026*

## Pourquoi

Le disque de pilotage (on pousse, le pion marche tant qu'on pousse, à l'allure
du plan) est remplacé par des **flèches** : un appui, un pas. Le déplacement
devient précis et prévisible, au téléphone comme au poste du MJ, et l'on voit
d'avance par où l'on ne passe pas.

## Ce qui change pour l'utilisateur

Partout où il y a aujourd'hui le disque — **trois endroits** :

1. le détail d'un pion, côté MJ (`mj/components/PilotePion.tsx`, section
   « Piloter » de `DetailPion.tsx`, deux occurrences) ;
2. la construction du plan, dans `mj/modules/Places.tsx` : l'**aperçu**
   (« Essayer au pilote », pion du MJ) et l'**essai** (le volet d'essai de la
   construction, pion d'essai) — tous deux via le composant `Pilote` ;
3. le pupitre du téléphone (`mobile/Mobile.tsx`, « le pupitre : un disque qui
   fait marcher, un anneau qui fait tourner »).

… le disque **et** l'anneau d'orientation sont remplacés par **deux roses de
flèches côte à côte** :

- **Rose « marcher »** — 8 flèches : ↑ ↓ ← → et les 4 diagonales ↖ ↗ ↙ ↘.
  Un appui = **un pas**. Le pion se tourne vers la direction du pas (↗ → cap 45°,
  → → 90°, etc. ; 0° = vers le haut, comme `rotation` aujourd'hui).
- **Rose « tourner »** — 8 flèches, plus petite, à côté. Un appui tourne le
  pion vers cette direction **sans le déplacer**.

### Le pas

- **Longueur** : la largeur d'un pion sur ce plan (la taille des pions du plan,
  `EchellePlan.pionPourcent`, ramenée à la carte — le téléphone la reçoit déjà
  comme `lieu.pion`, cf. `pionSurLaCarte` dans `main/mobile.ts`).
- **Calcul en pixels de la carte**, pas en fractions (la carte n'est pas
  carrée) : une diagonale fait un pas de même longueur qu'un pas droit
  (composantes × 1/√2).
- **Glissement** : le pion **glisse** jusqu'à sa nouvelle place en ≈ 250 ms
  (pas de téléportation). Un appui pendant le glissement *(décision du
  constructeur : enchaîner depuis la cible du pas en cours, ou l'ignorer —
  enchaîner est préférable, cela permet de taper vite)*.
- Le pivot de la rose « tourner » peut rester animé comme aujourd'hui (PIVOT
  180°/s) ou être instantané — au choix du constructeur, l'important est que
  ce soit rapide.

### Les murs

- Une flèche de marche est **grisée** (désactivée) quand le pion **ne peut pas
  avancer du tout** dans cette direction.
- Si un mur est à **moins d'un pas**, la flèche reste active et le pion avance
  **jusqu'au contact**.
- **Plus de glissement le long des murs** : chaque flèche va strictement dans sa
  direction. (Aujourd'hui `pasContraint` essaie la composante horizontale puis
  verticale quand la diagonale est bouchée — ce comportement est à éviter pour
  les flèches.)
- Côté MJ, **« Traverse les murs » coché** : aucune flèche grisée, le pas est
  fait en entier (borné au cadre 0.01–0.99 comme aujourd'hui).
- Les flèches grisées se **recalculent** quand le pion bouge, quand une porte
  s'ouvre ou se ferme, quand les murs changent.
- La rose « tourner » n'est jamais grisée.
- **Écran figé** (`etat.gele` au téléphone) : toutes les flèches sont grisées,
  comme le disque est inerte aujourd'hui.

- **Contact = le centre du pion**, avec le corps de collision actuel
  (`RAYON_PION`, marge 2 px) : on ne grossit pas le corps du pion. Le pion
  peut donc déborder visuellement sur le mur au contact, comme aujourd'hui —
  c'est ce qui garde les portes franchissables. Le téléphone, le poste et la
  construction utilisent **la même** géométrie (rayon, marge), sinon le poste
  accepterait un pas que le téléphone montre ailleurs.

### Aimant des portes (décidé)

Un pas fait ≈ 6 % du plan (`pionPourcent` par défaut), une porte 3 à 4 % : à
pas fixes, un pion qui longe un mur sauterait l'ouverture sans jamais tomber en
face, et le joueur au téléphone n'aurait aucun autre moyen de se placer.

Règle : quand un pas **passe devant une porte** — le pion est à portée de la
porte (de l'ordre d'un pas et demi de son segment) et le pas, projeté sur l'axe
du mur de la porte, **franchit le milieu de la porte** — le pas s'arrête
**pile en face du milieu de la porte** (même distance au mur qu'avant). Le pas
suivant vers la porte la traverse (si elle est ouverte).

- Concerne les **portes** posées sur le plan (`portes`, segments `a`–`b`),
  ouvertes **ou fermées** *(mon choix : s'arrêter devant une porte fermée
  permet au joueur d'utiliser « Ouvrir la porte » et au MJ d'être prévenu)*.
  Les simples trouées entre deux traits de mur ne sont pas détectées.
- Ne vaut que pour un pas qui longe : un pas qui va vers la porte ou s'en
  éloigne n'est pas aimanté.
- Fonction partagée (`src/shared/murs.ts`), testée, appliquée **avant** la
  contrainte des murs, identique aux trois endroits. Avec « Traverse les
  murs » côté MJ, l'aimant s'applique quand même *(mon choix : il ne gêne pas
  et aide à viser)*.

### Porte verrouillée (téléphone)

Aujourd'hui, buter sur une porte verrouillée affiche « Porte verrouillée : le
maître du jeu est prévenu. » (et le poste en est averti). Une flèche grisée ne
se tape pas : **le message doit rester**. *Mon choix* : quand une flèche est
grisée **à cause d'une porte verrouillée** droit devant, le message s'affiche
sous les roses tant que c'est le cas — ou au toucher de la flèche grisée, au
choix du constructeur, pourvu que le joueur sache pourquoi il est bloqué et
que le MJ soit prévenu comme aujourd'hui.

### Clavier (poste du MJ, *mon choix*)

Dans le détail d'un pion et dans l'aperçu/essai : les **touches flèches** et le
**pavé numérique** (8 2 4 6, et 7 9 1 3 pour les diagonales) font marcher.
Une flèche grisée l'est aussi au clavier.

### Ce qui disparaît

- **Le réglage d'allure** des plans, partout :
  - `AllurePions.tsx` (au Pupitre/Paravent, `Pupitre.tsx` l. ~1882) et
    l'événement `ALLURE_CHANGEE` ;
  - le bloc « Allure des pions » de l'échelle du plan dans `Places.tsx`
    (~l. 5212–5382, `onAllure`) ;
  - l'IPC `pions:allure`, le preload `pions.allure`, `poserAllure` dans
    `main/db/repos/echelle.ts`, `allure`/`allureReglee` dans `EchellePlan`,
    `ALLURE_DEFAUT/MIN/MAX` dans `shared/types.ts`, `allure` dans `lieuVu`
    (`main/mobile.ts`) et `lieu.allure` au téléphone (`ALLURE` de `Mobile.tsx`).
  - La colonne SQL `place.allure` **reste** en base (on ne supprime pas de
    colonne : migrations additives) ; elle n'est simplement plus lue.
- **La case « Regarder où il va »** du détail du pion : le pion regarde
  toujours où il va.
- **Les textes d'aide** qui parlent du disque, de pousser, de l'allure sont
  réécrits pour les flèches : la note du pupitre au téléphone (« Pousse le
  disque pour marcher, tire l'anneau pour te tourner… » → décrit les flèches,
  garde « Deux tapes sur le plan montrent un point à la table »), la note du
  `Pilote`, le bouton « Essayer au pilote » (libellé et `title`), la note de
  l'essai.

### Ce qui reste

- **« Traverse les murs »** au détail du pion (MJ).
- Le bouton **« tourne la tête dans le sens de sa marche »** de l'essai
  (`essai.marche`, `Murs.tsx`) : *mon choix* — il ne concerne plus que le
  glissé à la souris ; aux flèches, le pion se tourne toujours.
- Le glissé du pion **à la souris** sur le plan, partout où il existe.
- Côté serveur, le téléphone continue d'envoyer `x`/`y`/chemin et `cap` : le
  poste rejoue le chemin à travers les murs (`cheminContraint`). Un pas droit
  sans glissement passe la vérification du poste tel quel.
- Le pion « lissé » à la table (`shared/pionsLisses.ts`) : il interpole déjà les
  positions reçues ; à vérifier qu'un pas d'un pion en ≈ 250 ms reste fluide.

## Constructions

### Géométrie partagée (`src/shared/murs.ts`)

Deux fonctions nouvelles, testées (`murs.test.ts`), en pixels de la carte :

- `pasDroit(murs, de, cible, cadre, marge, rayon): Pt` — va de `de` vers
  `cible` **en ligne droite**, aussi loin que possible (même dichotomie que la
  fin de `pasContraint`, sans les essais en largeur/hauteur).
- `voiesOuvertes(murs, de, longueur, cadre, marge, rayon): boolean[8]` — pour
  chacune des 8 directions (ordre fixe, ex. N, NE, E, SE, S, SO, O, NO), le
  pion peut-il avancer d'**au moins un peu** (seuil : quelques pixels, ou une
  fraction du pas) ?

- `aimantPortes(portes, de, cible, longueurPas): Pt` — voir « Aimant des
  portes » : raccourcit la cible pour s'arrêter en face d'une porte longée.

Et la table des 8 directions (vecteur unitaire + cap en degrés) au même
endroit, pour que les trois interfaces parlent la même langue.

### Côté MJ (détail du pion)

Les pions vivent en fractions d'écran 16:9, les murs sur la carte : il faut
traduire (`pionVersPlan` / `planVersPionDuLieu`, côté `main`). Le plus simple :
le calcul se fait **dans le processus principal** :

- `pions:pas(id, direction, traverse)` → fait le pas (droit, contraint ou non),
  pose position **et** cap, rafraîchit la table, rend la nouvelle pose ;
- `pions:voies(id)` → les 8 booléens (pas d'un pion, depuis la pose actuelle).

Le glissement de 250 ms côté MJ : soit le main pose directement l'arrivée et la
table l'interpole (lissage existant), soit le renderer envoie des positions
intermédiaires — au constructeur de choisir ce qui donne un glissement visible
à la table **et** dans le détail.

### Construction du plan (aperçu et essai)

Tout se passe dans le renderer, qui a déjà `barrieresApercu` (murs en pixels de
la carte, portes comprises) et `natCarte`. Les deux boucles « pousse »
(`Places.tsx` ~l. 2662–2785) sont remplacées par un pas animé ; le composant
`Pilote` devient les deux roses. La longueur du pas vient de
`ech.pionPourcent` (attention : c'est un pourcentage **d'écran** ramené au
plan — reprendre le même calcul que `pionSurLaCarte` pour être cohérent avec
ce que voit le joueur).

### Téléphone

Le téléphone a déjà les murs (`barrieresPas`), les portes, `nat` et
`lieu.pion`. La boucle `battre` de la marche (~l. 3211–3339) n'a plus de
poussée continue : un appui fixe une cible, le pion glisse vers elle en
≈ 250 ms en envoyant ses positions au rythme existant (`pousser`, chemin,
`CADENCE_MS`). Les voies ouvertes se recalculent à chaque pose et à chaque
changement de murs/portes.

### Apparence

Deux grilles 3×3 (le centre vide ou portant un repère), la rose « marcher »
plus grande. Tailles tactiles confortables au téléphone (≥ 44 px par flèche
pour la rose de marche). Une flèche grisée se voit grisée (pas seulement
inactive). Suivre le style des boutons existants (`app.css`, `mobile.css`).

## Non-objectifs

- Pas de déplacement continu en maintenant le doigt.
- Pas de réglage de longueur de pas ni de vitesse.
- Pas de changement du glissé à la souris ni du système de murs lui-même.

## Laissé au constructeur

- Le dessin exact des flèches (caractères, SVG), la disposition fine.
- Enchaîner ou ignorer un appui pendant un glissement (enchaîner préféré).
- Le seuil exact de « ne peut pas avancer du tout ».
- Le découpage en composants (un composant `RosesFleches` partagé entre MJ et
  construction est naturel ; le téléphone a son propre CSS).
