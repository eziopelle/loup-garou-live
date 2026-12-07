# Loup-Garou Live

Application web temps réel pour jouer au Loup-Garou dans une vraie maison : chaque joueur est seul dans une pièce avec son téléphone, le MJ pilote depuis un ordinateur, et une TV affiche le plan public (et la vue spectateurs pour les morts).

## Organisation

| Dossier | Contenu | Jalon |
|---|---|---|
| `packages/engine` | Moteur de jeu pur : machine à états, rôles en plugins, vues filtrées | M1 |
| `apps/server` | Worker + Durable Object Cloudflare (une partie = un objet, WebSocket, SQLite, alarmes) | M2 |
| `apps/web` | PWA React + Vite : `/join`, `/play`, `/mj`, `/plan`, `/spectateurs` | M2 |

## Commandes

```bash
pnpm install
pnpm test        # tests unitaires + 1 000 parties simulées
pnpm sim         # 10 000 parties simulées (critère de fin de M1)
pnpm typecheck
```

## Le moteur en bref

- `createEngine()` renvoie `reduce(état, commande, heure)` et `tick(état, heure)` : fonctions pures, horloge injectée, aucune dépendance réseau.
- Chaque étape a une **deadline absolue** ; un `tick` tardif rattrape les étapes échues à leur heure prévue (reprise après redémarrage).
- Un rôle = un fichier dans `packages/engine/src/roles/`, inscrit dans `roles/index.ts`. Le moteur ne connaît aucun rôle par son nom.
- Les vues (`playerView`, `planView`, `spectatorView`, `mjView`) sont calculées à partir de l'état : un joueur ne reçoit jamais le rôle d'un autre joueur vivant.
