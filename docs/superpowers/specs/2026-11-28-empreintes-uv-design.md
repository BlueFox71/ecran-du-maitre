# Empreintes UV — conception

*28/11/2026 — nouvel outil de chasse, à la suite des chantiers 1 (EMF, thermomètre) et 2 (spirit box, livre, planche, tarot).*

## Intention

Les joueurs fouillent les lieux à la lampe UV, comme de vrais enquêteurs : des traces
invisibles à l'œil nu (mains, pieds nus, griffures, traînées, écritures) n'apparaissent
que dans le faisceau bleu. Le MJ les cache à l'avance dans le plan, garde la main sur ce
qui est réellement vu (selon le jet du joueur), et peut en faire une pièce à conviction
rangée dans la pochette.

## Ce que ça donne en séance

1. **Préparation (MJ).** En mode plan, onglet Objets du volet, un bloc **« Lampe UV »**
   à côté de « Zones de chasse ». Une galerie d'images d'empreintes : le MJ en choisit une
   et clique sur le plan pour poser un **point empreinte**. Il peut le déplacer, changer son
   image, le supprimer ; Ctrl+Z suit comme pour le reste du plan. Les joueurs ne voient rien.
2. **Fouille (joueur).** Le joueur tient la lampe UV — un objet « Éclaire » en faisceau,
   lumière bleue — et l'allume depuis son téléphone. Dès que le faisceau allumé touche un
   point empreinte (les murs l'arrêtent, comme pour toute lampe), c'est détecté tout seul :
   le joueur n'a aucun geste à faire.
3. **Alerte (paravent).** Le MJ reçoit « *Personnage* éclaire une empreinte — *pièce* ».
   Il fait lancer le jet, puis choisit : **Ne pas montrer**, **Flou** ou **Net**.
4. **Révélation.** Avec Flou ou Net, l'empreinte apparaît :
   - sur le plan du téléphone du joueur, au sol, dans le faisceau bleu — elle disparaît
     quand la lampe ne l'éclaire plus ;
   - sur l'écran de la table, pour tout le monde, au même endroit, floue ou nette.
5. **Pièce à conviction.** Dans le volet du paravent, le MJ clique sur l'empreinte révélée,
   puis **« Transposer à la pochette »** : un document part dans la pochette, à toute la
   table, dans un onglet **« Empreintes UV »** créé tout seul la première fois. Il porte
   l'image de l'empreinte (floue si elle a été révélée floue), son **numéro de photo**
   (n°1, n°2… dans la séance) et la **pièce** où elle se trouve.

## Règles

- Une empreinte est jugée **une fois**. Flou ou Net : elle reste ainsi pour tous ceux qui
  l'éclairent ensuite, sans nouvelle alerte. Ne pas montrer : une lampe qui repasse —
  le même joueur ou un autre — redéclenche l'alerte (on peut retenter).
- Sur le téléphone, une empreinte révélée ne se voit que dans le faisceau d'une lampe UV
  allumée (celle de n'importe quel joueur présent dans le lieu, puisque tout le monde voit
  la lumière des autres). *[Mon choix : on suit la règle d'éclairage existante.]*
- Sur l'écran de la table, une empreinte révélée reste visible en permanence une fois
  révélée (c'est le récit partagé de la découverte). *[Mon choix — à confirmer en essai :
  on pourrait aussi ne la montrer que dans le faisceau.]*
- Le numéro de photo est attribué au moment du transfert dans la pochette, dans l'ordre,
  par séance. Transférer deux fois la même empreinte ne crée pas de doublon.

## Qu'est-ce qu'une lampe UV

*[Mon choix.]* Les teintes proposées pour la lumière d'un objet (effet « Éclaire ») gagnent
**« UV »** (bleu-violet). Un objet éclairant en teinte UV révèle les empreintes ; une lampe
ordinaire, même bleue, ne révèle rien. Le bloc « Lampe UV » du mode plan offre un bouton
**« Ajouter une lampe UV à la réserve »** qui crée la fiche : « Éclaire — 5 m 30° », teinte UV.

## Les images

- Une galerie de départ livrée avec l'app (images générées avec les prompts ci-dessous,
  fond transparent, vue de dessus, PNG carré).
- Le MJ peut aussi prendre une image de la bibliothèque de la campagne.
- Le flou est fait par l'app (filtre), pas par une seconde image.

### Prompts de génération

Style commun à ajouter à chaque prompt :
> *Top-down view, flat on the ground, isolated on a fully transparent background, glowing
> fluorescent residue as seen under a UV blacklight, cyan-violet glow, high contrast,
> realistic forensic look, no floor texture, no text, square PNG, 1024×1024.*

1. **Main ouverte** — a single adult handprint, fingers spread, smeared slightly at the palm.
2. **Main d'enfant** — a small child's handprint, slightly dragged downward.
3. **Pied nu** — one bare adult footprint, heel and toes clearly visible.
4. **Pas en série** — a trail of four bare footprints walking diagonally across the frame.
5. **Griffures** — four parallel claw scratches, deep and uneven.
6. **Traînée** — a long drag mark as if a body or heavy sack had been pulled, with
   fingertip streaks at the end.
7. **Éclaboussures** — irregular splatter of droplets and drips, like dried fluid.
8. **Écriture** — a hastily finger-written word in an unknown script, letters dripping.
9. **Cercle rituel** — a rough chalk-like circle with symbols around the edge, partially
   wiped away.
10. **Doigts sur une poignée** — several overlapping fingerprints clustered in a small area.
11. **Empreinte de semelle** — a shoe sole print with a worn tread pattern.
12. **Patte animale** — large paw prints of an unknown animal, three in a line.

## Non-objectifs

- Pas de jet de dé automatique : le MJ tranche, comme pour les autres outils.
- Pas d'appareil photo côté joueur ; le transfert est un geste du MJ.
- Pas d'empreintes sur un plan non bâti (comme les zones de chasse : plans construits seulement).
  *[Mon choix, par cohérence avec les zones de chasse ; à lever si gênant.]*

## Anti-objectifs

- Une empreinte qui apparaîtrait chez les joueurs sans que le MJ l'ait décidé.
- Une alerte qui se répète en boucle pendant qu'un joueur balaie la pièce (une alerte par
  empreinte en attente, pas une par mouvement).

## Laissé au constructeur

- Le stockage (avec la construction du plan comme les zones de chasse, ou table dédiée),
  à condition que les empreintes suivent la copie/import de séance et le Ctrl+Z.
- Le calcul « le faisceau touche le point », fait côté poste avec la même géométrie que
  l'éclairage existant (murs compris).
- La mise en page exacte du bloc « Lampe UV », de l'alerte et du document de pochette.
