# 👑 Miss France 2027 - Application de Pronostics et Quiz

> Élection du **12 décembre 2026** au Futuroscope (31 candidates).

Application interactive pour organiser une soirée Miss France entre amis avec système de points, quiz, pronostics et jeux en direct !

## 🎯 Fonctionnalités

### 🏆 Pronostics
- Choix des 15 sélectionnées (5 pts chacune)
- Bonus Miss France top 15 (80 pts)
- Choix des 5 finalistes (8 pts chacune)
- Bonus Miss France top 5 (20 pts)
- Classement final du top 5 (8 pts par bonne place)

### 🎭 Prédictions Live
- Prédictions pendant l'émission
- Questions amusantes avec points bonus

### 🎯 Bingo Miss France
- Grille de 25 cases à cocher
- 20 points par ligne complète
- Mise à jour en temps réel

### 🌟 Défis Bonus
- Défis amusants à réaliser pendant la soirée
- Points bonus pour chaque défi complété

### 📊 Classement en Direct
- Classement général actualisé automatiquement
- Détail des points par catégorie

## 🚀 Déploiement (Vercel + Supabase)

L'application tourne sur **Vercel** (fichiers statiques de `public/` + API Express en fonction serverless `api/index.js`, région `fra1`) avec une base **Postgres Supabase** (projet `miss-france`, eu-central-1).

1. **Base Supabase** : les tables (`users`, `pronostics`, `scores`, `quiz_answers`, `culture_g_answers`, `costume_photos`, `costume_votes`, `official_results`, `sessions`, `rate_limits`) existent déjà dans le projet Supabase.
2. **Projet Vercel** : *Add New → Project*, importer le dépôt GitHub `spacieba/miss-france` (preset « Other », aucune commande de build : `vercel.json` s'occupe de tout).
3. **Variables d'environnement** (Vercel → Settings → Environment Variables) : voir le tableau ci-dessous.
4. Chaque `git push` sur `main` redéploie automatiquement en production.

## 💻 Développement local

### Installation (Node.js 22+)
```bash
npm install
cp .env.example .env   # puis remplir DATABASE_URL, SESSION_SECRET, ADMIN_USERS
```

### Lancer le serveur
```bash
npm run dev
```

L'application sera accessible sur http://localhost:3000

## 📱 Utilisation

### Pour les joueurs
1. Choisir un pseudo et entrer le **code de soirée** donné par l'organisateur (le compte est créé à la première connexion ; reprendre le même pseudo pour retrouver ses pronostics)
2. Remplir ses pronostics avant l'émission
3. Répondre au quiz Miss France
4. Jouer aux prédictions live pendant l'émission
5. Cocher les cases du bingo
6. Relever les défis bonus
7. Consulter le classement en temps réel

### 🔐 Pour l'organisateur - Interface Admin

Les comptes admin se connectent depuis la page d'accueil via **Accès organisateur** (pseudo + mot de passe) et voient l'onglet **Admin**.

#### Variables d'environnement (Vercel → Settings → Environment Variables)

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | **Obligatoire.** URL Supabase « Transaction pooler » (port 6543) avec le mot de passe de la base. |
| `ADMIN_USERS` | **Obligatoire en prod.** Comptes admin : `pseudo1:motdepasse1,pseudo2:motdepasse2`. Les mots de passe sont resynchronisés à chaque démarrage. |
| `PARTY_CODE` | **Obligatoire.** Code de soirée demandé aux joueurs (insensible à la casse). Ne pas le mettre dans le dépôt, qui est public. |
| `SESSION_SECRET` | **Obligatoire en prod.** Chaîne aléatoire d'au moins 32 caractères. |
| `EDITION` | Optionnel. Édition à charger (`2027` par défaut → `editions/2027.js`). |

Sans `ADMIN_USERS`, aucun compte admin n'est créé (un avertissement apparaît dans les logs).

#### Avant la soirée : inscriptions et candidates, puis ouverture des jeux
Tant que l'admin n'a pas lancé les jeux (onglet Admin → **L'ouverture**), les invités peuvent déjà s'inscrire (nom ou pseudo + mot de passe de la soirée) et entrer : ils voient la Une avec un grand compte à rebours, la rubrique « Les candidates » et le règlement. Toutes les autres rubriques sont grisées, et le serveur refuse leurs routes (`PREVIEW_ROUTES` dans `src/app.js`). Quand l'admin lance les jeux, les écrans ouverts se rechargent tout seuls en moins de 20 secondes. L'état est stocké dans `official_results.app_open` et n'est pas touché par la remise à zéro.

Le thème (nom, accroche, règles du dress code, programme) se règle dans `theme` du fichier d'édition.

#### Sur place ou ailleurs
À l'identification, chaque joueur indique s'il regarde l'élection sur place (`party.place` du fichier d'édition, « Jarrie » en 2027) ou ailleurs. Le choix est stocké dans `users.location` (`home` / `away`), modifiable depuis la Une ou par l'admin dans la liste des joueurs. Les joueurs à distance participent aux pronostics, aux quiz et au concours de tenues, mais pas au blind test ; le classement se filtre par lieu.

#### Les classements
Chacun joue pour soi : il n'y a pas d'équipes (le code les gère encore, il suffit de remettre `party.teams` dans le fichier d'édition pour les réactiver). Le palmarès propose le classement général (tout le monde) et celui des joueurs sur place, chacun en « toutes les épreuves » ou « pronostics seuls », plus un onglet par jeu.

#### Miss Karaoké (le public note)
Rubrique **Miss Karaoké** (`public/karaoke.js`). L'admin y dispose d'une télécommande : il choisit la formule (solo ou duel), le ou les chanteurs (dans la liste des joueurs sur place, ou un prénom tapé pour un invité sans compte), puis ouvre les votes. Chaque personne présente vote sur son téléphone — une note de 1 à 10 en solo, son préféré en duel — sans pouvoir voter pour elle-même ; le vote reste secret et modifiable jusqu'à la clôture. L'admin clôture, le résultat s'affiche partout.
Chaque passage donne une note sur 10 à chaque chanteur (moyenne des votes en solo, 10 × part des voix en duel). Chacun est classé sur sa meilleure note ; les trois premiers gagnent 15, 10 et 5 points au classement général. Tables `karaoke_rounds` et `karaoke_votes`. L'ancienne version par analyse de la voix a été retirée (jugée trop compliquée et peu fiable sur de vraies prises) ; les tables `duels` et `duel_refs` ne servent plus.

#### Ça pique (piments, tout le monde joue à chaque alerte)
Rubrique **Ça pique** (`public/pique.js`), réservée aux personnes sur place. Les sauces piquantes, leur ordre et leurs points sont dans `pique.peppers` du fichier d'édition (en 2027, les 8 sauces d'un coffret, de 30 000 à plus d'un million de Scoville ; 2 à 12 points, 50 au total). L'admin **démarre la soirée** depuis la télécommande de la rubrique ; ensuite l'appli lance une **alerte** toute seule, entre `min` et `max` minutes après chaque manche (rythme réglable depuis la télécommande, pause et « lancer une alerte maintenant » possibles). Il n'y a pas de tirage au sort : chaque alerte ouvre une **manche** de `window` minutes (10 par défaut) pendant laquelle tout le monde peut jouer. Chacun tente son piment suivant (chacun grimpe sa propre échelle) et déclare lui-même « j'ai tenu » ou « j'ai calé » (`POST /api/pique/play`) ; l'admin peut corriger chaque résultat de la manche en cours ou de la dernière, et clore une manche avant la fin. Un raté ne coûte rien. Chacun peut se retirer du jeu.
État dans `official_results.pique` (dont la manche en cours, `round`), résultats dans `pique_draws` (une ligne par joueur et par manche, `round_id`), points dans `scores.pique_points`. Schéma : `db/2026-12-ca-pique.sql` puis `db/2026-12-ca-pique-manches.sql`.
Il n'y a pas de minuteur sur Vercel : l'alerte (comme la fin de la manche) est déclenchée par la première requête qui arrive après l'échéance. Les téléphones ouverts interrogent `/api/pique`, et un cron Supabase (`pg_cron` + `pg_net`) appelle `GET /api/pique/tick` chaque minute pour que cela marche aussi quand tous les téléphones sont verrouillés.

#### Tortilla challenge (duels par tirage au sort)
Rubrique **Tortilla challenge** (`public/tortilla.js`), même mécanique que Ça pique : l'admin démarre, l'appli tire deux personnes sur place au sort de temps en temps (réglages dans `tortilla` du fichier d'édition). De l'eau plein la bouche, un chifoumi, une claque de tortilla : celui qui rit a perdu. L'admin désigne le vainqueur (`points`, 7 en 2027) ou un match nul. Un duel n'est jamais tiré pendant qu'un piment est en cours, et inversement.
État dans `official_results.tortilla`, duels dans `tortilla_duels`, points dans `scores.tortilla_points`. Schéma : `db/2026-12-tortilla.sql`. Les tirages passent par le même cron que Ça pique (`/api/pique/tick`).

#### Mini-jeux en duel : Puissance 4 et Géo express
Ouverts à tout le monde, sur place comme à distance : chacun peut défier n'importe quel autre joueur (`public/mini.js` pour les défis et le Puissance 4, `public/geo.js` pour Géo express). Le joueur défié accepte ou refuse ; une victoire rapporte `mini.points`, plafonné à `mini.cap` par jeu (fichier d'édition).
- **Puissance 4** : chacun son tour, sur son téléphone. Après 90 s sans coup de l'adversaire, on peut réclamer la victoire.
- **Géo express** : dix villes françaises, trois niveaux, deux façons de jouer. « Départements » : une ville, quatre départements, la vitesse compte. « Sur la carte » : la ville est à placer sur une carte de France, les points dépendent de la distance (maximum à moins de 15 km, plus rien au-delà de 400 km). En duel, les deux joueurs ont les mêmes dix villes et jouent chacun quand ils veulent. En solo, c'est un entraînement avec records, sans points.

Villes, départements et coordonnées : `src/geo-data.js`. Les réponses et le temps sont contrôlés par le serveur. Tables `mini_games` et `geo_runs`, points dans `scores.mini_points`. Schéma : `db/2026-12-mini-jeux.sql`.

#### Remises à zéro (onglet Admin)
- **Par épreuve** (`POST /api/admin/reset-game`) : pronostics, Culture G, blind test, karaoké, Ça pique, Tortilla, mini-jeux ou votes du costume ; `game: "all"` remet toutes les épreuves à zéro en gardant les joueurs.
- **Par joueur** (`POST /api/admin/users/:id/reset`) : le joueur repart de zéro, son compte et sa photo restent.
- **Tout supprimer** (`POST /api/admin/reset-all-data`) : joueurs (sauf admins), photos et résultats officiels compris.

Le quiz « Miss France » a été retiré (redondant avec la Culture G) : ses questions restent dans le fichier d'édition mais ne sont plus servies, et `scores.quiz_score` n'entre plus dans le total.

#### Notifications push
L'alerte est annoncée en plein écran dans l'appli ouverte, et par notification push (bibliothèque `web-push`, **v3** : la v4 est en ESM et plante sur Vercel) sur les téléphones qui les ont activées : tous les présents (chacun avec son piment du moment) et l'admin. Clés `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` dans Vercel ; abonnements dans `push_subs`. Sur iPhone, les notifications n'existent qu'une fois l'appli installée sur l'écran d'accueil (iOS 16.4 ou plus). La télécommande permet d'envoyer une notification de test.
Tout le monde peut activer les notifications depuis la Une (joueurs à distance compris, qui ne reçoivent ni les alertes ni les tirages). Deux autres usages : un **compte à rebours chaque matin à 9 h** (`GET /api/push/daily`, appelé par un second cron Supabase à 8 h UTC ; l'adresse n'envoie qu'entre 9 h et 10 h heure de Paris et une seule fois par jour, grâce à une ligne `daily-push:<date>` dans `rate_limits`), et un **message libre de l'organisateur** depuis l'onglet Admin, à tout le monde ou aux seuls présents.

#### Les blind tests (en direct)
Il peut y en avoir plusieurs (`blindTests` dans le fichier d'édition ; deux en 2027 : 30 chansons où l'on parle de cheveux, puis 15 chanteurs et groupes à cheveux longs). Ils se jouent l'un après l'autre : entre deux manches, la télécommande permet de choisir lequel lancer. Chacun a son thème caché, son podium et ses 15/10/5 points ; `official_results.blind` garde `{ test, phase, index, done }`.

#### Déroulement d'un blind test
Onglet Admin → **Le blind test** : l'admin lance chaque chanson sur son enceinte, ouvre les réponses (les propositions s'affichent sur tous les téléphones), puis révèle. Après la dernière chanson, chacun tente de deviner le thème caché (réponse libre, bonus de points). Les 3 premiers gagnent 15, 10 et 5 points au classement général.
Les chansons, propositions, repères et mots-clés acceptés pour le thème sont dans `blindTest` du fichier d'édition ; l'état est dans `official_results.blind`, les réponses dans la table `blind_answers`.

#### Pendant la soirée
1. **Top 15** : cochez les 15 candidates puis validez
2. **Top 5** : cochez les 5 finalistes puis validez
3. **Classement final** : saisissez le podium et validez
4. Les scores sont **recalculés instantanément** ; une étape peut être annulée.
Les points Quiz / Culture G (15/10/5) et Costume (30/20/10) sont recalculés automatiquement (les ex-aequo partagent le même rang).

## 🎨 Personnalisation / nouvelle édition

Tout le contenu de l'édition est dans `editions/2027.js` : candidates (nom, prénom, photo), quiz, questionnaire Culture G, année.
- **Nombre de qualifiées au premier tour** : `semiFinalists` (12 par défaut, comme en 2026 ; parfois 15). À fixer **avant** que les joueurs fassent leurs pronostics.
- **Portraits des candidates** (rubrique « Les candidates ») : objet `profiles` du fichier d'édition (`age`, `city`, `job`, `bio`), affiché aussi dans la galerie des pronostics.
- **Photos des candidates** : remplacez `PLACEHOLDER` par l'URL de la photo officielle.
- **Questionnaire Culture G** : c'est le test officiel 2027 (publié le 20 novembre 2026), sans la question en images ni 5 des 10 énigmes de logique, non publiées.
- **Édition suivante** : copiez `editions/2027.js` en `editions/2028.js`, mettez-le à jour, ajoutez-le dans la table `EDITIONS` de `src/app.js` et définissez `EDITION=2028`.
  Toutes les éditions partagent la même base Supabase : pour repartir de zéro, utilisez le bouton de réinitialisation complète de l'onglet Admin (ou créez un nouveau projet Supabase pour garder l'historique).

## 🛠️ Technologies utilisées

- **Backend** : Node.js + Express
- **Base de données** : Postgres Supabase (librairie `postgres`)
- **Frontend** : HTML, CSS, JavaScript vanilla
- **Authentification** : Sessions Express stockées en Postgres, bcrypt, protection CSRF
- **Déploiement** : Vercel (serverless)

## 📝 Notes importantes

- Les données sont stockées dans Supabase (persistantes entre les déploiements)
- Les joueurs n'ont pas de mot de passe : quiconque connaît le code de soirée peut entrer sous n'importe quel pseudo de joueur (choix assumé pour une soirée entre amis)
- Les pronostics peuvent être modifiés jusqu'à ce que vous validiez les résultats
- Le classement se met à jour automatiquement

## 🎉 Amusez-vous bien !

Créé avec ❤️ pour votre soirée Miss France 2027

## 📞 Support

Si vous avez des questions ou des problèmes, vérifiez :
1. Que tous les fichiers sont bien commités
2. Que les variables d'environnement sont bien définies sur Vercel
3. Que le projet Supabase n'est pas en pause (projets gratuits mis en pause après inactivité)
4. Les logs Vercel (Deployments → Functions) en cas d'erreur

Bon jeu ! 👑✨
