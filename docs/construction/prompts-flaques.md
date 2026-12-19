# Prompts — flaques d'eau

Une planche de flaques, au format habituel (**1536 × 1024**, fond **magenta pur**), dans le
style réaliste des maisons hantées (*Chasse aux fantômes*). Elles se posent sur n'importe
quel sol : parquet, carrelage, béton, terre.

Déjà dans la construction : `flaque-sang` et `empreintes-sang` (Enquête › Indices),
`tache-huile` (Ville › Voirie), et les sols `eau`, `eau-ruines` et `eau-polluee`. Aucun id
ci-dessous n'est déjà pris.

**Transparence** : une flaque opaque ferait autocollant posé sur le plan. La découpe les
rend semi-transparentes (`opacite`), pour que le sol se devine dessous. Le prompt demande
donc une eau **foncée et lisse**, avec des reflets clairs : c'est le contraste qui fait
l'eau, une fois le sol visible au travers.

⚠ Le détourage enlève le rose : pas de reflet rose ni violet, pas d'irisation arc-en-ciel.

## 1. `lot 76.png` — flaques d'eau (4 × 3) ✅ fait (2e essai, les 12 gardées)

### 1er essai (`Planche de flaques d'eau réalistes.png`) : à refaire

- On voit un **tube néon** reflété dans presque toutes les flaques : c'est le « reflection of
  a ceiling light » du prompt. Posé sur un plan, ce reflet ne correspond à aucune lampe.
- Un **bourrelet brillant et épais** fait tout le tour de chaque flaque : on dirait du gel en
  relief plutôt qu'un film d'eau à plat.
- Les contours sont tous des nuages festonnés, presque identiques.
- Case 8 : un trait sombre en relief le long du bord droit (le bas de la porte).
- Bien venus : les empreintes, les gouttes, les ondes, la boue, les feuilles.

### Prompt (2e essai) ✅

Plus de néon, des flaques à plat. Les flaques débordent de leur case de grille :
chacune a sa `zone` dans `decouper.ts`. Sans thème, elles se proposent dans tous les décors.

```
Create ONE image, 1536x1024, a sprite sheet of 12 separate WATER PUDDLE assets for a
top-down tabletop RPG battle map of a modern haunted house (realistic hand-painted
digital art, finely detailed, like premium battle map assets).

BACKGROUND: solid pure magenta (#FF00FF) everywhere around the items. ABSOLUTELY NO
pink, magenta, purple or violet inside an item: no pink or purple reflections, no
rainbow sheen. Items do not touch or overlap; leave at least 40 pixels of clear magenta
between items.

CAMERA AND STYLE: strictly orthographic, straight down (90°), no perspective. Each
puddle is a THIN FLAT FILM of water lying on the floor, completely flat, like a wet
stain: NO raised rim, NO bevel, NO bulging edge, NO 3D thickness, NO gel or glass look.
The water is dark, still and slightly glossy (deep blue-grey to near black), with only
a SOFT DIFFUSE SHEEN: a few vague pale smudges of light, blurry and shapeless.
ABSOLUTELY NO REFLECTIONS OF ANYTHING: no lamp, no neon tube, no light fixture, no
window, no ceiling, no sky, no room, no silhouette, no sharp highlight lines. The edge
of each puddle is irregular and natural, each one a different shape (some jagged, some
elongated, some splashed), never a scalloped cloud outline, never a perfect circle. The
edge simply fades into a slightly darker damp line. NO floor texture around or under
the puddle: only the water itself on magenta. Flat even lighting from directly above:
NO cast shadows, NO glow. No text, no letters, no numbers, no logos, no grid. No
people, no feet, no objects except where described.

ITEMS, 3 rows of 4, left to right, each filling most of its cell:
Row 1 (clear water):
1. A small puddle of clear dark water, roughly oval with a few small bumps.
2. A medium irregular puddle of clear dark water, with two or three uneven lobes and a
   couple of small separate splashes beside it.
3. A large wide irregular puddle of clear dark water, spreading in several uneven
   lobes, with small satellite splashes around.
4. A long narrow trickle of water running in a slightly winding line, wider at one
   end, lying horizontally, like water that has flowed along the floor.
Row 2 (living water):
5. A puddle with soft concentric ripple rings in the middle, as if a drop just fell
   into it from the ceiling, a few tiny droplets around.
6. A scattering of separate flat water drops and small splashes of various sizes, as
   left by dripping from the ceiling, grouped in a loose round cluster.
7. A trail of 6 wet bare footprints in a line, walking from left to right, each print
   a flat wet mark of dark water (heel, sole and toes clearly readable), small drips
   between them.
8. A flat band of water seeping out from under a door: one perfectly straight long edge
   at the TOP (nothing drawn there, no door, no line, no frame, the water simply stops
   on a straight line) and an irregular lobed edge at the bottom, lying horizontally.
Row 3 (dirty water):
9. A muddy brown puddle: opaque dark brown muddy water with lighter brown silt edges.
10. A puddle of stagnant greenish murky water with a few small floating dead leaves
    (brown and ochre) and bits of debris.
11. A puddle of dark water with a thin layer of floating grey dust and a few drifting
    flakes, looking old and still, as in an abandoned house.
12. A large irregular puddle of dark water with a rusty orange-brown tint spreading
    from its edges, as dripping from an old pipe.
```

| Case | id | Nom | Largeur (cases) | Découpe |
|---|---|---|---|---|
| 1 | `flaque-petite` | Petite flaque d'eau | 0,6 | opacité 0,8 |
| 2 | `flaque-moyenne` | Flaque d'eau | 1,2 | opacité 0,8 |
| 3 | `flaque-grande` | Grande flaque d'eau | 2,5 | opacité 0,8 |
| 4 | `filet-eau` | Filet d'eau | 2 | opacité 0,8 |
| 5 | `flaque-ondes` | Flaque où tombe une goutte | 1 | opacité 0,8 |
| 6 | `gouttes-eau` | Gouttes d'eau | 0,8 | opacité 0,85 |
| 7 | `empreintes-mouillees` | Empreintes de pas mouillées | 2 | opacité 0,85 |
| 8 | `eau-sous-porte` | Eau qui filtre sous une porte | 1,2 | opacité 0,8 |
| 9 | `flaque-boue` | Flaque de boue | 1,2 | opacité 0,9 |
| 10 | `eau-croupie` | Eau croupie | 1,5 | opacité 0,85 |
| 11 | `flaque-poussiere` | Flaque d'eau poussiéreuse | 1,2 | opacité 0,85 |
| 12 | `flaque-rouille` | Flaque d'eau rouillée | 1,8 | opacité 0,85 |

Aucune ne bloque le pas ni la vue. Rangement (`rangement.json`) : sans thème (tous les décors),
famille **Déco et objets** ; rayon **Indices** pour les empreintes mouillées, nouveau rayon
**Flaques** pour les onze autres (à ajouter aux rayons de « Déco et objets » dans `FAMILLES`,
`src/shared/constructionAssets.ts`, avant « Effets »).

### Après la génération

1. Copier l'image de `D:\Téléchargements` vers `docs/construction/planches/lot 76.png`,
   puis la supprimer des Téléchargements.
2. Déclarer la planche dans `outils/construction/decouper.ts` (`fond: 'magenta'`,
   `cols: 4`, `rows: 3`, `opacite` par case), et chaque id dans
   `resources/construction/rangement.json`.
3. Découper : `npx vite-node outils/construction/decouper.ts`, puis vérifier que les
   entrées du catalogue déjà présentes n'ont pas changé.
