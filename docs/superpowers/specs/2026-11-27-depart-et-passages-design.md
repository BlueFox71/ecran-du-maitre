# Point de départ et passages entre plans

## Pourquoi

Au Jardin de Jade, le rez-de-chaussée et le sous-sol sont deux plans. Un joueur qui
emprunte l'escalier caché doit se retrouver au sous-sol sans que le MJ ait à déplacer
son pion à la main ; le MJ veut seulement en être prévenu.

## Ce qui a été décidé (avec l'utilisateur)

- **Point de départ** : un par plan. Au Paravent, le MJ y pose un joueur (« X au
  départ ») ou tout le groupe (« Tout le groupe au départ », rangé en cercle).
- **Passage** : un point avec un rond, qui mène à un autre plan.
- C'est le **joueur, sur son téléphone**, qui déplace son pion. Arrivé dans le rond d'un
  passage, il voit la question (« Descendre ? ») avec Oui / Non.
- **Oui** : son pion passe aussitôt sur l'autre plan, **sans validation du MJ** ; le MJ
  reçoit seulement une notification (« X passe à « Sous-sol » »).
- Le plan à l'écran ne change pas : le joueur ne voit plus rien (son pion n'est plus sur
  le plan montré) tant que le MJ ne met pas l'autre plan à l'écran. Les autres joueurs
  restent sur leur plan. Comportement actuel conservé, sans option.
- **Arrivée** : sur le passage du plan d'arrivée qui ramène d'où l'on vient (l'escalier
  dans l'autre sens), sinon au point de départ de ce plan.

## Choix faits par le développeur

- Un rond qui reste occupé ne repose pas la question : elle revient seulement après
  être sorti du rond (comme pour les portes). Le joueur arrivé sur l'escalier de retour
  n'a donc pas « Monter ? » tout de suite.
- La question se déduit du nom des plans (sous-sol, rez-de-chaussée, n-ième étage,
  grenier) : « Descendre ? », « Monter ? », sinon « Aller à « X » ? ». Le MJ peut
  l'écrire lui-même.
- Le rond se compte en part de la largeur du plan (comme un son posé), 4 % par défaut.
- Points et passages vivent sur le plan (l'étage pour une pièce découpée), se recalent
  quand le terrain d'un plan construit s'agrandit, entrent dans Ctrl+Z.
- Sans départ ni passage de retour à l'arrivée, le passage est refusé : le joueur est
  prié de demander au MJ, et le MJ reçoit un message d'erreur.

## Où

- Données : table `passage` (migration 106), `src/main/db/repos/passages.ts`,
  logique pure `src/shared/passages.ts`.
- Téléphone : `src/main/mobile.ts` (`surveillerPassage`, `/api/passage`),
  `src/renderer/src/mobile/Mobile.tsx` (bandeau Oui / Non).
- Mode plan : outil « Passages » (touche D) et onglet « Passages » du volet,
  `src/renderer/src/mj/components/CalquePassages.tsx`.
- Paravent : boutons dans la réserve de pions, `src/main/passages.ts` (`poserAuDepart`).
