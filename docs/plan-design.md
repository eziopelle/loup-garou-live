# Loup-Garou Live — Plan d'amélioration graphique

*Direction artistique et UX · décembre 2026 · basé sur les captures `ecrans-finitions/` (branche `m8-vote-son`)*

> Résumé en une phrase : l'app fonctionne et a déjà une ambiance. Le prochain palier consiste à la **traiter comme une émission de télé** : un écran TV mis en scène et lisible à 3 m, des téléphones réduits à de simples manettes, une typographie plus sobre et un système de mouvement et de son unique.

---

## 1. Ce que font les meilleurs (recherche)

### 1.1 Émissions TV de jeux d'imposteurs

| Référence | Ce qu'ils font | À reprendre chez nous |
|---|---|---|
| **The Traitors (BBC / Studio Lambert)** | L'identité, signée TQ/Turquoise, s'appuie sur une typographie dérivée de Gill Sans avec des descendantes étirées « façon affiche de film d'horreur ». Le logo est une silhouette encapuchonnée « sinistre sans être menaçante », réutilisée partout (génériques, « Previously »). Elle reprend les codes de la version néerlandaise d'origine : table ronde, château, cérémonie. [Creative Bloq](https://www.creativebloq.com/design/branding/traitors-secrets-revealed-how-the-hit-shows-atmospheric-branding-was-created), [Creative Bloq – logo](https://creativebloq.com/news/the-traitors-uk-logo), [inkl](https://www.inkl.com/news/the-traitors-branding-is-murderously-good-design-experts-explain-why) | **Un seul signe fort**, répété dans tous les moments clés : notre logo Joueurs du XI sert de « sceau » à chaque transition. **Le rituel prime sur la décoration** : chaque élimination suit toujours la même chorégraphie, et c'est cette répétition qui fabrique la tension. |

### 1.2 Jeux et applis de groupe les mieux notés

| Référence | Ce qu'ils font | À reprendre |
|---|---|---|
| **Jackbox Games** | La TV est le centre de la pièce et le téléphone n'est qu'une manette (dessin, boutons, texte). Ils reprennent les conventions TV (timing narratif, transitions). Le téléphone affiche le logo quand il faut regarder la télé. L'appli reste compatible avec de vieux téléphones et l'appairage se fait par code ou QR. [Built In](https://builtin.com/media-gaming/jackbox-games-design-party-pack), [Netflix Tudum](https://netflix.com/tudum/articles/jackbox-games-party-essentials-news) | **Le téléphone dit « Regarde la TV 📺 »** pendant les moments collectifs (aube, verdict) au lieu de dupliquer le contenu. Une action par écran de téléphone. |
| **Among Us** | L'écran de réunion a été refait en 2021 : l'ancien n'acceptait pas 15 joueurs, et la nouvelle intro montre plus clairement **qui a convoqué et qui est mort**. [ComicBook](https://comicbook.com/gaming/news/among-us-new-meeting-screen), [Fandom](https://among-us.fandom.com/wiki/Among_Us), [UX Collective](https://uxdesign.cc/from-tasks-to-tricks-the-ux-of-among-us-d469b45dba22) | Une **grille de vote qui tient 15 joueurs** sans défiler. Les votants apparaissent en pastilles sur la carte du candidat (on le fait déjà, c'est la bonne idée). Un rappel clair de qui est mort. |
| **Wolvesville** | 4,5/5 (~6,5 k notes App Store). Écran de discussion avec jusqu'à 16 avatars visibles en même temps, slogan court et fort. Les critiques visent la monétisation, pas l'interface. [App Store](https://apps.apple.com/us/app/wolvesville/id1394503496) | Des **avatars denses et lisibles** en grille, des états très codés (mort, protégé, voté). |
| **Loups-Garous de Thiercelieux (appli officielle)** | Adaptation mobile, iPad. [App Store FR](https://apps.apple.com/FR/app/id1542355105) | Elle utilise un univers visuel sous droits : **on ne l'imite pas** (règle du projet). |
| **Kahoot!** | Musique de compte à rebours calée sur la durée de la question. Les utilisateurs se plaignent de ne pas pouvoir la couper ou la changer. [Support Kahoot](https://support.kahoot.com/hc/en-us/community/posts/115001072588-Ability-to-customize-or-disable-the-countdown-music) | Un **fond sonore de compte à rebours**, mais **toujours coupable** et réglable (on a déjà le bouton 🔊). |

### 1.3 Bonnes pratiques de référence

**Écran TV (« interface à 3 mètres »)**
- Marges de sécurité (overscan) : environ 5 % de l'écran. Android TV : 48 dp sur les côtés et 27 dp en haut et en bas. Apple tvOS : 60 pt en haut et en bas, 80 pt sur les côtés. [Android TV](https://developer.android.com/design/ui/tv/guides/foundations/design-for-tv), [Android – layouts](https://developer.android.com/training/tv/playback/compose/layouts), [Smashing Magazine](https://smashingmagazine.com/2025/09/designing-tv-principles-patterns-practical-guidance/)
- Préférer des polices sans empattement simples, **éviter les graisses fines**, ne pas descendre sous ~24 pt pour le texte courant. Ce plancher est un avis de praticien, pas une norme. [You.i TV](https://medium.com/you-i-tv/designing-for-10ft-ceeb202c1315)

**Accessibilité (WCAG 2.2)**
- Contraste : 4,5:1 pour le texte, 3:1 pour le grand texte et les composants d'interface. Les ratios sont les mêmes en mode sombre. [W3C 1.4.3](https://w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- Cibles tactiles : 24×24 px au minimum (AA), **44×44 recommandé** (AAA). [W3C 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)
- Mouvement : respecter `prefers-reduced-motion`. Remplacer les zooms et panoramiques (déclencheurs vestibulaires) par des fondus plutôt que tout couper, et ne jamais porter une information **uniquement** par l'animation. [web.dev](https://web.dev/learn/accessibility/motion), [MDN](https://developer.mozilla.org/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion), [WebKit](https://webkit.org/blog/7551/responsive-design-for-motion/), [Primer](https://primer.style/accessibility/design-guidance/motion-and-animation)

**Mode sombre**
- Selon NN/g, le mode sombre est un **choix esthétique** qui n'améliore pas l'utilisabilité en soi : les fondamentaux priment. Pour nous, c'est un choix d'ambiance (jeu de nuit dans une maison où l'on éteint les lumières) et il est justifié, mais il n'excuse pas les contrastes faibles. [NN/g](https://nngroup.com/articles/dark-mode-users-issues), [NN/g – dark mode](https://www.nngroup.com/articles/dark-mode/)

**Mouvement**
- Courbes Material 3 : *emphasized* `cubic-bezier(.05,.7,.1,1)` pour les entrées spectaculaires, *emphasized-accelerate* `cubic-bezier(.3,0,.8,.15)` pour les sorties, *standard* `cubic-bezier(.2,0,0,1)` pour l'interface. Durées de 200 à 600 ms : courtes et standard pour le fonctionnel, longues et *emphasized* pour le spectaculaire. [Material Components](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md), [Material – durée](https://m1.material.io/motion/duration-easing.html), [Atlassian](https://atlassian.design/foundations/motion/applying-motion)
- Le « juice » (GDC 2012, *Juice it or lose it*) consiste à ajouter un retour visuel et sonore à chaque action. Pour une secousse, viser 0,1 à 0,3 s : 30 ms passe inaperçu, 150 ms à forte amplitude devient flou. Chaque effet doit pouvoir se couper. [Wikipédia – Game feel](https://Www.wikipedia.org/wiki/Game_feel), [Game Developer](https://gamedeveloper.com/design/squeezing-more-juice-out-of-your-game-design-)

**Son**
- Des signaux courts sur les moments clés (question, réponse, compte à rebours, victoire), **avec parcimonie** : si chaque petite action a sa fanfare, plus rien n'est spécial. Pour la tension, un fond lent avec tic-tac. [Lesfm](https://lesfm.net/blog/game-show-sound-effect/)

*Non vérifié :* je n'ai pas trouvé d'analyse détaillée de la séquence de bannissement de The Traitors, ni de critique UX sérieuse de Wolvesville. Les rapprochements ci-dessus s'appuient sur les sources citées et sur l'observation.

---

## 2. Diagnostic de l'app actuelle

### Points forts (à garder)
1. **Une identité déjà cohérente** : vert forêt du logo, or pâle et rouge sang, avec des étoiles discrètes. On sent la nuit.
2. **Une vraie mise en scène TV** : salon nuit, aube en 3 temps (suspense, tambour, visage), verdict, coq. Peu d'applis amateurs vont aussi loin.
3. **Le vote en direct avec pastilles de votants** au-dessus des candidats : exactement le bon modèle (cf. Among Us).
4. **Un écran neutre la nuit** sur les téléphones (anti-triche) et des vibrations à la place du son.
5. **Tokens de base en place** (`--r`, `--hair`, couleurs) : ça facilite une refonte progressive.

### Les 10 problèmes
| # | Écran | Problème observé | Pourquoi c'est gênant |
|---|---|---|---|
| 1 | TV – révélation (`28`) | La carte de rôle fait ~270 px de large sur 1080p et son **texte de description ~10 px** est illisible à 3 m. Le timer `0:44` reste encadré dans un coin pendant le moment le plus dramatique. | C'est le climax du jeu : il doit occuper l'écran. Le timer casse la tension. |
| 2 | TV – vote (`37`) | Les cartes candidats s'étirent sur 520 px de haut pour un avatar de 200 px, ce qui laisse **un tiers d'écran vide**. La liste « X a voté Y » est petite et collée en bas. | On perd la hiérarchie : qui mène ? Avec 12 à 15 joueurs, la rangée unique ne tiendra pas. |
| 3 | TV – vote | Le titre apparaît **trois fois** : « Jour • jour 1 », « Vote du village » (sous-titre), « 🗳️ Vote du village ». | Du bruit, et l'en-tête prend 17 % de la hauteur. |
| 4 | Partout | **Montserrat Alternates en titre** : les glyphes « Ɛ », « ᗰ » de « En attente du MJ… » (`04`) se lisent mal. | Lisibilité, surtout à distance et pour les non-initiés. |
| 5 | Partout | Les **emojis servent d'icônes** (☀️ 🗳️ ☠️ 📍 🗺️ ✏️). Leur rendu varie entre iOS, Android et la TV, et ils jurent avec l'ambiance sombre. | Incohérence visuelle et aspect « amateur ». |
| 6 | Téléphone – vote (`32`) | L'ordre est : carte de la pièce, timer, **mort récent en grand**, puis seulement les candidats, qui passent sous la ligne de flottaison. La sélection en crème + bordure verte ne ressemble à aucun autre état. | L'action principale (voter) est la moins visible. |
| 7 | Avatars | Les initiales « Lé / Hu » sur dégradés sont sans photo par défaut. Les couleurs vives (orange, violet, cyan) sortent de la palette. | Les joueurs se reconnaissent mal, et l'ensemble paraît plus « app de bureau » que « jeu ». |
| 8 | Contraste | `--blood #b3262b` sur `--bg` donne **~3:1**, insuffisant pour du texte. Les petits textes muted (`.68rem`, `.62em`) passent parfois sous 12 px. | WCAG 1.4.3. |
| 9 | Mouvement | Une vingtaine de `@keyframes` (`rise`, `zoomin`, `flip`, `shake`, `glow`…) avec des durées et courbes ad hoc, et **aucun `prefers-reduced-motion`**. | Pas de langage commun, et un risque pour les personnes sensibles (zoom + flash de `zoomin`). |
| 10 | TV – global | Pas de **marges de sécurité** (le bandeau « en direct / son / plein écran » touche le bord à 14 px), et les contrôles techniques restent visibles en jeu. | Coupé sur certaines TV (overscan), et ça casse l'illusion « émission ». |

---

## 3. Le plan

### 3.1 Trois pistes de direction artistique

| Piste | Ambiance | Typo titre | Signature | Pour / contre |
|---|---|---|---|---|
| **A. « Veillée »** (recommandée) | Village la nuit, chaleur des bougies sur vert forêt. Or pâle pour les éléments sacrés (rôles, verdict), rouge sang réservé à la mort. | Serif condensée à fort contraste (**Fraunces** ou **Cormorant**, libres) en capitales. | Le logo Joueurs du XI comme **sceau de cire** sur chaque transition. | Prolonge l'existant (couleurs gardées) et donne le cachet « émission » façon Traitors sans copier. Coût moyen. |
| B. « Journal du village » | Papier vieilli, gravures, encre. | Serif old-style. | Titres en manchettes de journal. | Très original, mais clair en fond, donc contraire à la contrainte « sombre » et à la nuit. |
| C. « Plateau TV moderne » | Néon, aplats, compteurs géants façon jeu télé. | Sans grasse condensée (**Barlow Condensed**). | Jingles et bandeaux. | Très lisible, mais perd le mystère et ressemble à Kahoot. |

**Recommandation : piste A.** Elle garde le logo et les couleurs et corrige la lisibilité. Les deux autres pistes restent utiles pour des moments ponctuels : C pour les compteurs de vote, B pour l'historique des votes en « registre ».

### 3.2 Design system (piste A)

**Couleurs** (on garde la base et on resserre les rôles)
| Token | Valeur | Usage |
|---|---|---|
| `--bg` | `#050f0b` | fond |
| `--surface-1/2/3` | `#0c1f18` / `#12302a` / `#1a3f35` | élévations, **opaques** (fini les `rgba` superposés qui varient selon le fond) |
| `--text` | `#eef4ef` | texte (≈17:1) |
| `--muted` | `#9dbfb0` | texte secondaire (≥ 7:1) |
| `--gold` | `#ecdca3` | sacré : rôle, verdict, action principale |
| `--blood` | `#b3262b` → **fond seulement** ; texte en `--blood-text #ff6b5e` (≈ 6:1) | mort, loups |
| `--ok` / `--warn` | `#3ddc97` / `#f2b544` | a voté / en attente |
| Équipes | village `#3ddc97`, loups `#ff6b5e`, solo `#a78bfa` | toujours doublées d'un **pictogramme** (jamais la couleur seule) |
| Avatars | 8 teintes **désaturées** issues de la palette (vert, or, cuivre, ardoise, bordeaux, sauge, prune, sable) | remplace les dégradés néon |

**Typographie** (2 familles au lieu de 3)
- Titres : **Fraunces 700 en capitales**, interlettrage +0,04 em. Montserrat Alternates est abandonné.
- Texte et interface : **Montserrat 500/700** (gardé). Chiffres : `tabular-nums`.
- Signature : Montserrat Subrayada (gardée, uniquement pour « JOUEURS DU XI »).
- Échelle fluide :

| Rôle | Téléphone | TV 1080p |
|---|---|---|
| Display (nom du mort, verdict) | `clamp(2.2rem, 9vw, 3rem)` | `clamp(5rem, 8vw, 9rem)` |
| Titre | 1.5rem | 3.5rem |
| Corps | 1rem (16 px min) | **1.75rem (28 px min)** |
| Légende | 0.8125rem (13 px min) | 1.375rem (22 px min) |
| Timer | 3.5rem | 6rem |

**Grille, espacements, rayons**
- Espacements : base 4, avec 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64.
- Téléphone : marge 16 px, une colonne, dock 64 px + safe-area.
- TV : **zone sûre de 5 %** (`padding: 3vh 4vw`), grille de 12 colonnes, gouttière 2vw.
- Rayons : `--r: 8px`, `--r-sm: 4px` (gardés), `--r-pill` uniquement pour les pastilles de votants.
- Ombres : aucune ombre portée, on élève par la couleur de surface et un filet `--hair`. Seule exception : le halo or sur l'élément sacré.

**Icônes et illustrations**
- Remplacer les emojis d'interface par **Phosphor Icons** (MIT) en graisse *duotone* : soleil, lune, urne, crâne, carte, crayon, haut-parleur. Garder les emojis seulement dans les messages narratifs, si on y tient.
- Illustrations de rôles : en attente des tiennes. Format conseillé : 1:1, 1024 px, silhouette sur fond dégradé de l'équipe, même cadrage pour tous, détourage sombre. Le dos de carte reprend le sceau du logo.
- Avatars : **photo selfie par défaut** (déjà possible), avec repli sur initiales sur teinte désaturée et un liseré de la couleur du joueur.

### 3.3 Écran par écran

**TV**
| Écran | Changement |
|---|---|
| Lobby | QR géant à gauche (40 % de la largeur) avec le code en display. À droite, une mosaïque des avatars qui « tombent » à chaque arrivée (son *arrive*). Plus aucun texte d'aide technique. |
| Nuit / salon | Fond quasi noir, une seule ligne de narration en display serif centrée, le rôle appelé en illustration plein cadre. **Timer masqué** ou réduit à une fine barre de progression en bas. |
| Aube | Les 3 temps sont gardés. Révélation : **nom du mort en display (9rem)**, carte de rôle à **45 % de la hauteur d'écran**, description à 28 px minimum ou supprimée (le nom du rôle suffit). La phrase « Son rôle était… » est supprimée car redondante. Timer caché pendant toute la séquence. |
| Vote | En-tête sur une ligne : `VOTE DU VILLAGE · JOUR 1` à gauche, timer et `6/6` à droite. Les candidats passent en **grille 4 à 5 colonnes × N rangées** (jusqu'à 15 joueurs, comme Among Us) avec des cartes carrées. Les pastilles des votants sont posées sur la carte et un **compteur géant** s'affiche sur le meneur. La colonne de statut passe à droite (25 %) avec des lignes à 22 px minimum, pastille verte « a voté » ou ambre « attend ». En vote secret, les pastilles restent au dos jusqu'au dévoilement, puis se retournent une par une (stagger 120 ms). |
| Verdict | Plein écran, photo du condamné en N&B qui vire au rouge, son cœur puis coup de gong. |
| Fin | Équipe gagnante en display, puis la grille de tous les joueurs qui retournent leur carte (stagger 80 ms). |
| Global | Les contrôles (son, plein écran, en direct) **disparaissent après 3 s d'inactivité de la souris**. Le sceau du logo apparaît en bas au centre à chaque changement de phase. |

**Téléphone**
| Écran | Changement |
|---|---|
| Accueil / rejoindre | Un seul champ (code), un seul gros bouton de 56 px. Selfie juste après, en plein écran. |
| Lobby | Titre en Fraunces, consignes repliées en 3 pictos (son coupé, écran allumé, luminosité). La liste des joueurs devient une grille compacte à 4 colonnes au lieu de 2 grosses cartes. |
| Rôle | Carte carrée (gardée) avec appui long pour voir (gardé), illustration plein cadre et nom du rôle en serif or. |
| Nuit (pas ton tour) | Écran noir avec seulement le sceau et « Ferme les yeux ». Luminosité minimale. |
| Ton tour la nuit | La cible en grille 3 colonnes, avec confirmation par bouton en bas du pouce. |
| Aube / verdict | **« 📺 Regarde la TV »** (modèle Jackbox) avec le sceau animé, rien d'autre. |
| Vote | Ordre : timer compact dans l'en-tête, **grille des candidats tout de suite (3 colonnes, cibles ≥ 88 px)**, état sélectionné = bordure or 2 px + coche + vibration courte. Le mort récent passe en bandeau d'une ligne en haut. La pièce s'affiche en puce dans l'en-tête et non plus en bloc. |
| Mort | Fond désaturé, « Tu es mort·e » et accès en lecture à l'historique des votes. |
| Dock | Les 2 boutons (Carte, Historique) en icônes Phosphor + libellé, 56 px, toujours visibles. |

**MJ (ordinateur)** : priorité à la densité. Une colonne d'actions à gauche, l'état de la partie au centre, le journal à droite. Pas de refonte visuelle lourde, il suffit d'appliquer les tokens.

### 3.4 Mouvement et son

**Tokens de mouvement**
```css
--ease-std: cubic-bezier(.2,0,0,1);        /* interface */
--ease-in-em: cubic-bezier(.05,.7,.1,1);   /* entrées spectaculaires */
--ease-out-em: cubic-bezier(.3,0,.8,.15);  /* sorties */
--t-fast: 150ms; --t-std: 250ms; --t-slow: 450ms; --t-drama: 900ms;
```

| Moment | Animation | Durée | Son |
|---|---|---|---|
| Tap, sélection | échelle 0,97 → 1 | 150 ms std | aucun (vibration 10 ms) |
| Joueur arrive (TV) | chute + rebond de l'avatar | 450 ms in-em | *pop* doux |
| Vote reçu (TV) | la pastille vole du statut vers la carte | 450 ms in-em | *clic* bois (variation de hauteur ±2 demi-tons) |
| Changement de vote | la pastille glisse d'une carte à l'autre | 350 ms std | *frottement* |
| Changement de phase | fondu au noir, sceau, fondu | 250 + 600 + 250 ms | gong grave |
| Tombée de la nuit | le vignettage se resserre et les étoiles apparaissent | 1 200 ms | hurlement lointain |
| Aube | soleil (gardé) | 2 000 ms | coq (gardé) |
| Suspense de l'aube | battement de cœur | boucle 900 ms | cœur, de plus en plus rapide |
| Révélation du mort | la carte se retourne (rotateY) puis un flash rouge 120 ms | 900 ms drama | coup de tambour |
| Fin du compte à rebours | le timer pulse au rouge sur les 10 dernières secondes | 1 s/battement | tic-tac |
| Victoire | retournement en cascade | stagger 80 ms | fanfare (village) / hurlement (loups) |

**Règles**
- Une seule secousse d'écran (120 ms, 6 px) par partie, au verdict.
- `@media (prefers-reduced-motion: reduce)` : les retournements, chutes et secousses deviennent des fondus de 200 ms. Pas de flash. Le son est conservé. Un réglage « Animations réduites » sur la TV, désactivé par défaut, fait la même chose.
- Son : sur la TV seulement (déjà le cas). Trois niveaux de volume (ambiance −18 dB, signaux −9 dB, climax 0 dB). Fichiers à remplacer dans `/sounds/` (la mécanique existe déjà).

### 3.5 Accessibilité
- Contraste de tous les textes ≥ 4,5:1, avec un audit automatique (axe) dans les tests Playwright.
- Cibles ≥ 44 px partout, ≥ 56 px pour les actions principales sur téléphone.
- L'état n'est jamais porté par la couleur seule : mort = grisé + crâne + nom barré, a voté = pastille + coche.
- Textes à 16 px minimum sur téléphone et 22 px minimum sur la TV.
- Le texte s'adapte (`rem`), sans `user-scalable=no`.
- Vibrations doublées d'un indicateur visuel.

---

## 4. Priorisation

| Lot | Action | Impact | Effort | Critère de réussite |
|---|---|---|---|---|
| **Quick wins** (≤ 1 jour) | Supprimer Montserrat Alternates et passer les titres en Fraunces | ★★★ | ★ | « En attente du MJ » lisible au premier coup d'œil |
| | Supprimer les titres en double sur la TV vote, en-tête sur une ligne | ★★ | ★ | En-tête ≤ 10 % de la hauteur |
| | Masquer le timer pendant l'aube et le verdict | ★★★ | ★ | Aucun chiffre visible pendant la révélation |
| | Zone sûre de 5 % et contrôles TV auto-masqués | ★★ | ★ | Rien à moins de 48 px du bord |
| | Corriger le contraste (`--blood-text`) et les tailles minimales | ★★ | ★ | axe : 0 erreur de contraste |
| | `prefers-reduced-motion` global | ★★ | ★ | Plus aucun zoom ni flash en mode réduit |
| **Moyen terme** (2–4 jours) | Grille de vote TV 4–5 colonnes jusqu'à 15 joueurs, colonne de statut à droite | ★★★ | ★★ | 15 joueurs tiennent sans défilement en 1080p |
| | Révélation TV : nom en display, carte à 45 % de hauteur | ★★★ | ★★ | Nom et rôle lisibles à 4 m |
| | Téléphone : vote en premier, grille 3 colonnes, état sélectionné or | ★★★ | ★★ | Les candidats sont visibles sans défiler sur un iPhone SE |
| | Écran « Regarde la TV » sur le téléphone | ★★ | ★ | Personne ne regarde son téléphone pendant l'aube |
| | Icônes Phosphor à la place des emojis d'interface | ★★ | ★★ | 0 emoji dans les boutons et en-têtes |
| | Tokens de mouvement et refonte des `@keyframes` | ★★ | ★★ | ≤ 8 animations nommées |
| **Gros chantiers** | Illustrations des rôles et dos de carte (à fournir) | ★★★ | ★★★ | Tous les rôles illustrés dans le même style |
| | Habillage sonore réel (fichiers libres de droits) | ★★★ | ★★ | 3 niveaux de mix respectés |
| | Transition « sceau » entre les phases et lobby QR géant | ★★ | ★★ | Chaque changement de phase est ritualisé |
| | Vrai plan de la maison (carte) | ★★ | ★★★ | Chaque joueur trouve sa pièce sans aide |

---

## 5. Les 5 changements qui feront la plus grande différence

1. **Faire de la révélation de l'aube un vrai climax TV** : nom en display, grande carte, timer masqué, tambour puis retournement. C'est le moment que tout le monde regarde.
2. **Refaire la grille de vote TV** : grille multi-rangées, compteur géant sur le meneur et statut à droite. Elle tiendra 15 joueurs et on verra tout de suite qui mène.
3. **Remettre le vote en premier sur le téléphone** et faire du téléphone une manette (« Regarde la TV » pendant les moments collectifs).
4. **Remplacer Montserrat Alternates par une serif de titre (Fraunces) et les emojis par des icônes** : c'est le changement le plus visible pour l'effort le plus faible.
5. **Mettre en place un seul langage de mouvement et de son** (4 durées, 3 courbes, 3 niveaux sonores, mode réduit) et un rituel répété : le sceau du logo à chaque transition.

---

## Sources
- The Traitors : [Creative Bloq – branding](https://www.creativebloq.com/design/branding/traitors-secrets-revealed-how-the-hit-shows-atmospheric-branding-was-created) · [Creative Bloq – logo](https://creativebloq.com/news/the-traitors-uk-logo) · [inkl](https://www.inkl.com/news/the-traitors-branding-is-murderously-good-design-experts-explain-why)
- Jackbox : [Built In](https://builtin.com/media-gaming/jackbox-games-design-party-pack) · [Netflix Tudum](https://netflix.com/tudum/articles/jackbox-games-party-essentials-news)
- Among Us : [ComicBook](https://comicbook.com/gaming/news/among-us-new-meeting-screen) · [Fandom](https://among-us.fandom.com/wiki/Among_Us) · [UX Collective](https://uxdesign.cc/from-tasks-to-tricks-the-ux-of-among-us-d469b45dba22) · [Ludo.guide](https://www.ludo.guide/guide/among-us/the-ultimate-party-guide/understanding-the-user-interface)
- Wolvesville : [App Store](https://apps.apple.com/us/app/wolvesville/id1394503496) · Loups-Garous de Thiercelieux : [App Store FR](https://apps.apple.com/FR/app/id1542355105)
- Kahoot : [Support Kahoot](https://support.kahoot.com/hc/en-us/community/posts/115001072588-Ability-to-customize-or-disable-the-countdown-music) · Son de jeu télé : [Lesfm](https://lesfm.net/blog/game-show-sound-effect/)
- TV : [Android TV – design](https://developer.android.com/design/ui/tv/guides/foundations/design-for-tv) · [Android TV – layouts](https://developer.android.com/training/tv/playback/compose/layouts) · [Smashing Magazine](https://smashingmagazine.com/2025/09/designing-tv-principles-patterns-practical-guidance/) · [You.i TV](https://medium.com/you-i-tv/designing-for-10ft-ceeb202c1315)
- Accessibilité : [WCAG 2.2 – contraste](https://w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [WCAG 2.2 – cibles](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) · [web.dev – mouvement](https://web.dev/learn/accessibility/motion) · [MDN](https://developer.mozilla.org/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion) · [WebKit](https://webkit.org/blog/7551/responsive-design-for-motion/) · [Primer](https://primer.style/accessibility/design-guidance/motion-and-animation)
- Mode sombre : [NN/g – problèmes](https://nngroup.com/articles/dark-mode-users-issues) · [NN/g – dark mode](https://www.nngroup.com/articles/dark-mode/)
- Mouvement : [Material Components – Motion](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md) · [Material – durée](https://m1.material.io/motion/duration-easing.html) · [Atlassian](https://atlassian.design/foundations/motion/applying-motion) · [Game feel](https://Www.wikipedia.org/wiki/Game_feel) · [Game Developer](https://gamedeveloper.com/design/squeezing-more-juice-out-of-your-game-design-)

---

## 6. Mise en œuvre (décembre 2026)

**Fait**
- Typographie : Fraunces (titres en capitales) à la place de Montserrat Alternates ; tailles minimales relevées (TV ≥ 1 rem fluide, téléphone ≥ 13 px).
- Couleurs : surfaces opaques `--surface-1/2/3`, `--blood-text` pour le rouge lisible, `--warn`, couleurs d'équipe.
- Icônes Phosphor (MIT, duotone) à la place des emojis d'interface : phases, dock, vote, carte, sons, fin de partie, salon. Les emojis restent seulement dans les illustrations de rôles de secours et l'écran MJ.
- Avatars de repli : initiale(s) sur une teinte désaturée propre au joueur (même couleur sur tous les écrans).
- TV : zone de sécurité ≈ 5 %, en-tête sur une ligne, commandes (son, animations, plein écran) qui s'effacent après 3 s, timer masqué pendant l'aube, le verdict et le lever du soleil, tic-tac et pulsation rouge sur les 10 dernières secondes.
- Vote TV : grille de 1 à 3 rangées (jusqu'à 5 colonnes, 15 joueurs sans défiler), photos carrées, compteur géant or sur le meneur, pastilles des votants posées sur la photo, colonne de statut à droite (coche verte / sablier ambre).
- Révélations (aube, verdict) : nom en display, carte de rôle à ~45 % de la hauteur, sans texte d'explication sur la TV, plus de phrase redondante.
- Lobby TV : QR géant à gauche, code en très grand, mosaïque des joueurs à droite avec un « pop » à chaque arrivée.
- Téléphone : en-tête compact (timer + puce de la pièce), vote en premier (grille 3 colonnes, sélection or + coche + vibration), morts de la nuit en une ligne, « Regarde la TV » pendant l'aube et le verdict, écran neutre « Ferme les yeux », lobby en mosaïque 4 colonnes et consignes en 3 pictos, dock en icônes 56 px.
- Mouvement : tokens `--ease-*` / `--t-*`, transition « sceau » (logo, 1,1 s, son grave) à chaque changement de phase sur la TV, mode « Animations réduites » (réglage système ou bouton TV) qui remplace tout par des fondus.
- Sons ajoutés : `tick`, `pop`, `seal` ; le « toc » du vote varie de ±2 demi-tons.

**Reste à faire** : illustrations des rôles et dos de carte, vrais fichiers sons, vrai plan de la maison, audit axe automatisé, test réel à 15 joueurs.
