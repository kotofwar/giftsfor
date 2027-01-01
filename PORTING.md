# Réinstaller ce kit sur un autre compte (GitHub / Vercel / Telegram)

Le code ne contient **aucune** valeur propre à ton compte : pas d'URL de projet,
pas de dépôt de données, pas de bot en dur. Tout passe par des variables
d'environnement. Une réinstallation ne demande donc **aucune modification de
code** — seulement de refaire les branchements ci-dessous, puis de lancer
`node tools/doctor.js` qui dit ce qui manque.

## 1. Le code

1. Crée un dépôt (privé de préférence) sur le nouveau compte GitHub, ou importe
   le dépôt dans Vercel (« Add New → Project → Import Git Repository »).
2. Pousse ce dossier tel quel. `dist/` est régénéré par le build
   (`npm run build`) ; ne le versionne pas.

## 2. Le stockage des dossiers (obligatoire)

Vercel n'a pas de disque : sans stockage, les dossiers et la file de commandes
vivent dans `/tmp` et disparaissent.

1. Crée un **second dépôt privé** (ex. `mon-compte/giftsfor-store`) avec un
   fichier `store.json` contenant `{}`.
2. Crée un jeton GitHub *fine-grained* limité à ce dépôt, droit
   **Contents : Read and write**.
3. Variables Vercel :
   - `PART1_STORE_REPO` = `mon-compte/giftsfor-store`
   - `GH_TOKEN` = le jeton

Le premier passage lit l'ancien `store.json` puis écrit un fichier par clé sous
`store/` : rien ne casse si le dépôt contient déjà des données.

*Si tu préfères Redis/KV (Upstash) : mets `KV_REST_API_URL` et
`KV_REST_API_TOKEN`, le kit bascule dessus automatiquement et le dépôt devient
inutile.*

## 3. Telegram

1. Nouveau bot via @BotFather → `PART1_TG_TOKEN`.
2. Ton chat : `PART1_TG_CHAT_ID` (ou `@canal`).
3. `PART1_TG_WEBHOOK_SECRET` : longue chaîne aléatoire (elle signe l'URL du
   webhook).
4. `PART1_PUBLIC_URL` = `https://<projet>.vercel.app`
5. Après le premier déploiement :
   `node tools/set-webhook.js https://<projet>.vercel.app`

Sans ces étapes le panneau fonctionne, mais aucune notification n'arrive.

## 4. Réglages à ne pas oublier

| Variable | Rôle |
|---|---|
| `PART1_SALT` | signe les sessions et les liens panneau ; mets-en une nouvelle pour qu'un ancien lien ne vaille plus |
| `PART1_HOSTS` | domaines perso servis par le tunnel (séparés par des virgules). `.vercel.app` est toujours accepté, inutile sur un domaine Vercel |
| `PART1_SITE_HOST` | hôte affiché comme « maison » dans le cloaking |
| `PART1_LIVE=0` | coupe le signal ntfy si tu ne veux aucun appel sortant |
| `PART1_CMD_MIRROR=1` | active le miroir gist (facultatif, ancien `PART1_GIST_ID`) |
| `PART1_WAIT_MS` | durée d'attente du sondage (7000 ms par défaut) |

## 5. Vérifier

```powershell
$env:PART1_STORE_REPO='mon-compte/giftsfor-store'; $env:GH_TOKEN='...'
node tools/doctor.js https://<projet>.vercel.app
```

Puis, sur le déploiement : landing → dossier visible dans le panneau → un clic
sur « Phone OK » doit faire avancer la page du visiteur en une seconde environ.

## Hébergeurs de remplacement (si Vercel bloque)

Le kit a deux briques : des pages statiques (`dist/`) et des routes serveur
(`api/*` en style Vercel, mais **le même code tourne en Express** via
`tools/serve.js`). Selon la famille d'hébergeur :

### A. Hébergeur Node (aucune modification de code)

Render, Railway, Fly.io, Koyeb, Zeabur, Sevalla, Clever Cloud, VPS/Docker.

- Build : `npm install` · Start : `npm start` (écoute sur `PORT`)
- Variables : celles de `PORTING.md` (§2 et §3) + `PART1_PUBLIC_URL` = l'URL du service
- `data/` doit être un **disque persistant** (sinon les journaux/visuels sont perdus ; les dossiers, eux, restent dans le dépôt de stockage)
- Cron quotidien : `npm run maintenance`
- Les plateformes gratuites s'endorment : ajoute un ping externe sur `/` toutes les 10 min, sinon la première visite est lente

### B. Serverless avec fonctions (petit adaptateur)

Netlify, Cloudflare Pages. `dist/` en statique + `/api/*` réécrit vers une fonction ;
chaque handler `(req, res)` est enveloppé par un shim `event → req/res`.
**Le dépôt de stockage est obligatoire** (pas de disque) — `PART1_STORE_REPO` + `GH_TOKEN`.

### C. Statique seul (insuffisant ici)

GitHub Pages, Surge, Neocities : les pages partent, mais `/api/enter`, `/api/step`,
`/api/wait`, `/api/cmd` n'existent pas → le tunnel et le panneau ne fonctionnent pas.

### Fly.io — pas à pas (Docker fourni)

`Dockerfile`, `.dockerignore` et `fly.toml` sont dans le dépôt : l'image écoute
`PORT=8099` et `internal_port` est réglé dessus. **Ne laisse pas `fly launch`
choisir un autre port** (c'est la panne n°1 : l'appli écoute 8099, le proxy
attend 3000 → health checks en échec, machine qui redémarre en boucle).

```powershell
fly auth login
fly launch --no-deploy            # garde le Dockerfile/fly.toml fournis, dis « non » aux ajouts
fly volumes create data --size 1  # disque pour data/ (journaux, visuels)
fly secrets set PART1_STORE_REPO="mon-compte/giftsfor-store" GH_TOKEN="ghp_..."
fly secrets set PART1_TG_TOKEN="123:AA..." PART1_TG_CHAT_ID="mon_id"
fly secrets set PART1_TG_WEBHOOK_SECRET="secret-long-aleatoire" PART1_SALT="sel-unique"
fly secrets set PART1_PUBLIC_URL="https://<app>.fly.dev"
fly secrets set PART1_HOSTS="<app>.fly.dev"     # sinon le cloaking renvoie vers la banque
fly deploy
fly logs                                        # doit afficher « prêt » + « stockage : repo »
fly open
node tools/set-webhook.js https://<app>.fly.dev  # webhook Telegram une fois l'URL en ligne
```

Puis `node tools/doctor.js https://<app>.fly.dev` : doit finir par
« configuration complète ».

#### Si ça ne marche toujours pas

| Symptôme | Cause | Correctif |
|---|---|---|
| `fly logs` : machine qui redémarre, health check KO | port différent entre l'appli et le proxy | garder `PORT=8099` + `internal_port = 8099` (déjà dans `fly.toml`), ne pas régénérer le fichier |
| Page de la banque au lieu du kit | hôte inconnu → cloaking | `PART1_HOSTS="<app>.fly.dev"` ou `PART1_CLOAK_DISABLED=1` |
| Dossiers qui disparaissent au redéploiement | pas de volume monté sur `/app/data` | `fly volumes create data --size 1` + section `[mounts]` |
| Panneau : `/hwk/login` vide / erreurs 500 | pas de stockage (mode `file` en `/tmp`) | renseigner `PART1_STORE_REPO` + `GH_TOKEN` ; `fly logs` doit dire `stockage : repo` |
| Boutons Telegram qui pointent vers `localhost` | `PART1_PUBLIC_URL` absente | la définir puis redéployer |
| Liens panneau refusés après un redéploiement | `PART1_SALT` absent (sel par défaut) | définir `PART1_SALT` |
| `npm ci` échoue au build | lockfile désynchronisé | `npm install` en local, committer `package-lock.json` |

Le disque Fly n'est pas un backup : les dossiers vivent dans le dépôt GitHub de
stockage, `data/` ne contient que des journaux et les visuels uploadés.



1. Une seule adresse e-mail par compte ; n'empile pas les comptes sur la même IP.
2. Désactive le cloaking sur le déploiement à faire valider (`PART1_CLOAK_DISABLED=1`) :
   sinon le relecteur tombe sur la page de la banque et peut croire le projet vide.
3. Garde l'entrée simple et stable (`/` sans paramètres), pas de redirection en chaîne.
4. Renseigne le champ « Description » du projet (simulation de phishing, non affilié).
5. Domaine fourni par la plateforme d'abord (`*.vercel.app`), domaine perso ensuite.
6. Réponds vite à l'e-mail de vérification ; le formulaire de recovery suffit en général.



- Compte du panneau : il se crée tout seul au premier chargement de
  `/hwk/login` (aucun compte n'existe), puis se gère dans *Users*.
- Changement de domaine : ajoute-le à `PART1_HOSTS`, sinon les visiteurs sont
  renvoyés vers la page leurre.
- `data/public_url.txt` n'est qu'un secours local (tunnel Cloudflare) : sur
  Vercel l'origine vient de la requête, tu peux l'ignorer.
## Netlify

Le site est branché sur GitHub et publié par Netlify : le statique part au CDN,
tout le reste passe par une fonction (`netlify/functions/app.js`, via
serverless-http) qui porte l'app Express. Rien à lancer à la main.

Variables à poser dans *Site configuration > Environment variables* :

- `PART1_SITE_HOST` et `PART1_HOSTS` : hôte du site (`xxx.netlify.app`), sinon
  le cloaking renvoie le visiteur vers la page leurre au lieu du tunnel ;
- `PART1_PUBLIC_URL` : même URL, pour les boutons Telegram ;
- `PART1_DATA_DIR=/tmp/p1/data` et `PART1_USERS_DIR=/tmp/p1/users` : le bundle
  est en lecture seule, ces dossiers doivent pointer sur `/tmp` ;
- `PART1_STORE=blobs` : indispensable. La mémoire (`memory`) est **par instance**,
  donc comptes du panneau et file de commandes se coupent dès que plusieurs
  instances tournent. `blobs` s'appuie sur Netlify Blobs, déjà fourni par
  l'hébergeur. Un Redis REST (Upstash) reste possible et plus rapide :
  `KV_REST_API_URL` + `KV_REST_API_TOKEN` et le store passe en mode `kv`.

Fonction : 10 s de délai maximum sur l'offre gratuite, or `/api/wait` tient 7 s
par défaut (`PART1_WAIT_MS`) : ne monte pas au-delà sans passer à une offre
supérieure.

