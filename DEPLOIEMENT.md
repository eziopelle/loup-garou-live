# Mettre Loup-Garou Live en ligne

Tout tourne sur **Cloudflare, offre gratuite** : pas de carte bancaire, pas de facturation possible. Si un quota est dépassé, Cloudflare refuse les requêtes jusqu'au lendemain, mais ne facture rien.

Compter 15 minutes la première fois. Ensuite, une mise à jour se fait avec une seule commande.

## 1. Une seule fois : préparer ton ordinateur

1. Installe **Node.js 22** (ou plus récent) depuis https://nodejs.org (version « LTS »).
2. Dans un terminal, active pnpm (il est fourni avec Node.js) :

   ```bash
   corepack enable
   ```

3. Récupère le projet et installe ses dépendances :

   ```bash
   git clone https://github.com/eziopelle/loup-garou-live.git
   ```

   ```bash
   cd loup-garou-live
   ```

   ```bash
   pnpm install
   ```

4. Crée un compte Cloudflare gratuit sur https://dash.cloudflare.com/sign-up (adresse e-mail et mot de passe, sans carte).

## 2. Mettre en ligne

```bash
pnpm run deploy
```

> Attention : tape bien `pnpm run deploy`. Sans `run`, `pnpm deploy` lance une autre commande de pnpm.

La première fois :
- ton navigateur s'ouvre pour te connecter à Cloudflare : clique sur **Allow** ;
- Cloudflare peut te demander de choisir un **sous-domaine `workers.dev`** (par exemple `victor`). Il sert pour toutes tes applications Cloudflare et ne pourra plus être changé facilement.

À la fin, la commande affiche l'adresse de l'app, par exemple :

```
https://loup-garou-live.victor.workers.dev
```

C'est cette adresse que tu ouvriras sur l'ordinateur du MJ. Les joueurs n'ont pas besoin de la retenir : ils scannent le QR code.

## 3. Vérifier que tout marche (5 minutes)

1. Sur l'ordinateur, ouvre l'adresse et clique sur **Créer une partie**.
2. Clique sur **Ouvrir le plan (TV)** : le QR code s'affiche en grand.
3. Scanne-le avec ton téléphone, entre un pseudo et prends le selfie. Ton joueur apparaît sur l'écran du MJ et sur le plan.

## 3 bis. Mettre les participants et leur photo (une seule fois)

Chaque participant peut avoir un compte avec sa photo. À l'arrivée, le téléphone demande « Es-tu l'un de ces participants ? » : on touche son nom, et c'est tout.

1. Crée une partie, puis, sur l'écran du MJ, ouvre **Participants du village**.
2. Clique sur **Importer des photos** et sélectionne toutes les photos d'un coup. **Le nom du fichier devient le prénom** : `Léa.jpg` crée le compte « Léa », `marie_claire.png` crée « Marie Claire ». Réimporter une photo met à jour le compte du même nom.
3. En haut du lobby, choisis **qui est le maître du jeu** : son nom et sa photo s'affichent sur la TV, sur les téléphones et sur ton écran.

Quelqu'un qui n'est pas dans la liste touche « Non, je ne suis pas dans la liste » et crée son compte avec un selfie. Les comptes restent d'une partie à l'autre.

Les photos sont gardées sur ton serveur Cloudflare, **pas dans le dépôt GitHub**, qui est public. La liste des prénoms et des photos n'est visible qu'avec un code de partie valide.

La première mise en ligne après cette version crée la base des comptes (migration `v2`) toute seule, sans rien à faire.

## 3 ter. Mettre les illustrations des rôles (facultatif)

1. Sur ton ordinateur, copie les images dans `apps/web/public/roles/`, nommées avec l'identifiant anglais du rôle : `werewolf.jpg`, `seer.jpg`, `witch.jpg`… La liste complète est dans `apps/web/public/roles/LISEZMOI.txt`.
2. Le dos de carte va dans `apps/web/public/card-back.jpg`.
3. Lance `pnpm run deploy`.

Ces images ne partent pas sur GitHub : `.gitignore` les exclut, parce que le dépôt est public. Garde-en une copie de ton côté. Un rôle sans image garde son illustration générée.

## 3 quater. Mettre le plan de la maison

1. Copie le fichier `maison.json` dans `apps/web/public/`.
2. Lance `pnpm run deploy`.
3. Dans le lobby du MJ, section **Salles**, touche les pièces où l'on joue, ou clique sur **Choisir … chambres pour moi**. Le **lieu de réunion** (vote, loups, Sorcière, morts) est la bibliothèque par défaut ; le menu juste au-dessus du plan permet d'en changer avant de lancer. Le plan s'affiche ensuite sur la TV, sur les téléphones et sur l'écran du MJ.

Comme les illustrations, ce fichier ne part pas sur GitHub : `.gitignore` l'exclut, parce que le dépôt est public et que le plan montre l'intérieur d'une vraie maison. Garde-en une copie. Il est en revanche servi par l'app en ligne, à toute personne qui en connaît l'adresse. Sans ce fichier, l'app affiche sa carte schématique.

Format : `{ "floors": [{ "name", "lvl", "rooms": [{ "id", "name", "type", "x", "y", "w", "h" }], "doors": [{ "room", "wall", "pos", "w", "kind" }] }] }`, en mètres. C'est celui de l'export de l'éditeur « Plan de la maison ».

## 3 quater bis. Mettre les musiques

1. Copie les fichiers `.mp3` dans `apps/web/public/music/` (les noms attendus sont dans `LISEZMOI.txt`, dans ce dossier).
2. Lance `pnpm run deploy`.
3. Pendant la partie, ouvre **📺 TV** et clique une fois sur la page : la musique ne sort que de cet écran. Le MJ la pilote avec la barre **🎵** en bas de son écran.

Comme les illustrations, ces fichiers ne partent pas sur GitHub. Pour changer le morceau d'un moment ou en ajouter un, modifie `apps/web/src/playlist.ts`.

## 3 quinquies. Tester seul avec le mode essai

1. Crée une partie sur l'ordinateur et ouvre **📺 TV** dans un autre onglet.
2. Rejoins la partie avec ton téléphone (ou un autre navigateur).
3. Dans le lobby du MJ, encart **Mode essai** : clique sur **+5 robots**. Ils apparaissent avec 🤖 sur l'écran du MJ.
4. Règle les rôles et lance la partie. Les robots votent et agissent au hasard, tout de suite. Si tous les loups sont des robots, ils choisissent eux-mêmes leur victime (pareil pour la Sorcière) ; sinon c'est à toi de saisir, comme MJ.
5. Utilise **Passer l'étape** pour avancer plus vite. **Retirer les robots** les enlève tous d'un coup, au lobby.

## 4. Mettre à jour plus tard

Quand une nouvelle version est fusionnée sur GitHub :

```bash
git pull
```

```bash
pnpm install
```

```bash
pnpm run deploy
```

Une mise à jour **pendant une partie** ne la casse pas : le serveur redémarre, la partie est relue depuis sa base, et les téléphones se reconnectent tout seuls en quelques secondes.

## 5. En cas de souci pendant une partie

- **Voir ce qui se passe sur le serveur** : tableau de bord Cloudflare → *Workers & Pages* → `loup-garou-live` → *Logs*. Ou, dans un terminal :

  ```bash
  pnpm --filter @lg/server exec wrangler tail
  ```

- **Un téléphone affiche un point rouge** (hors ligne) : il se reconnecte tout seul dès que le wifi revient. Sinon, recharger la page suffit : le joueur garde sa place.
- **L'ordinateur du MJ plante** : rouvre la même adresse dans le **même navigateur**. Sur l'accueil, le bouton « MJ de la partie XXXXXX » te ramène dans la partie. Le jeton du MJ est gardé dans ce navigateur : un autre navigateur ou un autre ordinateur ne peut pas reprendre la partie.

## 6. Avant la vraie soirée (critère de fin de M6)

- [ ] Au moins un **iPhone** et un **Android** parmi les joueurs.
- [ ] Le wifi atteint toutes les chambres. Sinon, les téléphones passent en 4G, ce qui marche aussi.
- [ ] Téléphones en silencieux, luminosité basse : l'app prévient par vibration.
- [ ] Sur iPhone, rester dans **Safari** pendant toute la partie, sans ajouter l'app à l'écran d'accueil en cours de route. Sur iPhone, l'app de l'écran d'accueil ne partage pas sa mémoire avec Safari, et le joueur perdrait sa place.
- [ ] La TV affiche le plan en plein écran (bouton « Plein écran »).
- [ ] Sur la TV, clique une fois sur **🔊 Activer le son** (les navigateurs bloquent le son tant qu'on n'a pas cliqué). Le son ne sort que de la TV : les téléphones vibrent.
- [ ] **Test de redémarrage** : pendant une nuit, relance `pnpm run deploy` depuis l'ordinateur. Le déploiement redémarre le serveur. La partie doit continuer sans perte : même étape, même temps restant, téléphones reconnectés.

## Quotas gratuits (largement suffisants)

| Ressource | Quota par jour | Une partie de 15 joueurs (ordre de grandeur) |
|---|---|---|
| Requêtes | 100 000 (messages WebSocket entrants comptés 20 pour 1) | quelques milliers |
| Durée d'exécution des Durable Objects | 13 000 Go-s | très en dessous |
| Stockage SQLite | 5 Go au total | moins de 2 Mo (photos comprises) |

Les données d'une partie (photos comprises) sont effacées automatiquement 2 jours après la dernière activité.
