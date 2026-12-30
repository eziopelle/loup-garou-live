# Loup-Garou Live

Application web temps réel pour jouer au Loup-Garou dans une vraie maison : chaque joueur est seul dans une pièce avec son téléphone, le MJ pilote depuis un ordinateur, et la TV du salon affiche le plan, les mises en scène et, la nuit, les rôles pour les morts.

## Organisation

| Dossier | Contenu | Jalon |
|---|---|---|
| `packages/engine` | Moteur de jeu pur : machine à états, rôles en plugins, vues filtrées | M1 |
| `apps/server` | Worker + Durable Object Cloudflare (une partie = un objet, WebSocket, SQLite, alarmes) | M2 |
| `apps/web` | PWA React + Vite : `/join`, `/play`, `/mj`, `/plan`, `/tv` | M2 |

## Commandes

```bash
pnpm install
pnpm test        # tests unitaires + 1 000 parties simulées
pnpm sim         # 10 000 parties simulées (critère de fin de M1)
pnpm typecheck

pnpm dev:server  # serveur Cloudflare local (wrangler) sur http://localhost:8787, PWA comprise
pnpm dev:web     # en parallèle : PWA en rechargement à chaud sur http://localhost:5173
E2E_URL=http://127.0.0.1:8787 pnpm --filter @lg/server test   # essai de bout en bout contre le serveur local
pnpm run deploy:check  # vérifie que le déploiement passerait, sans rien envoyer
pnpm run deploy        # déploiement sur Cloudflare (offre gratuite), voir DEPLOIEMENT.md
                       # (« pnpm deploy » sans « run » lance une autre commande de pnpm)
```

## Écrans

- `/` : accueil (rejoindre, ou créer une partie en tant que MJ)
- `/join/:code` : code ou QR, pseudo, selfie compressé sur le téléphone
- `/play/:code` : téléphone du joueur (reconnexion automatique par jeton)
- `/mj/:code` : MJ (QR code, joueurs en direct, salles, composition, timers, lancement ; en partie : pause, ajout de temps, passer une étape, tuer, ressusciter, journal lisible et téléchargeable)
- `/plan/:code` : le plan seul (QR code géant au lobby, pièces et occupants, morts au salon, timer, pause, plein écran)
- `/tv/:code` : TV du salon, depuis l'ordinateur du MJ (l'écran affiché en permanence : plan, mises en scène du salon, et la nuit, quand seuls les morts regardent, rôles et positions)

La musique sort de `/tv` et suit la partie (nuit, Sorcière, fin du vote, vote validé, victoire), au hasard le reste du temps ; le MJ peut lancer n'importe quel morceau depuis la barre en bas de son écran. Morceaux et moments : `apps/web/src/playlist.ts` ; fichiers `.mp3` locaux, jamais dans le dépôt (voir DEPLOIEMENT.md).

La carte affiche le vrai plan de la maison si `apps/web/public/maison.json` existe (fichier local, jamais dans le dépôt : voir DEPLOIEMENT.md), sinon un schéma avec le salon au centre.

## Le moteur en bref

- `createEngine()` renvoie `reduce(état, commande, heure)` et `tick(état, heure)` : fonctions pures, horloge injectée, aucune dépendance réseau.
- Chaque étape a une **deadline absolue** ; un `tick` tardif rattrape les étapes échues à leur heure prévue (reprise après redémarrage).
- Un rôle = un fichier dans `packages/engine/src/roles/`, inscrit dans `roles/index.ts`. Le moteur ne connaît aucun rôle par son nom.
- Les vues (`playerView`, `planView`, `spectatorView`, `mjView`) sont calculées à partir de l'état : un joueur ne reçoit jamais le rôle d'un autre joueur vivant.
