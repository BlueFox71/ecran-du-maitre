# Prompts — la galerie des empreintes UV

La galerie livrée avec l'app (`resources/empreintes/`) : ce que le MJ pose dans un plan
et que la lampe UV révèle. Cinq planches de six, soit **30 empreintes**.

## Ce que l'app attend

- Une empreinte est dessinée en **carré de 60 cm de côté** sur le plan, quelle que soit
  l'image. Chaque case de planche représente donc **60 × 60 cm de sol** : une main y
  occupe environ un tiers de la largeur, une traînée la traverse. On ne rogne pas la
  case, c'est elle qui donne l'échelle.
- **Fond noir pur** : à la découpe, la clarté devient l'opacité (comme les toiles
  d'araignée de la construction). Tout ce qui est noir disparaît, la lueur reste.
- Le flou (« Flou » dans l'alerte) est fait par l'app : on ne génère que la version nette.
- Le nom du fichier est celui que le MJ lit au survol dans la galerie.

## Comment s'y prendre

1. **Une seule conversation ChatGPT** pour les quatre planches. Colle d'abord le bloc de
   style, seul, et demande « Réponds juste OK, puis applique ce style à toutes les
   images que je te demanderai ».
2. Envoie ensuite les planches **une par une**. Si une planche dérive (fond gris ou
   texturé, cases de tailles inégales, sol dessiné, perspective de biais), réponds
   « Same rules: pure black background, strictly top-down, 3 × 2 equal square cells,
   no floor texture », puis régénère.
3. Télécharge en PNG dans `D:\Téléchargements` ; je les renomme `uv 1.png` … `uv 5.png`
   dans `docs/empreintes/planches/`, puis :

   ```
   npx vite-node outils/empreintes/decouper.ts
   ```

## Le bloc de style (à coller en premier)

```
STYLE RULES FOR EVERY IMAGE IN THIS CONVERSATION
- A sprite sheet of forensic traces as revealed by a UV blacklight, for a tabletop
  horror RPG (investigators searching a room with a UV lamp).
- Canvas 1536 × 1024, divided into an invisible grid of 3 columns × 2 rows of equal
  square cells (512 × 512 each). One trace per cell, centered in its cell, never
  crossing into a neighbouring cell. No visible grid lines, no borders.
- Each cell represents a 60 cm × 60 cm patch of floor seen from straight above
  (orthographic, 90°). Respect real-world scale inside that patch.
- Background: PURE BLACK (#000000) everywhere, perfectly uniform. No floor texture,
  no dust, no vignette, no noise, no gradient.
- The traces themselves: fluorescent residue glowing under UV light, cyan to pale
  blue-violet, brightest where the residue is thickest, with a soft faint halo.
  Realistic forensic look: partial, uneven, smudged, never clean vector shapes.
  Only the residue glows; nothing else is visible.
- No text, no labels, no watermark, no numbers, no people, no objects.
```

## Planche 1 — Mains (`uv 1.png`)

```
Sheet 1 of 5: HANDPRINTS. Left to right, top row then bottom row:
1. A single adult handprint, fingers spread, palm slightly smeared. About one third
   of the cell wide.
2. An adult handprint that slid downward: clear fingers at the top, then long smeared
   streaks below, as if someone fell and dragged their hand along the floor.
3. A small child's handprint, fingers together, slightly blurred. About one fifth of
   the cell wide.
4. Two adult handprints side by side, slightly overlapping, as if someone crawled or
   pushed themselves up from the floor.
5. Four fingertip streaks dragged in parallel lines across most of the cell, ending in
   blotches, like fingernails desperately scraping the floor.
6. A tight cluster of six or seven overlapping fingerprints with visible ridge
   patterns, in a small area near the centre, as on a door handle.
```

## Planche 2 — Pieds et pas (`uv 2.png`)

```
Sheet 2 of 5: FOOTPRINTS. Left to right, top row then bottom row:
1. One bare adult footprint, heel and five toes clearly visible, pointing upward.
   About 27 cm long on a 60 cm cell.
2. One small bare child's footprint, toes slightly splayed. About 15 cm long.
3. One men's shoe sole print with a worn zig-zag tread, the heel area fainter.
4. One woman's high-heel print: the front sole pad and a small separate square heel dot.
5. A short trail of three small bare footprints walking diagonally from bottom-left to
   top-right, left-right-left (child-sized, so they fit in the 60 cm cell).
6. A skid mark: a shoe sole print that slipped, the tread stretched into a long smear.
```

## Planche 3 — Griffures et bêtes (`uv 3.png`)

```
Sheet 3 of 5: CLAW MARKS AND ANIMAL TRACKS. Left to right, top row then bottom row:
1. Four parallel claw scratches, deep and uneven, running diagonally across most of
   the cell, thicker where the claws dug in.
2. Two sets of three claw scratches crossing each other in an X, frantic.
3. One single long, deep gouge with splintered, ragged edges, as if gouged by one huge
   talon.
4. Two large paw prints of a big canine (wolf-like), one above the other, with four toe
   pads, a heel pad and claw tips. Each about 12 cm wide.
5. One inhuman print: three long clawed toes spread like a giant bird's foot, with a
   heel spur. About 25 cm long.
6. One human-like handprint with abnormally long thin fingers ending in claw points,
   palm too narrow. About 40 cm long, unsettling.
```

## Planche 4 — Fluides et signes (`uv 4.png`)

```
Sheet 4 of 5: FLUIDS AND SIGNS. Left to right, top row then bottom row:
1. An irregular splatter: one main splash with radiating droplets of many sizes, like
   fluid that hit the floor from above.
2. A trail of round drops of decreasing size crossing the cell diagonally, as from a
   wound of someone walking.
3. A wiped stain: a large faint pool that someone cleaned, with wide curved cloth swipe
   marks still glowing, a cleaned crime scene.
4. A drag mark: a wide smeared band crossing the whole cell from top to bottom, as if a
   body or heavy sack had been pulled, with fingertip streaks along one edge.
5. A hastily finger-written word in an unknown, angular script, letters dripping,
   across the cell width.
6. A rough ritual circle drawn with a finger, symbols around the edge, partially
   wiped away on one side. The circle fills most of the cell.
```

## Planche 5 — Chat (`uv 5.png`)

Une patte de chat fait environ 4 cm : seule, elle serait minuscule dans la case de
60 cm. On la montre donc en pistes et en groupes.

```
Sheet 5 of 5: CAT TRACKS (a domestic cat, paw prints about 4 cm wide: four oval toe
pads above a three-lobed heel pad, no claw marks unless stated). Left to right, top row
then bottom row:
1. A straight walking trail of cat paw prints crossing the cell from bottom to top,
   each print placed almost in front of the previous one, slightly zig-zag.
2. A trail of cat paw prints walking diagonally from bottom-left to top-right.
3. A cluster of overlapping cat paw prints in one spot, as if the cat sat, turned
   around and kneaded the floor.
4. Cat paw prints that stepped in a small glowing puddle at the bottom of the cell and
   walk away from it toward the top, each print fainter than the previous one.
5. A leap: two pairs of cat paw prints, a group of four at the bottom and a group of
   four near the top, with an empty gap between them.
6. Fine cat claw scratches: several sets of thin parallel scratches, three or four
   short lines each, clustered as on a scratched floorboard.
```

## Les noms (ordre des cases)

| Planche | Cases 1 à 6 |
|---|---|
| `uv 1` | Main ouverte · Main qui glisse · Main d'enfant · Deux mains · Ongles qui raclent · Doigts sur une poignée |
| `uv 2` | Pied nu · Pied d'enfant · Semelle de chaussure · Talon aiguille · Petits pas · Semelle qui dérape |
| `uv 3` | Griffures · Griffures croisées · Entaille · Pattes de loup · Patte à trois doigts · Main griffue |
| `uv 4` | Éclaboussures · Gouttes · Tache essuyée · Traînée · Écriture inconnue · Cercle rituel |
| `uv 5` | Chat qui marche · Chat en diagonale · Chat assis · Chat dans une flaque · Chat qui saute · Griffes de chat |
