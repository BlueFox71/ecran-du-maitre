# Tables de dés — conception

*19/12/2026. Ce document reprend dans l'app l'essai de Jules, une page HTML hors de l'app
(`D:\Documents\JDR\Campagnes\Chasse aux fantômes\Séance 5 - Le Jardin de Jade\MJ\Tables de dés.html`).*

## Intention

En séance, le MJ lance un d20 sur une table qu'il a préparée, par exemple « Palier 2 »
ou « Colère 3-4 », pour décider de ce que fait l'entité ou de ce qui arrive aux joueurs.
L'essai HTML a montré que l'idée marche. On la met là où le MJ joue, au **Paravent**, pour
ne plus jongler avec une page à part. Les tables se préparent dans les **Paramètres**,
séance par séance.

## Ce que ça donne

### Au Paravent : l'onglet « Tables »

- Un **cinquième onglet** dans la colonne de gauche, après Lieux, Chronologie, Annexes et
  Portables (`COTES` dans `Pupitre.tsx`). Nom : « Tables ». Aide : « les tables de dés de
  la séance ». Le compteur sous le nom affiche « N tables ».
- **Le tirage reste pour le MJ seul** : rien ne part vers l'écran des joueurs, les
  téléphones ou le journal des jets (`roll`). Le journal des jets reste celui des joueurs.
- Le contenu reprend l'essai, à l'échelle de la colonne :
  1. **Choisir la table** : les tables de la séance, rangées par groupe (titre du groupe,
     puis des pastilles, une par table). La table choisie est retenue d'une visite à
     l'autre (`useRetenu`, comme l'onglet ou l'annexe vue).
  2. **La note** de la table, sous les pastilles : quand la lancer, ce qui est permis.
  3. **Lancer** : un bouton bien visible, « Lancer le d20 » (ou le dé de la table, voir plus
     bas). La touche **Espace** lance aussi, mais seulement quand l'onglet Tables est
     ouvert et que le curseur n'est pas dans un champ de saisie.
  4. **Le résultat** : le chiffre tiré, sur un dé animé brièvement, puis le nom de la table,
     le titre de la ligne, la description et les effets. Un résultat sans effet affiche
     « Aucun effet chiffré ».
  5. **« Pas deux fois le même »** : une case. Cochée, un tirage qui retombe sur une ligne
     déjà sortie est relancé, jusqu'à ce que toutes les lignes soient sorties ; alors le
     compte repart de zéro. Ce compte est propre à chaque table.
  6. **Voir la table** : un bouton qui déplie toute la table, la ligne tirée surlignée.
  7. **Derniers tirages** : la liste des tirages de la séance, du plus récent au plus
     ancien. Chaque entrée affiche le chiffre, le titre, l'heure et le nom de la table.
     Un lien « effacer » vide la liste et remet à zéro les « déjà sortis ».
- Une séance sans table affiche une phrase et un lien vers la rubrique des Paramètres.

### Les effets et leurs types

Un effet reste **du texte que le MJ applique lui-même** : rien n'est retiré tout seul à la
santé mentale ni aux PV. Chaque effet a **un type, que le MJ configure lui-même** (choix
de Jules), en plus de son texte.

- **Un type d'effet** se définit par :
  - un **nom** (« Choc ») ;
  - une **couleur**, prise dans une petite palette fixe accordée au thème (rouge, ambre,
    vert, bleu, violet, gris) *[mon choix]* ;
  - une **case « nom devant le texte »** : cochée, l'effet s'affiche « Choc · Moyen −5 »,
    sinon seulement « Moyen −5 » *[mon choix, pour retrouver l'essai, où Bonus et Info
    n'avaient pas de préfixe]* ;
  - une **explication**, en texte libre : c'est elle qui forme la légende. Le MJ y écrit
    ce qu'il veut, par exemple la règle complète du jet de choc.
- Les types appartiennent **à la campagne**, pas à la séance *[mon choix : un « Choc »
  veut dire la même chose d'une séance à l'autre, et une table copiée vers une autre
  séance garde ainsi ses types sans rien recréer]*. Ils se configurent dans la même
  rubrique des Paramètres, dans un bloc « Types d'effets » au-dessus des tables : on peut
  en créer, en modifier, en ranger ou en supprimer. Si on supprime un type encore utilisé,
  la suppression est confirmée et ses effets deviennent « sans type » (texte gris, sans
  préfixe), sans être effacés.
- Un effet peut aussi être **sans type**.
- Au Paravent, une **légende** repliable au pied de l'onglet liste les types utilisés par
  la séance : la pastille de couleur, le nom, l'explication.

### Dans les Paramètres : la rubrique « Tables de dés »

- Une nouvelle rubrique, de la campagne et non du poste, sur le modèle de « Santé
  mentale : les événements » (`rubriques/smEvenements.tsx`) : un **sélecteur de séance**
  (par défaut la séance active), puis le contenu de cette séance.
- **Groupes** : on peut les créer, les renommer, les ranger, les supprimer. La suppression
  d'un groupe qui contient des tables est confirmée, et ses tables partent avec lui.
- **Tables** dans un groupe : nom, note, dé, lignes. On peut les créer, les renommer, les
  ranger, les supprimer, ou les déplacer vers un autre groupe.
- **Lignes** d'une table : plage (de, à), titre, description, effets (un type choisi
  dans la liste, ou aucun, plus un texte ; autant d'effets qu'on veut). On peut ajouter, supprimer et ranger les lignes. Un avertissement
  discret, qui n'empêche pas d'enregistrer, signale les trous ou les chevauchements de
  plages (« 7 n'est couvert par aucune ligne »). Au tirage, un chiffre sans ligne
  affiche « Aucune ligne pour 7 ».
- **Copier vers une séance** : sur chaque table, « Copier vers une séance… » avec la liste
  des autres séances de la campagne. La copie va dans le groupe **du même nom** de la
  séance cible, créé au besoin. Ensuite, elle vit sa propre vie : modifier l'une ne touche
  pas l'autre.
- La recherche des Paramètres trouve la rubrique (mots : tables, dés, d20, tirage,
  aléatoire, palier, colère).

### Le dé

*[Mon choix.]* Chaque table a son dé : d4, d6, d8, d10, d12, d20 ou d100, **d20 par
défaut**. Le bouton affiche « Lancer le d20 » et les plages des lignes vont de 1 à la
valeur du dé. Rien d'autre ne change.

### La note

La note se tape en texte simple. `**gras**` y donne du gras, et une ligne vide sépare deux
paragraphes. *[Mon choix : l'essai écrivait du HTML, qu'on n'injecte pas dans l'app.]*

## Les tables de la séance 5, prêtes à jouer

Les deux groupes de l'essai (Exploration : Paliers 1 à 3 ; Colère : 0, 1-2, 3-4 et 5),
avec toutes leurs lignes, sont **repris dans la séance 5 de la campagne « Chasse aux
fantômes »** (séance id 9, « Séance 5 - Le Jardin de Jade », la seule de ce nom dans
`.ecran-du-maitre/projet.db`), en écrivant dans son `projet.db` (voir la mémoire « construction en base »).
Il s'agit d'une opération faite une fois pour Jules, **pas d'une fonction de l'app** :
pas de bouton d'import.
Les `<b>…</b>` des notes deviennent `**…**`.
On crée aussi les quatre types de l'essai :
- **Choc**, rouge, nom devant, avec la règle complète de la légende (VLT, isolé −3,
  lumière +2, les seuils 20 / 12+ / <12 / 1, les tailles, la folie à 10+) ;
- **Prix**, rouge, nom devant ;
- **Bonus**, vert, sans nom devant ;
- **Info**, bleu, sans nom devant.

## Ce qui est gardé, et ce qui s'efface

- Groupes, tables, lignes : en base, liés à la séance (`session_id`, cascade à la
  suppression de la séance), comme `sm_evenement`.
- Les derniers tirages et les « déjà sortis » sont gardés en base avec la séance. Ils
  survivent à un redémarrage en pleine partie. On garde au plus 60 tirages.
- **Réinitialiser la séance** (`ReinitSeance` / `reinitialiser.ts`) gagne une case,
  « Tirages des tables », cochée par défaut, qui vide les tirages et les « déjà sortis ».
  Les tables restent.
- **Dupliquer une séance** (`dupliquerSeance`) emporte ses tables (copies). *[Mon choix :]*
  en mode « suite » (la partie continue), les tirages et les « déjà sortis » viennent
  aussi, comme le reste de l'état de jeu ; sinon, non.
- **Importer depuis une séance** (`importSeance.ts`, choix d'objets et de documents) :
  *[Mon choix :]* les tables n'y entrent pas. « Copier vers une séance… » fait ce travail.
- Annuler (Ctrl+Z, `defaire.ts`) : *[Mon choix :]* oui pour ce qu'on modifie dans les
  Paramètres (types, groupes, tables), comme pour les événements de SM ; non pour un
  tirage, qui fait partie du jeu.

## Hors champ

- Montrer un tirage aux joueurs (écran ou téléphone).
- Appliquer un effet tout seul (SM, PV).
- Les tables communes à toute la campagne : une table appartient toujours à une séance.
- Les tables à plusieurs dés (2d6) ou à sous-table imbriquée.
- L'import et l'export de fichiers de tables.

## Laissé au constructeur

La forme exacte des tables en base, les noms des canaux IPC, la mise en page fine de la
colonne et de la rubrique (dans le style existant du Paravent et des Paramètres),
l'icône de l'onglet (`IconDie` existe déjà).
