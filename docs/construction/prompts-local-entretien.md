# Prompts — Jardin de Jade : le local d'entretien

La cabine « WC - Handicapé » du rez-de-chaussée devient un local d'entretien réservé au
personnel (décision du 17/12/2026) : la masse, les pieds-de-biche, les balais, les produits.
Une planche au format habituel (**1536 × 1024**, fond **magenta pur**), rangée dans
*Cuisine et bain › Entretien* (la masse dans *Déco et objets › Armes*, comme le pied-de-biche).

Déjà dans la construction, à réutiliser : `pied-de-biche` (posé deux fois), `seau`.

## `lot 78.png` — le local d'entretien (4 × 2)

ChatGPT n'a pas tenu la grille : chaque objet a sa `zone` dans `decouper.ts`.
Les balais sont dessinés debout, de face plutôt que de dessus.

```
Create ONE image, 1536x1024, a sprite sheet of 8 separate assets for a top-down tabletop
RPG battle map of a small STAFF-ONLY JANITOR'S CLOSET in a modern Chinese restaurant:
used, slightly worn, ordinary and functional.

BACKGROUND: solid pure magenta (#FF00FF) everywhere around the items. ABSOLUTELY NO
pink, magenta, purple or violet inside an item (use red, blue, green, yellow, white,
grey instead). Items do not touch or overlap; leave at least 30 pixels of clear magenta
between items.

CAMERA AND STYLE: strictly orthographic, straight down (90°), no perspective, no
visible sides or fronts: we see only the TOP of each object. Realistic hand-painted
digital art, finely detailed, like premium battle map assets. Flat even lighting from
directly above: NO cast shadows, NO glow. No floor, no walls around the items. No text,
no letters, no numbers, no logos, no labels, no grid. No people.

ITEMS, 2 rows of 4, left to right:
Row 1:
1. A grey galvanised metal utility shelving unit, long and narrow (about 8:3), seen from
   above, its top shelf crowded with cleaning supplies: white and blue plastic jugs of
   bleach and floor cleaner, spray bottles with red and green triggers, a stack of
   paper towel rolls, folded yellow and blue microfibre cloths.
2. The SAME grey metal shelving unit with different contents: a box of disposable
   gloves, a roll of black bin bags, stacked toilet paper packs, a blue bucket with
   sponges, a few spare light bulbs in boxes.
3. A janitor's cleaning cart, long (2:1): a grey plastic cart with a yellow mop bucket
   and wringer at one end (dirty grey water, a string mop standing in it), a black
   trash bag on a hoop at the other end, small trays with spray bottles and sponges.
4. A small bundle of cleaning tools standing upright in a corner, seen from above: the
   tops of a push broom, a floor squeegee and a dustpan with its brush, leaning
   together, their heads visible below them.
Row 2:
5. A low square stainless-steel janitor's mop sink, a chrome tap on the back edge, a
   little grey water and a drain in the bottom, water stains and limescale.
6. A heavy sledgehammer lying flat, very long and thin (9:2): long fibreglass handle in
   yellow and black with a rubber grip, a heavy dark steel head with chipped paint,
   dried grey plaster dust on the head.
7. A folded yellow plastic "caution wet floor" A-frame sign lying flat, only a generic
   black pictogram of a slipping figure, no letters.
8. A red metal toolbox, closed, slightly scratched, with a black handle on top.
```

| Case | id | Nom | Largeur (cases) | Bloque |
|---|---|---|---|---|
| 1 | `etagere-entretien` | Étagère d'entretien | 0,8 | P |
| 2 | `etagere-entretien-2` | Étagère de réserve | 0,8 | P |
| 3 | `chariot-menage` | Chariot de ménage | 0,67 | P |
| 4 | `balais-coin` | Balais et raclette | 0,33 | — |
| 5 | `vidoir` | Vidoir | 0,4 | P |
| 6 | `masse` | Masse | 0,6 | — |
| 7 | `panneau-sol-glissant` | Panneau « sol glissant » | 0,25 | — |
| 8 | `caisse-a-outils` | Caisse à outils | 0,35 | — |
