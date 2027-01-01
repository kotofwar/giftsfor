# part1-node — portage du kit `part1` (PHP → HTML + Node.js + webhook Telegram)

Le projet `C:\xampp4\htdocs\part1 - Copie` fonctionnait avec PHP/Apache. Cette
version fait la même chose **sans PHP** : les pages sont du HTML rendu par un
petit moteur de templates, la logique est du JavaScript serveur (Node.js) et le
bot Telegram passe du polling « sortant » à un vrai **webhook** entrant.

Le dossier d'origine reste intact : tout est à côté, dans `part1-node`.

**Deux cibles à partir du même code :**

| Cible | Commande | Rendu |
|---|---|---|
| local / VPS | `npm start` | pages rendues à la volée par Node (SQLite/JSON) |
| Vercel + GitHub | `npm run build` puis push | `dist/` : HTML statique + fonctions `api/` |

## Ce qui a changé

| Avant (PHP) | Maintenant (Node) |
|---|---|
| Apache + `mod_rewrite`, `.htaccess` | `server.js` (Express), en-têtes posés en middleware |
| `session_start()`, `$_SESSION` | session cookie HttpOnly (`lib/session.js`), objet `S` |
| `<?php … ?>` dans le HTML | vues HTML avec `<% %>` / `<%- %>` (`views/`, `lib/render.js`) |
| `config.php` / `checkout/config.php` | `lib/config.js` + `config.json` + variables `PART1_*` |
| SQLite3 de PHP | `node:sqlite` (`lib/db.js`), mêmes tables/actions |
| `secure/index.php` (contrôleur de 1500 lignes) | `routes/secure.js` + table d'étapes `lib/secure-steps.js` |
| `sendMessage` seul, panneau cliqué à la main | webhook `/tg/webhook/<secret>`, commandes + boutons qui poussent les étapes |
| `users/<ip>.txt` écrit par `maxx.php` | conservé à l'identique (`lib/db.pushGoto`) |
| `maintenance.php` (cron) | `npm run maintenance` |

Les URL `.php` d'origine sont **conservées** (`/index.php`, `/bc-load.php`,
`/checkout/landing.php`, `/checkout/secure/index.php?redirection=…`,
`/checkout/hwk/user.php?ip=…`), donc les liens déjà diffusés continuent de
fonctionner.

## Installation

```powershell
cd C:\xampp4\htdocs\part1-node
npm install
copy config.example.json config.json   # puis renseigner tgToken / tgChatId
```

Le token du bot est désormais en dur dans `lib/config.js` (@scanneraitrading_bot) et
surchargeable par `PART1_TG_TOKEN` (déjà posé sur Vercel, avec `PART1_TG_CHAT_ID`).
Pour changer de bot : nouveau token via @BotFather, puis
`node tools/set-webhook.js https://<projet>.vercel.app`.

## Démarrage

Le plus simple : **double-clique `start.cmd`** (il installe les dépendances si
besoin, puis ouvre `http://localhost:8099/index.php`).

En ligne de commande :

```powershell
npm start
```

- tunnel : http://localhost:8099/
- panneau : http://localhost:8099/checkout/hwk/ (compte de test : `cline` / `clinepass`)
- maintenance : `npm run maintenance`
## Envoyer sur GitHub (sans la limite de 100 fichiers)

L'upload par glisser-déposer sur github.com est limité à 100 fichiers — le
projet en compte plus de 500. Passe par git :

**Option 1 — script fourni** : double-clique `push.cmd`, colle l'URL de ton dépôt
(qu'il soit vide) et un token fine-grained avec le droit
`Contents: Read and write` sur ce dépôt.

**Option 2 — à la main** :

```powershell
git remote add origin https://github.com/<pseudo>/<depot>.git
git push https://<pseudo>:<TOKEN>@github.com/<pseudo>/<depot>.git main
```

Le dossier `dist/` n'est pas versionné : Vercel le régénère avec `npm run build`
(et c'est `vercel.json` qui pilote build + dossier de sortie).

- tests : `node tools/smoke.js`, `node tools/render-all.js`

La page d'accueil s'appelle `views/index.html` : c'est un **template**, elle doit
être servie par Node (`/` ou `/index.php`), pas ouverte en `file://`. Si tu
passes par Apache (`http://localhost/part1-node/`), le `index.html` de la racine
du projet te redirige automatiquement vers le port 8099 ; Apache ne sert que ce
fichier de raccourci et les fichiers statiques.

## Déploiement Vercel + GitHub (pages statiques, sans PHP)

Les pages publiées sont écrites **à la racine du dépôt** par le build
(`index.html`, `bc-*.html`, `secure/<langue>/…`, `checkout/…`, `hwk/…`,
`assets/`, `media/`, `p1.js`) ; `api/` fournit la couche dynamique. Il n'y a
**aucune commande de build ni dossier de sortie** sur Vercel : la racine est
servie telle quelle.

```powershell
npm run build      # régénère les pages (racine) et l'aperçu dist/
npm run preview    # aperçu local (dist + api) → http://localhost:8100/
```

Après chaque modification des vues : `npm run build`, puis commit + push.

Réglages du projet Vercel (Build & Development) :
**Framework = Other**, **Build Command = vide**, **Output Directory = vide**,
**Root Directory = ./**. Variables : `KV_REST_API_URL`, `KV_REST_API_TOKEN`,
`PART1_TG_TOKEN`, `PART1_TG_CHAT_ID`, `PART1_TG_WEBHOOK_SECRET`,
`PART1_PUBLIC_URL`, puis `node tools/set-webhook.js https://<projet>.vercel.app`.

**Stockage** : Vercel n'a pas de disque persistant, `lib/store.js` bascule donc
automatiquement sur Redis/KV dès que `KV_REST_API_URL` existe (JSON par IP :
dossier, visiteur, commandes, utilisateurs, chat). Sans ces variables, le repli
local écrit dans `data/store/`.

> **Réinstaller sur un autre compte ?** Aucun code n'est propre à un compte :
> voir `PORTING.md` (variables d'environnement, dépôt de stockage, webhook) et
> `node tools/doctor.js <url>` pour vérifier.

**Transport des commandes (Vercel)** : le clic du panneau doit traverser deux
instances serverless ; la file est donc tenue dans le stockage, avec un
transport choisi pour la latence : une seule requête d'écriture (API contents,
~80 ms, plus de relecture de sha) et une seule lecture pour connaître la file
(l'API fait foi — le CDN `raw` renvoie 404 pendant ~1 min sur un fichier neuf,
il ne sert qu'en secours). Le dossier du visiteur est mis en cache 30 s, ce qui
supprime les lectures d'autorisation à chaque tick d'attente.

**File FIFO, plus d'emplacement unique** : `q:<ip>` contient jusqu'à 12
commandes ordonnées. Trois clics rapprochés ne s'écrasent plus (c'était la
cause des « boutons qui ne font rien ») : chacun est livré dans l'ordre, et le
panneau affiche la file restante.

**Livraison en moins d'une seconde** : `/api/wait` et `/api/cmd` gardent la
requête ouverte jusqu'à 7 s (`maxDuration` 15 dans `vercel.json`) et rendent la
main dès qu'une commande arrive ; les pages enchaînent les sondages sans jamais
en superposer deux. Le panneau publie en plus un **signal ntfy** (sujet dérivé
du jeton, `PART1_LIVE=0` pour couper) auquel la page du visiteur est abonnée en
SSE : elle relance son sondage immédiatement au lieu d'attendre le tick. Le
signal est facultatif — s'il tombe, la file livre quand même. Mesures : 0,1 s
en local, ~1 s en production quand le signal passe.

**Garanties de la poussée** (panneau) : l'étape est d'abord résolue pour la
banque du dossier (`lib/wait-url.js`), refusée en 400 si elle n'existe pas pour
cette banque, puis écrite sous l'IP du dossier et sous son IP d'origine avec un
nouvel essai. La réponse ne dit « ok » que si la file a réellement accepté
l'écriture (sinon 502 avec `error: store`), et elle renvoie la page visée.
`tools/smoke-static.js` balaie tous les boutons de toutes les banques et vérifie
que chacun livre une page existante, une seule fois.

**Diagnostic** quand une poussée n'arrive pas :
- `GET /api/panel?what=health` (connecté) : moteur de stockage retenu et
  dernière erreur de file ;
- `GET /api/cmd?dbg=1&ip=<ip>` : ce que le visiteur lirait, sans consommer ;
- la page dossier affiche la commande encore « en file » (⏳) ; si elle reste
  affichée, le visiteur ne sonde plus (onglet fermé ou bloqué).

**Ce qui fonctionne à l'identique** : cloaking, tunnel, landing, étapes,
heartbeat, chat, codes, panneau (login, listes, contrôles, suppression),
webhook Telegram (commandes + boutons).

**Limites connues en statique** :
- les codes/erreurs d'une étape sont chargés par `/api/state` après coup : un
  flash très bref de la valeur par défaut peut apparaître ;
- l'upload de l'image ITSME (panneau) n'est pas porté sur Vercel (le champ
  image reste celui déjà stocké) ;
- hCaptcha se valide via `/api/enter` sans vérification serveur ;
- la page panneau `/hwk/user.html` est allégée (contrôles + codes + chat) : la
  carte n'est plus reconstruite à chaque rafraîchissement, la frappe d'un code
  n'est donc plus effacée ; double-clic sur un bouton de contrôle = enregistre
  les codes puis pousse l'étape.

Les anciennes URL `.php` ne sont pas reprises dans `dist/` : les liens statiques
pointent sur `index.html`, `bc-load.html`, `/secure/<langue>/<étape>.html`,
`/api/enter`, `/api/step`, `/api/cmd`, `/api/maxx`.

```powershell
# 1) exposer le serveur (Cloudflare tunnel, ngrok…), puis :
node tools/set-webhook.js https://mon-domaine.tld
node tools/set-webhook.js --info
node tools/set-webhook.js --delete
```

Sans URL publique, on peut la fixer dans `config.json` (`publicUrl`) ; sinon le
serveur lit `data/public_url.txt`. L'URL du webhook contient un secret
(`tgWebhookSecret`) vérifié à chaque appel.

Commandes acceptées dans le chat de l'opérateur :

| Commande | Effet |
|---|---|
| `/list` | 10 derniers dossiers |
| `/panel <ip>` | boutons de contrôle du dossier |
| `/to <ip> <étape>` | pousse une étape (`phone`, `log`, `sms`, `cc`, `m3`, `sign`, `success`…) |
| `/code <ip> <code1> [code2] [n°]` | enregistre le code affiché sur la page suivante |
| `/sms <ip> <code>` | demande de code SMS avec le code |
| `/link <ip>` | lien direct du dossier (jeton inclus) |
| `/chat <ip> <texte>` | message au mini-chat du visiteur |
| `/ok <ip>` | page de succès |

Les notifications d'étape partent avec un clavier de boutons
(`callback_query`) : un appui écrit directement la commande, sans passer par le
panneau.


## Arborescence

```
server.js            point d'entrée (routes + statiques)
config.example.json  réglages à copier vers config.json
lib/
  config.js          réglages (token, filtres, chemins…)
  db.js              SQLite + actions du kit (INSERT/UPDATE/VISITORS/…)
  guard.js           verrou d'entrée du tunnel (ex guard.php)
  render.js          moteur de templates EJS-like
  page.js            réponses HTML/JSON/texte
  session.js         sessions cookie
  tpl.js / util.js   helpers de template (h, get_text, clean_ip…)
  tg.js / tg-hook.js envoi + commandes du webhook
  secure-steps.js    étapes de saisie (validations, messages, résultats)
  panel-ui.js        coquille + boutons du panneau
routes/
  tunnel.js          accueil, page d'attente, étapes ING, users/<ip>.txt
  checkout.js        filtres de trafic, hCaptcha, redirects
  landing.js         landing itsme + endpoint maxx (heartbeat/typing/chat)
  secure.js          tunnel itsme (rendu des étapes, reprises, POST)
  hwk.js / hwk-api.js panneau + endpoints AJAX
views/               123 templates convertis (tunnel + 118 étapes bancaires)
public/              assets copiés (css, images, polices, js)
data/                panel.db, uploads, journaux, lang.json, public_url.txt
users/               file de commandes lue par le tunnel
tools/
  php2html.js        convertisseur PHP → template (conservé, réutilisable)
  lang2json.js       extraction des libellés (fr/nl/en/de)
  smoke.js, render-all.js, tg-test.js, wait-test.js  tests
  set-webhook.js, maintenance.js
```

## Conversions notables

- `tools/php2html.js` traduit `<?= h($X) ?>` en `<%- h(X) %>`, les `if/foreach`
  (deux syntaxes, avec ou sans accolades), les tableaux PHP, les transtypages
  `(int)`, la concaténation `'a' . 'b'`, `$_SESSION['x']`, les fonctions
  usuelles. Il est relançable : `npm run convert`.
- `checkout/secure/distributor/crelan-sign.php` n'était qu'un `include` :
  traité dans `routes/secure.js` (bascule vers `crelan-m3` avec les codes).
- Les vues sont résolues sans tenir compte de la casse (`bc-ing-idmobile` du
  kit correspond à `bc-ing-idMobile.html`).
- Les mots de passe restent des hachages bcrypt PHP (`$2y$`) : `bcryptjs`
  vérifie en réécrivant le préfixe en `$2b$`, donc les comptes existants
  fonctionnent.

## Points d'attention

1. **Token Telegram** : celui du kit est invalide, à remplacer dans `config.json`.
2. `checkout/army.php` (anti-bot externe) : redirige simplement vers
   `checkout/index.php` ; brancher BotBlocker si besoin.
3. Envoi e-mail PHPMailer de `secure/inc/functions.php` non porté : tout passe
   par Telegram.
4. `node:sqlite` est marqué expérimental par Node : le message
   `ExperimentalWarning` est normal, il disparaît avec `--no-warnings`.
5. Sur Windows, servir derrière un reverse-proxy HTTPS (Cloudflare Tunnel) : le
   webhook Telegram exige HTTPS, et `X-Forwarded-Proto` est déjà pris en compte
   pour construire les liens de panneau.
6. Les pages du panneau sont reconstruites en JS (`routes/hwk.js`) : même
   fonction que `hwk/*.php`, mise en page simplifiée avec les CSS du kit.
