'use strict';

const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const sharp = require('sharp');
const QRCode = require('qrcode');
const webpush = require('web-push'); // v3 (CommonJS) : la v4 est en ESM et plante sur Vercel
const sql = require('./db');
const { buildStandings } = require('./communities');

// ============================================
// ÉDITION (contenu : candidates, quiz, Culture G)
// require statiques pour que Vercel embarque les fichiers
// ============================================

const EDITIONS = {
  2027: require('../editions/2027.js')
};
const EDITION_ID = String(process.env.EDITION || '2027');
const edition = EDITIONS[EDITION_ID];
if (!edition) throw new Error(`Édition inconnue : ${EDITION_ID}`);

const { candidates, cultureGQuestions } = edition;
const YEAR = edition.year;
const SEMI = Number(edition.semiFinalists) || 15; // nombre de qualifiées au premier tour
const candidateNames = new Set(candidates.map(c => c.name));

// Coups de cœur sur photo : un premier pronostic, avant l'émission, clos à heure fixe (edition.photoProno)
const PHOTO = edition.photoProno?.picks && edition.photoProno?.closesAt ? edition.photoProno : null;
const PHOTO_CLOSES = PHOTO ? Date.parse(PHOTO.closesAt) : 0;
const PHOTO_POINTS = { semi: 2, top5: 3, miss: 5, ...(PHOTO?.points || {}) };
const PHOTO_MAX = PHOTO ? PHOTO.picks * (PHOTO_POINTS.semi + PHOTO_POINTS.top5) + PHOTO_POINTS.miss : 0;
const photoClosed = () => Date.now() >= PHOTO_CLOSES;

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('SESSION_SECRET manquant ou trop court (32 caractères minimum).');
}
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-only-secret-change-me-dev-only-secret';

// ============================================
// INITIALISATION (une fois par démarrage à froid)
// Comptes admin : ADMIN_USERS="pseudo1:motdepasse1,pseudo2:motdepasse2"
// ============================================

function parseAdminUsers() {
  return String(process.env.ADMIN_USERS || '').split(',').map(entry => {
    const idx = entry.indexOf(':');
    return idx > 0 ? { pseudo: entry.slice(0, idx).trim(), password: entry.slice(idx + 1) } : null;
  }).filter(a => a && a.pseudo && a.password);
}

async function init() {
  const admins = parseAdminUsers();
  // L'organisateur joue lui aussi (il apparaît au classement) et il est forcément sur place
  await sql`update users set location = 'home' where is_admin and location is null`;
  if (admins.length === 0) {
    console.warn('⚠️  ADMIN_USERS non défini : aucun compte admin synchronisé.');
  }
  for (const a of admins) {
    const [existing] = await sql`select id, password, is_admin from users where pseudo = ${a.pseudo}`;
    if (existing && existing.is_admin && await bcrypt.compare(a.password, existing.password)) continue;
    const hash = await bcrypt.hash(a.password, 11);
    if (existing) {
      await sql`update users set password = ${hash}, is_admin = true where id = ${existing.id}`;
    } else {
      await sql.begin(async tx => {
        const [u] = await tx`insert into users (pseudo, password, is_admin, location) values (${a.pseudo}, ${hash}, true, 'home') returning id`;
        await tx`insert into scores (user_id) values (${u.id})`;
      });
    }
    console.log(`🔐 Compte admin synchronisé : ${a.pseudo}`);
  }
  // Les comptes sur place (dont l'organisateur) appartiennent à la communauté du lieu de la soirée
  const homeCommunity = (edition.party?.communities || []).find(c => c.location === 'home');
  if (homeCommunity) await sql`update users set community = ${homeCommunity.key} where location = 'home' and community is null`;
}

let readyPromise = null;
const ready = () => {
  if (!readyPromise) readyPromise = init().catch(e => { readyPromise = null; throw e; });
  return readyPromise;
};

// ============================================
// SESSIONS (table Postgres)
// ============================================

class PgStore extends session.Store {
  expiry(sess) {
    return sess?.cookie?.expires ? new Date(sess.cookie.expires) : new Date(Date.now() + 86400000);
  }
  get(sid, cb) {
    sql`select sess from sessions where sid = ${sid} and expires > now()`
      .then(([row]) => cb(null, row ? row.sess : null), cb);
  }
  set(sid, sess, cb) {
    sql`insert into sessions (sid, sess, expires) values (${sid}, ${sql.json(sess)}, ${this.expiry(sess)})
        on conflict (sid) do update set sess = excluded.sess, expires = excluded.expires`
      .then(() => cb?.(null), e => cb?.(e));
  }
  destroy(sid, cb) {
    sql`delete from sessions where sid = ${sid}`.then(() => cb?.(null), e => cb?.(e));
  }
  touch(sid, sess, cb) {
    sql`update sessions set expires = ${this.expiry(sess)} where sid = ${sid}`.then(() => cb?.(null), e => cb?.(e));
  }
}

// ============================================
// APPLICATION
// ============================================

const app = express();
app.set('trust proxy', isProduction ? 1 : false);
app.disable('x-powered-by');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Sur Vercel, l'instance est gelée dès qu'elle n'a plus de requête en cours : après une pause,
// on repart d'une connexion neuve à la base (voir src/db.js). Le seuil doit rester inférieur
// à l'idle_timeout du client Postgres (20 s).
const STALE_AFTER_MS = 8000;
let lastActivity = Date.now();
let inFlight = 0;
const WATCHDOG_MS = 8000;
let lastRecycle = 0;
app.use((req, res, next) => {
  if (process.env.VERCEL && inFlight === 0 && Date.now() - lastActivity > STALE_AFTER_MS) sql.recycle?.();
  inFlight++;
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    inFlight--;
    lastActivity = Date.now();
  };
  res.on('finish', settle);
  res.on('close', settle);
  // Garde-fou : si la base ne répond plus (connexion bloquée), la requête resterait pendue jusqu'au
  // « Task timed out » de Vercel, et toutes les suivantes avec elle. On coupe avant : connexion neuve,
  // réponse d'erreur propre, et l'appli (qui se rafraîchit toute seule) repart à la requête suivante.
  if (process.env.VERCEL) {
    const guard = setTimeout(() => {
      if (settled) return;
      console.error('Base muette, connexion recyclée :', req.method, req.path);
      if (Date.now() - lastRecycle > 3000) { lastRecycle = Date.now(); sql.recycle?.(); }
      if (!res.headersSent) res.status(503).json({ error: HICCUP });
    }, WATCHDOG_MS);
    res.on('finish', () => clearTimeout(guard));
    res.on('close', () => clearTimeout(guard));
  }
  next();
});

app.use(express.json({ limit: '400kb' }));
app.use((req, res, next) => { if (!req.body || typeof req.body !== 'object') req.body = {}; next(); });

app.use(async (req, res, next) => {
  try { await ready(); next(); } catch (e) { next(e); }
});

app.use(session({
  store: new PgStore(),
  name: 'mf.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  proxy: isProduction,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction
  }
}));

// Protection CSRF : les requêtes qui modifient des données doivent venir du site lui-même
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    let host;
    try { host = new URL(origin).host; } catch { host = null; }
    if (host !== req.get('host')) return res.status(403).json({ error: 'Origine non autorisée' });
  }
  next();
});

// Limiteur de débit partagé entre les instances (stocké en base)
function rateLimit(name, { windowMs, max }) {
  return async (req, res, next) => {
    try {
      const key = `${name}:${req.ip}`;
      const resetAt = new Date(Date.now() + windowMs);
      const [row] = await sql`
        insert into rate_limits (key, count, reset_at) values (${key}, 1, ${resetAt})
        on conflict (key) do update set
          count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
          reset_at = case when rate_limits.reset_at < now() then excluded.reset_at else rate_limits.reset_at end
        returning count`;
      if (row.count > max) return res.status(429).json({ error: 'Trop de tentatives, réessaie dans quelques minutes.' });
      if (Math.random() < 0.02) sql`delete from rate_limits where reset_at < now()`.catch(() => {});
      next();
    } catch (e) { next(e); }
  };
}
const authLimiter = rateLimit('auth', { windowMs: 15 * 60 * 1000, max: 80 });
const uploadLimiter = rateLimit('upload', { windowMs: 10 * 60 * 1000, max: 15 });

// Ouverture aux joueurs : tant que l'admin n'a pas ouvert l'appli (official_results.app_open),
// les joueurs peuvent s'inscrire et voir les candidates, mais aucun jeu n'est accessible.
let openCache = { value: false, at: 0 };
async function isAppOpen() {
  if (Date.now() - openCache.at < 5000) return openCache.value;
  const [row] = await sql`select app_open from official_results where id = 1`;
  openCache = { value: Boolean(row?.app_open), at: Date.now() };
  return openCache.value;
}
const CLOSED_MESSAGE = 'Les jeux ouvrent à la fin du compte à rebours : rendez-vous bientôt !';
// Avant l'ouverture, un joueur inscrit peut déjà entrer, voir les candidates et dire où il sera :
// seules ces routes lui répondent, tout le reste est refusé (et grisé à l'écran).
const PREVIEW_ROUTES = new Set(['GET /api/me', 'POST /api/me/location', 'POST /api/push/subscribe', 'POST /api/push/unsubscribe', 'GET /api/candidates', 'GET /api/official-results', 'GET /api/leaderboard']);

// Les pronostics peuvent s'ouvrir à heure fixe, avant le reste des jeux (edition.pronosOpenAt)
const PRONOS_OPEN_AT = edition.pronosOpenAt ? Date.parse(edition.pronosOpenAt) : null;
const pronosEarly = (req) => Boolean(PRONOS_OPEN_AT) && Date.now() >= PRONOS_OPEN_AT && `${req.baseUrl}${req.path}`.startsWith('/api/pronostics');

// Authentification : utilisateur rechargé depuis la base à chaque requête
const requireAuth = async (req, res, next) => {
  try {
    if (!req.session.userId) return res.status(401).json({ error: 'Non authentifié' });
    const [user] = await sql`select id, pseudo::text as pseudo, is_admin, location, community, team from users where id = ${req.session.userId}`;
    if (!user) return res.status(401).json({ error: 'Non authentifié' });
    if (!user.is_admin && !PREVIEW_ROUTES.has(`${req.method} ${req.baseUrl}${req.path}`) && !pronosEarly(req) && !await isAppOpen()) {
      return res.status(403).json({ error: CLOSED_MESSAGE });
    }
    req.user = user;
    next();
  } catch (e) { next(e); }
};
const requireAdmin = (req, res, next) => {
  if (!req.user?.is_admin) return res.status(403).json({ error: 'Accès non autorisé' });
  next();
};

// ============================================
// HELPERS
// ============================================

const PSEUDO_REGEX = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{1,23}$/u;
function validatePseudo(pseudo) {
  if (typeof pseudo !== 'string') return 'Pseudo requis';
  if (!PSEUDO_REGEX.test(pseudo.trim().normalize('NFC'))) {
    return 'Pseudo invalide : 2 à 24 caractères (lettres, chiffres, espace, - _ .)';
  }
  return null;
}
const cleanPseudo = p => p.trim().normalize('NFC');

const normalizeText = (s) => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();

function validateCandidateList(list, size, { exact = false, allowed = candidateNames } = {}) {
  if (!Array.isArray(list)) return null;
  const unique = [...new Set(list)];
  if (unique.length !== list.length) return null;
  if (unique.some(n => typeof n !== 'string' || !allowed.has(n))) return null;
  if (exact ? unique.length !== size : unique.length > size) return null;
  return unique;
}
// null si vide, undefined si invalide
const validCandidateOrNull = (name, allowed = candidateNames) =>
  (typeof name === 'string' && allowed.has(name)) ? name : (name ? undefined : null);

const publicCultureGQuestion = (q) => {
  const { correct, info, bonus, ...rest } = q;
  return bonus ? { ...rest, bonus: { question: bonus.question, points: bonus.points } } : rest;
};

const cultureGIndex = new Map();
Object.entries(cultureGQuestions).forEach(([key, cat]) =>
  cat.questions.forEach(q => cultureGIndex.set(q.id, { question: q, categoryKey: key })));
const cultureGTotalQuestions = cultureGIndex.size;
const cultureGTotalPoints = Object.values(cultureGQuestions).reduce((t, c) => t + c.totalPoints, 0);

// Erreurs du client Postgres quand la connexion est coupée (recyclage, coupure réseau) : la base va bien
const DB_CUT = new Set(['CONNECTION_DESTROYED', 'CONNECTION_CLOSED', 'CONNECTION_ENDED', 'CONNECT_TIMEOUT']);
const HICCUP = 'Le serveur a eu un hoquet. Réessaie dans un instant.';

// Une lecture (GET) interrompue par une coupure de connexion est refaite une fois, sur une connexion neuve.
// Les écritures ne sont jamais rejouées : on ne sait pas si la base les a déjà prises en compte.
const wrap = fn => (req, res, next) => {
  const run = () => Promise.resolve().then(() => fn(req, res, next));
  run()
    .catch(err => (req.method === 'GET' && DB_CUT.has(err?.code) && !res.headersSent ? run() : Promise.reject(err)))
    .catch(next);
};

// URL de la photo costume (versionnée pour le cache)
const photoUrl = (userId, version) => (version ? `/api/photos/${userId}?v=${version}` : null);

// ============================================
// CALCUL DES SCORES
// ============================================

const SCORING = { top15: 5, bonusTop15: 10, top5: 8, bonusTop5: 20, finalPosition: 8, pronoOr: 80 };

const recomputeTotals = (tx) => tx`update scores set total_score = culture_g_score + pronostics_score + defis_score + blind_points + karaoke_points + pique_points + tortilla_points`; // les mini-jeux ont leur propre classement, hors total

const bonusTop5Won = (prono, official) => Boolean(prono.bonus_top5)
  && (official.top15 || []).includes(prono.bonus_top5) && !(official.top5 || []).includes(prono.bonus_top5);

function computePronoScore(prono, official) {
  const step = official.current_step || 0;
  const top15 = official.top15 || [];
  const top5 = official.top5 || [];
  const final = official.classement_final || [];
  const stats = { bonusTop15: false, bonusTop5: false, pronoOr: false };
  let score = 0;
  // Coups de cœur sur photo : chaque choix rapporte à chaque tour qu'il passe
  const photo = PHOTO ? (prono.photo_picks || []) : [];
  if (step >= 1) score += photo.filter(c => top15.includes(c)).length * PHOTO_POINTS.semi;
  if (step >= 2) score += photo.filter(c => top5.includes(c)).length * PHOTO_POINTS.top5;
  if (step >= 3 && final[0] && photo.includes(final[0])) score += PHOTO_POINTS.miss;
  if (step >= 1) {
    (prono.top15 || []).forEach(c => { if (top15.includes(c)) score += SCORING.top15; });
    if (prono.bonus_top15 && !top15.includes(prono.bonus_top15)) { score += SCORING.bonusTop15; stats.bonusTop15 = true; }
  }
  if (step >= 2) {
    (prono.top5 || []).forEach(c => { if (top5.includes(c)) score += SCORING.top5; });
    // La « déception » doit être une qualifiée du premier tour qui rate le Top 5 : un choix fait avant
    // le premier tour et éliminé d'emblée ne rapporte rien (l'écran demande alors d'en choisir une autre).
    if (bonusTop5Won(prono, official)) { score += SCORING.bonusTop5; stats.bonusTop5 = true; }
  }
  if (step >= 3) {
    (prono.classement_final || []).forEach((c, i) => { if (final[i] === c) score += SCORING.finalPosition; });
    if (prono.prono_or && prono.prono_or === final[0]) { score += SCORING.pronoOr; stats.pronoOr = true; }
  }
  return { score, stats };
}

// Détail des points de pronostics, ligne par ligne (écran admin). Mêmes règles que computePronoScore :
// la somme des lignes est toujours égale au score.
function pronoBreakdown(prono, official) {
  const step = official.current_step || 0;
  const top15 = official.top15 || [], top5 = official.top5 || [], final = official.classement_final || [];
  const photo = PHOTO ? (prono.photo_picks || []) : [];
  const lines = [];
  const add = (label, count, each, pts) => lines.push({ label, count, each, pts });
  if (PHOTO && step >= 1) { const n = photo.filter(c => top15.includes(c)).length; add(`Coups de cœur photo dans le Top ${SEMI}`, n, PHOTO_POINTS.semi, n * PHOTO_POINTS.semi); }
  if (PHOTO && step >= 2) { const n = photo.filter(c => top5.includes(c)).length; add('Coups de cœur photo dans le Top 5', n, PHOTO_POINTS.top5, n * PHOTO_POINTS.top5); }
  if (PHOTO && step >= 3) { const n = final[0] && photo.includes(final[0]) ? 1 : 0; add('Coup de cœur photo élue Miss France', n, PHOTO_POINTS.miss, n * PHOTO_POINTS.miss); }
  if (step >= 1) {
    const n = (prono.top15 || []).filter(c => top15.includes(c)).length; add(`Top ${SEMI} : bonnes candidates`, n, SCORING.top15, n * SCORING.top15);
    const b = prono.bonus_top15 && !top15.includes(prono.bonus_top15) ? 1 : 0; add(`Bonus Top ${SEMI} (pariée éliminée)`, b, SCORING.bonusTop15, b * SCORING.bonusTop15);
  }
  if (step >= 2) {
    const n = (prono.top5 || []).filter(c => top5.includes(c)).length; add('Top 5 : bonnes candidates', n, SCORING.top5, n * SCORING.top5);
    const b = bonusTop5Won(prono, official) ? 1 : 0; add('Bonus Top 5 (déception)', b, SCORING.bonusTop5, b * SCORING.bonusTop5);
  }
  if (step >= 3) {
    const n = (prono.classement_final || []).filter((c, i) => final[i] === c).length; add('Classement final : bonnes places', n, SCORING.finalPosition, n * SCORING.finalPosition);
    const o = prono.prono_or && prono.prono_or === final[0] ? 1 : 0; add("Prono d'Or", o, SCORING.pronoOr, o * SCORING.pronoOr);
  }
  return lines;
}

const recomputePronostics = () => sql.begin(async tx => {
  const [official] = await tx`select * from official_results where id = 1`;
  const counts = { usersUpdated: 0, bonusTop15: 0, bonusTop5: 0, pronoOr: 0 };
  await tx`update scores set pronostics_score = 0`;
  for (const prono of await tx`select * from pronostics`) {
    const { score, stats } = computePronoScore(prono, official);
    await tx`update scores set pronostics_score = ${score} where user_id = ${prono.user_id}`;
    counts.usersUpdated++;
    if (stats.bonusTop15) counts.bonusTop15++;
    if (stats.bonusTop5) counts.bonusTop5++;
    if (stats.pronoOr) counts.pronoOr++;
  }
  await recomputeTotals(tx);
  return counts;
});

// Points aux 3 premiers ; les ex-aequo partagent le même rang.
async function awardByRank(tx, rows, column, pointsTable) {
  await tx`update scores set ${tx(column)} = 0`;
  const awarded = [];
  let rank = 0;
  for (let i = 0; i < rows.length; i++) {
    if (i === 0 || rows[i].v !== rows[i - 1].v) rank = i;
    if (rank >= pointsTable.length) break;
    await tx`update scores set ${tx(column)} = ${pointsTable[rank]} where user_id = ${rows[i].id}`;
    awarded.push({ pseudo: rows[i].pseudo, rank: rank + 1, value: rows[i].v, points: pointsTable[rank] });
  }
  await recomputeTotals(tx);
  return awarded;
}

const recalculateCultureGPoints = () => sql.begin(async tx => awardByRank(tx, await tx`
  select u.id, u.pseudo::text as pseudo, s.culture_g_correct as v from users u join scores s on u.id = s.user_id
  where s.culture_g_correct > 0 order by s.culture_g_correct desc`, 'culture_g_score', [15, 10, 5]));

const recalculateCostumePoints = () => sql.begin(async tx => awardByRank(tx, await tx`
  select u.id, u.pseudo::text as pseudo, count(cv.voter_id) as v from users u join costume_votes cv on u.id = cv.voted_for
  group by u.id order by v desc`, 'defis_score', [30, 20, 10]));

// ============================================
// ROUTES : ÉDITION & AUTHENTIFICATION
// ============================================

app.get('/api/edition', wrap(async (req, res) => {
  res.json({
    open: await isAppOpen(),
    build: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 12),
    place: edition.party?.place || null,
    communities: COMMUNITIES.map(c => ({ key: c.key, name: c.name, location: c.location, blurb: c.blurb || '', games: c.games })),
    blindRooms: ROOMS.map(r => ({ id: r.id, name: r.name || r.id, host: r.host || null })),
    teams: TEAMS,
    theme: edition.theme || null,
    pique: PIQUE ? { name: PIQUE.name || 'Ça pique', count: PEPPERS.length, maxPoints: PIQUE_MAX } : null,
    tortilla: TORTILLA ? { name: TORTILLA.name, points: TORTILLA_POINTS } : null,
    mini: MINI ? { points: MINI.points, cap: MINI.cap } : null,
    pronosOpenAt: PRONOS_OPEN_AT,
    photoProno: PHOTO ? { picks: PHOTO.picks, closesAt: PHOTO_CLOSES, closed: photoClosed(), points: PHOTO_POINTS, maxPoints: PHOTO_MAX } : null,
    pushKey: VAPID ? VAPID.publicKey : null,
    year: YEAR,
    semiFinalists: SEMI,
    electionDate: edition.electionDate,
    venue: edition.venue,
    cultureGLabel: edition.cultureGLabel,
    candidatesCount: candidates.length,
    cultureGCount: cultureGTotalQuestions,
    cultureGMaxPoints: cultureGTotalPoints
  });
}));

function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate(err => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save(e => (e ? reject(e) : resolve()));
    });
  });
}

// Connexion : un joueur entre avec son pseudo + le code de soirée (variable PARTY_CODE,
// insensible à la casse) ; son compte est créé à la première connexion.
// Les admins, eux, gardent leur mot de passe (ADMIN_USERS), saisi dans le même champ.
// Tant que l'appli est fermée, un joueur identifié ne voit que la Une (compte à rebours) et les candidates
// (requireAuth lui refuse les autres routes, voir PREVIEW_ROUTES).
const PARTY_CODE = String(process.env.PARTY_CODE || '').trim().toUpperCase();
if (!PARTY_CODE) console.warn('⚠️  PARTY_CODE non défini : les joueurs ne peuvent pas se connecter.');
const NO_PASSWORD = '!'; // les joueurs n'ont pas de mot de passe (valeur qu'aucun hash bcrypt ne peut égaler)

const findUser = async (p) => (await sql`select id, pseudo::text as pseudo, password, is_admin, location, community, team from users where pseudo = ${p}`)[0];
// Où le joueur regarde l'élection : 'home' (sur place, chez l'organisateur) ou 'away' (ailleurs)
const cleanLocation = (v) => (v === 'home' || v === 'away' ? v : null);

// Communautés (edition.party.communities) : chacune a son lieu (sur place / à distance) et ses épreuves (`games`)
const COMMUNITIES = edition.party?.communities || [];
const communityOf = (key) => COMMUNITIES.find(c => c.key === key) || null;
const cleanCommunity = (v) => (communityOf(v) ? v : null);
// Réponse « où / avec qui » d'un joueur : la communauté donne le lieu ; un ancien écran n'envoie que le lieu
function resolvePlace(body) {
  const community = cleanCommunity(body?.community);
  if (community) return { community, location: communityOf(community).location };
  const location = cleanLocation(body?.location);
  const home = location === 'home' ? COMMUNITIES.find(c => c.location === 'home') : null;
  return { community: home ? home.key : null, location };
}
// Concours de costume : fermé aux communautés qui n'ont pas cette épreuve (l'organisateur y a toujours accès)
const NO_COSTUME = COMMUNITIES.filter(c => !c.games.includes('costume')).map(c => c.key);
const inCostume = (r) => !NO_COSTUME.includes(r.community);
const costumeAllowed = (u) => Boolean(u.is_admin) || !NO_COSTUME.includes(u.community);
const costumeClosed = (res) => res.status(403).json({ error: "Le concours de costume n'est pas ouvert à ta communauté." });

// Équipes : réservées aux joueurs sur place, tirées au hasard en gardant des effectifs égaux
const TEAMS = edition.party?.teams || [];
const teamOf = (key) => TEAMS.find(t => t.key === key) || null;
async function syncTeam(userId, location, current) {
  if (!TEAMS.length) return null;
  if (location !== 'home') {
    if (current) await sql`update users set team = null where id = ${userId}`;
    return null;
  }
  if (teamOf(current)) return current;
  const counts = await sql`select team, count(*) as n from users where not is_admin and location = 'home' and team is not null group by team`;
  const size = (key) => Number(counts.find(c => c.team === key)?.n || 0);
  const smallest = Math.min(...TEAMS.map(t => size(t.key)));
  const pool = TEAMS.filter(t => size(t.key) === smallest);
  const team = pool[crypto.randomInt(pool.length)].key;
  await sql`update users set team = ${team} where id = ${userId}`;
  return team;
}

app.post('/api/login', authLimiter, wrap(async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code : '';
  const pseudoError = validatePseudo(req.body.pseudo);
  if (pseudoError) return res.status(400).json({ error: pseudoError });
  if (!code.trim()) return res.status(400).json({ error: 'Mot de passe requis' });
  const p = cleanPseudo(req.body.pseudo);

  const place = resolvePlace(req.body);
  let user = await findUser(p);
  let created = false;
  if (user?.is_admin) {
    if (!await bcrypt.compare(code.slice(0, 72), user.password)) {
      return res.status(401).json({ error: 'Mot de passe organisateur incorrect' });
    }
  } else {
    if (!PARTY_CODE) return res.status(503).json({ error: "Le mot de passe de la soirée n'est pas encore configuré." });
    if (code.trim().toUpperCase() !== PARTY_CODE) return res.status(401).json({ error: 'Mot de passe de la soirée incorrect' });
    if (!user) {
      if (/^admin/i.test(p)) return res.status(400).json({ error: 'Ce pseudo est réservé' });
      try {
        user = await sql.begin(async tx => {
          const [u] = await tx`insert into users (pseudo, password, location, community) values (${p}, ${NO_PASSWORD}, ${place.location}, ${place.community}) returning id, pseudo::text as pseudo, is_admin, location, community`;
          await tx`insert into scores (user_id) values (${u.id})`;
          return u;
        });
        created = true;
      } catch (e) {
        if (e.code !== '23505') throw e;
        user = await findUser(p); // créé au même instant depuis un autre téléphone
        if (!user || user.is_admin) return res.status(409).json({ error: 'Réessaie dans un instant.' });
      }
    }
  }

  // Un joueur qui se reconnecte peut changer de communauté (et donc de lieu)
  if (!user.is_admin && (place.location || place.community)) {
    const location = place.location ?? user.location ?? null;
    let community = place.community ?? user.community ?? null;
    // Ancien écran (lieu seul) : on n'invente pas de communauté, on retire celle qui ne correspond plus au lieu
    if (!place.community && community && communityOf(community)?.location !== location) community = null;
    if (location !== (user.location ?? null) || community !== (user.community ?? null)) {
      await sql`update users set location = ${location}, community = ${community} where id = ${user.id}`;
      user.location = location; user.community = community;
    }
  }
  if (!user.is_admin) user.team = await syncTeam(user.id, user.location, user.team);
  await startSession(req, user.id);
  res.json({ success: true, userId: user.id, pseudo: user.pseudo, isAdmin: user.is_admin, created, location: user.location || null, community: user.community || null, open: await isAppOpen() });
}));

app.post('/api/me/location', requireAuth, wrap(async (req, res) => {
  const { location, community } = resolvePlace(req.body);
  if (!location) return res.status(400).json({ error: 'Choix invalide' });
  await sql`update users set location = ${location}, community = ${community} where id = ${req.user.id}`;
  const team = req.user.is_admin ? null : await syncTeam(req.user.id, location, req.user.team);
  res.json({ success: true, location, community, team });
}));

app.get('/api/session', wrap(async (req, res) => {
  const open = await isAppOpen();
  if (!req.session.userId) return res.json({ loggedIn: false, open });
  const [user] = await sql`select pseudo::text as pseudo, is_admin, location, community from users where id = ${req.session.userId}`;
  if (!user) return res.json({ loggedIn: false, open });
  res.json({ loggedIn: true, pseudo: user.pseudo, isAdmin: user.is_admin, location: user.location || null, community: user.community || null, open });
}));

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('mf.sid');
    res.json({ success: true });
  });
});

app.get('/api/me', requireAuth, wrap(async (req, res) => {
  // Joueur sur place sans équipe (compte plus ancien que les équipes) : on le tire au sort maintenant
  if (!req.user.is_admin && req.user.location === 'home' && !teamOf(req.user.team)) {
    req.user.team = await syncTeam(req.user.id, 'home', req.user.team);
  }
  const [score] = await sql`select * from scores where user_id = ${req.user.id}`;
  res.json({
    user: { id: req.user.id, pseudo: req.user.pseudo, is_admin: req.user.is_admin ? 1 : 0, isAdmin: req.user.is_admin, location: req.user.location || null, community: req.user.community || null, team: req.user.team || null, room: userRoom(req.user) || null, blindHost: isRoomHost(req.user), avatar: null },
    partyCode: PARTY_CODE || null,
    score
  });
}));

// ============================================
// ROUTES : QUESTIONNAIRE CULTURE G
// ============================================

function gradeCultureG(question, answer, bonusAnswer) {
  let isCorrect = false;
  let correctAnswer = '';
  if (question.type === 'single') {
    isCorrect = answer !== null && answer !== '' && Number(answer) === question.correct;
    correctAnswer = question.answers[question.correct];
  } else if (question.type === 'multiple') {
    const user = Array.isArray(answer) ? [...new Set(answer.map(Number))].sort((a, b) => a - b) : [];
    const expected = [...question.correct].sort((a, b) => a - b);
    isCorrect = user.length === expected.length && user.every((v, i) => v === expected[i]);
    correctAnswer = question.correct.map(i => question.answers[i]).join(', ');
  } else if (question.type === 'text') {
    const user = normalizeText(answer);
    isCorrect = user !== '' && question.correct.some(c => normalizeText(c) === user);
    correctAnswer = question.correct[0];
  }
  let points = isCorrect ? question.points : 0;
  let bonusCorrect = false;
  if (question.bonus && bonusAnswer) {
    bonusCorrect = question.bonus.correct.some(c => normalizeText(c) === normalizeText(bonusAnswer));
    if (bonusCorrect) points += question.bonus.points;
  }
  return { isCorrect, points, correctAnswer, bonusCorrect, bonusPoints: bonusCorrect ? question.bonus.points : 0 };
}

const limitAnswer = (a) => {
  if (Array.isArray(a)) return a.slice(0, 20).map(Number);
  if (typeof a === 'number') return a;
  if (typeof a === 'string') return a.slice(0, 200);
  return null;
};

app.get('/api/culture-g/questions', requireAuth, wrap(async (req, res) => {
  const answered = new Set((await sql`select question_id from culture_g_answers where user_id = ${req.user.id}`).map(a => a.question_id));
  const categories = {};
  Object.entries(cultureGQuestions).forEach(([key, cat]) => {
    categories[key] = {
      name: cat.name,
      totalPoints: cat.totalPoints,
      questions: cat.questions.map(q => ({ ...publicCultureGQuestion(q), answered: answered.has(q.id) }))
    };
  });
  res.json({
    categories,
    totalQuestions: cultureGTotalQuestions,
    answeredCount: answered.size,
    totalPoints: cultureGTotalPoints,
    isCompleted: answered.size >= cultureGTotalQuestions
  });
}));

app.get('/api/culture-g/progress', requireAuth, wrap(async (req, res) => {
  const answers = await sql`select question_id, is_correct, points from culture_g_answers where user_id = ${req.user.id}`;
  const categoryProgress = {};
  Object.entries(cultureGQuestions).forEach(([key, cat]) => {
    const catAnswers = answers.filter(a => cultureGIndex.get(a.question_id)?.categoryKey === key);
    categoryProgress[key] = {
      name: cat.name,
      answered: catAnswers.length,
      total: cat.questions.length,
      points: catAnswers.reduce((s, a) => s + (a.points || 0), 0),
      maxPoints: cat.totalPoints
    };
  });
  res.json({
    totalAnswers: answers.length,
    totalQuestions: cultureGTotalQuestions,
    correctAnswers: answers.filter(a => a.is_correct).length,
    totalPoints: answers.reduce((s, a) => s + (a.points || 0), 0),
    maxPoints: cultureGTotalPoints,
    categoryProgress,
    isCompleted: answers.length >= cultureGTotalQuestions
  });
}));

app.post('/api/culture-g/answer', requireAuth, wrap(async (req, res) => {
  const entry = cultureGIndex.get(req.body.questionId);
  if (!entry) return res.status(404).json({ error: 'Question non trouvée' });
  const answer = limitAnswer(req.body.answer);
  const bonusAnswer = limitAnswer(req.body.bonusAnswer);
  const r = gradeCultureG(entry.question, answer, bonusAnswer);

  const inserted = await sql.begin(async tx => {
    const ins = await tx`insert into culture_g_answers (user_id, question_id, answer, is_correct, points)
      values (${req.user.id}, ${entry.question.id}, ${tx.json({ main: answer, bonus: bonusAnswer })}, ${r.isCorrect}, ${r.points})
      on conflict do nothing`;
    if (ins.count === 0) return false;
    if (r.isCorrect) await tx`update scores set culture_g_correct = culture_g_correct + 1 where user_id = ${req.user.id}`;
    return true;
  });
  if (!inserted) return res.status(400).json({ error: 'Tu as déjà répondu à cette question' });

  await recalculateCultureGPoints();
  res.json({
    correct: r.isCorrect, rawPoints: r.points, correctAnswer: r.correctAnswer,
    bonusCorrect: r.bonusCorrect, bonusPoints: r.bonusPoints, info: entry.question.info || null
  });
}));

app.post('/api/culture-g/submit-category', requireAuth, wrap(async (req, res) => {
  const { categoryKey, answers } = req.body;
  const category = Object.hasOwn(cultureGQuestions, categoryKey) ? cultureGQuestions[categoryKey] : null;
  if (!category) return res.status(404).json({ error: 'Catégorie non trouvée' });
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    return res.status(400).json({ error: 'Réponses invalides' });
  }

  const results = [];
  let totalPoints = 0;
  let correctCount = 0;
  await sql.begin(async tx => {
    for (const question of category.questions) {
      if (!Object.hasOwn(answers, question.id)) continue;
      const data = answers[question.id] || {};
      const main = limitAnswer(data.main);
      const bonus = limitAnswer(data.bonus);
      const r = gradeCultureG(question, main, bonus);
      const ins = await tx`insert into culture_g_answers (user_id, question_id, answer, is_correct, points)
        values (${req.user.id}, ${question.id}, ${tx.json({ main, bonus })}, ${r.isCorrect}, ${r.points})
        on conflict do nothing`;
      if (ins.count === 0) continue;
      totalPoints += r.points;
      if (r.isCorrect) correctCount++;
      results.push({ questionId: question.id, question: question.question, isCorrect: r.isCorrect, points: r.points, correctAnswer: r.correctAnswer, info: question.info || null });
    }
    if (correctCount > 0) await tx`update scores set culture_g_correct = culture_g_correct + ${correctCount} where user_id = ${req.user.id}`;
  });

  await recalculateCultureGPoints();
  res.json({ success: true, rawPoints: totalPoints, totalPoints, correctCount, results });
}));

app.get('/api/culture-g/leaderboard', requireAuth, wrap(async (req, res) => {
  const rows = await sql`
    select u.id, u.pseudo::text as pseudo,
           coalesce((select sum(points) from culture_g_answers where user_id = u.id), 0) as raw_score,
           s.culture_g_score as awarded_points
    from users u left join scores s on u.id = s.user_id
    order by raw_score desc, u.pseudo asc`;
  res.json(rows.map(r => ({ ...r, raw_score: Number(r.raw_score), max_score: cultureGTotalPoints })));
}));

// ============================================
// ROUTES : PRONOSTICS
// ============================================

app.get('/api/candidates', requireAuth, (req, res) => res.json(candidates));

const getOfficial = async () => {
  const [row] = await sql`select * from official_results where id = 1`;
  if (!row) throw Object.assign(new Error('Résultats officiels illisibles'), { status: 503 });
  return row;
};

async function upsertProno(userId, fields) {
  const row = { user_id: userId, ...fields, submitted_at: new Date() };
  const cols = Object.keys(row);
  await sql`insert into pronostics ${sql(row, cols)}
    on conflict (user_id) do update set ${sql(row, cols.filter(c => c !== 'user_id'))}`;
}

app.post('/api/pronostics/photo', requireAuth, wrap(async (req, res) => {
  if (!PHOTO) return res.status(404).json({ error: 'Pas de pronostic photo cette année' });
  const official = await getOfficial();
  if (photoClosed() || official.current_step >= 1) {
    return res.status(403).json({ error: 'Les coups de cœur sur photo sont clos, tu ne peux plus les modifier.' });
  }
  const picks = validateCandidateList(req.body.picks, PHOTO.picks);
  if (!picks) return res.status(400).json({ error: `Sélection invalide (${PHOTO.picks} candidates maximum, sans doublon).` });
  await upsertProno(req.user.id, { photo_picks: sql.json(picks) });
  res.json({ success: true, message: 'Coups de cœur enregistrés !' });
}));

app.post('/api/pronostics/top15', requireAuth, wrap(async (req, res) => {
  const official = await getOfficial();
  if (official.current_step >= 1) {
    return res.status(403).json({ error: `Le Top ${SEMI} officiel a été validé, tu ne peux plus modifier tes pronostics.` });
  }
  const top15 = validateCandidateList(req.body.top15, SEMI);
  const bonusTop15 = validCandidateOrNull(req.body.bonusTop15);
  const pronoOr = validCandidateOrNull(req.body.pronoOr);
  if (!top15 || bonusTop15 === undefined || pronoOr === undefined) {
    return res.status(400).json({ error: `Sélection invalide (${SEMI} candidates maximum, sans doublon).` });
  }
  await upsertProno(req.user.id, { top15: sql.json(top15), bonus_top15: bonusTop15, prono_or: pronoOr });
  res.json({ success: true, message: `Top ${SEMI} et Prono d'Or enregistrés !` });
}));

app.post('/api/pronostics/top5', requireAuth, wrap(async (req, res) => {
  const official = await getOfficial();
  if (official.current_step >= 2) {
    return res.status(403).json({ error: 'Le Top 5 officiel a été validé, tu ne peux plus modifier tes pronostics.' });
  }
  const allowed = official.current_step >= 1 ? new Set(official.top15 || []) : candidateNames;
  const top5 = validateCandidateList(req.body.top5, 5, { allowed });
  const bonusTop5 = validCandidateOrNull(req.body.bonusTop5, allowed);
  if (!top5 || bonusTop5 === undefined) {
    return res.status(400).json({ error: 'Sélection invalide (5 candidates maximum, sans doublon).' });
  }
  await upsertProno(req.user.id, { top5: sql.json(top5), bonus_top5: bonusTop5 });
  res.json({ success: true, message: 'Top 5 enregistré !' });
}));

app.post('/api/pronostics/final', requireAuth, wrap(async (req, res) => {
  const official = await getOfficial();
  if (official.current_step >= 3) {
    return res.status(403).json({ error: 'Le classement final officiel a été validé, tu ne peux plus modifier tes pronostics.' });
  }
  const allowed = official.current_step >= 2 ? new Set(official.top5 || []) : candidateNames;
  const classement = validateCandidateList(req.body.classementFinal, 5, { exact: true, allowed });
  if (!classement) return res.status(400).json({ error: 'Classement invalide : 5 candidates différentes requises.' });
  await upsertProno(req.user.id, { classement_final: sql.json(classement) });
  res.json({ success: true, message: 'Classement final enregistré !' });
}));

app.get('/api/pronostics', requireAuth, wrap(async (req, res) => {
  const [p] = await sql`select * from pronostics where user_id = ${req.user.id}`;
  if (!p) return res.json(null);
  res.json({ ...p, photo_picks: p.photo_picks || [], top15: p.top15 || [], top5: p.top5 || [], classement_final: p.classement_final || [], prono_or: p.prono_or || null });
}));

// Défis : fonctionnalité désactivée (aucun défi défini)
app.get('/api/defis', requireAuth, (req, res) => res.json(null));
app.post('/api/defis/complete', requireAuth, (req, res) => res.status(404).json({ error: 'Défi non trouvé' }));

// ============================================
// ROUTES : CONCOURS DU MEILLEUR COSTUME
// Photos stockées en base (bytea), ré-encodées en JPEG 800 px sans métadonnées
// ============================================

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 }, // limite Vercel : 4,5 Mo par requête
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'].includes(file.mimetype)) cb(null, true);
    else cb(Object.assign(new Error('Type de fichier non supporté. Utilise JPG, PNG ou WebP.'), { status: 400 }));
  }
});

app.get('/api/photos/:userId', requireAuth, wrap(async (req, res) => {
  const userId = Number(req.params.userId);
  const [photo] = await sql`
    select p.data, p.mime, u.costume_photo_public from costume_photos p join users u on u.id = p.user_id
    where p.user_id = ${userId}`;
  if (!photo || !(photo.costume_photo_public || userId === req.user.id || req.user.is_admin)) {
    return res.status(404).json({ error: 'Photo introuvable' });
  }
  res.setHeader('Content-Type', photo.mime);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.send(photo.data);
}));

app.get('/api/costume/players', requireAuth, wrap(async (req, res) => {
  const rows = await sql`
    select u.id, u.pseudo::text as pseudo, u.community, case when u.costume_photo_public then p.version end as version
    from users u left join costume_photos p on p.user_id = u.id order by u.pseudo`;
  res.json(rows.filter(inCostume).map(r => ({ id: r.id, pseudo: r.pseudo, costume_photo: photoUrl(r.id, r.version) })));
}));

app.get('/api/costume/players-for-vote', requireAuth, wrap(async (req, res) => {
  const others = await sql`select id, pseudo::text as pseudo, community from users where id <> ${req.user.id} order by pseudo`;
  res.json(others.filter(inCostume).map(({ id, pseudo }) => ({ id, pseudo })));
}));

app.get('/api/costume/my-photo', requireAuth, wrap(async (req, res) => {
  const [r] = await sql`select u.costume_photo_public, p.version from users u left join costume_photos p on p.user_id = u.id where u.id = ${req.user.id}`;
  res.json({ photo: photoUrl(req.user.id, r?.version), isPublic: Boolean(r?.version && r.costume_photo_public) });
}));

app.post('/api/costume/upload-photo', requireAuth, uploadLimiter, upload.single('photo'), wrap(async (req, res) => {
  if (!costumeAllowed(req.user)) return costumeClosed(res);
  if (!req.file) return res.status(400).json({ error: 'Aucune photo fournie' });
  let data;
  try {
    data = await sharp(req.file.buffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
  } catch (e) {
    return res.status(400).json({ error: 'Image illisible. Essaie avec une photo JPG ou PNG.' });
  }
  const version = Date.now();
  await sql.begin(async tx => {
    await tx`insert into costume_photos (user_id, version, mime, data) values (${req.user.id}, ${version}, 'image/jpeg', ${data})
      on conflict (user_id) do update set version = excluded.version, mime = excluded.mime, data = excluded.data, updated_at = now()`;
    await tx`update users set costume_photo_public = false where id = ${req.user.id}`;
  });
  res.json({ success: true, photo: photoUrl(req.user.id, version), isPublic: false, message: 'Photo uploadée ! Clique sur "Ajouter à la galerie" pour la partager.' });
}));

app.delete('/api/costume/delete-photo', requireAuth, wrap(async (req, res) => {
  await sql.begin(async tx => {
    await tx`delete from costume_photos where user_id = ${req.user.id}`;
    await tx`update users set costume_photo_public = false where id = ${req.user.id}`;
  });
  res.json({ success: true, message: 'Photo supprimée' });
}));

app.post('/api/costume/toggle-public', requireAuth, wrap(async (req, res) => {
  if (!costumeAllowed(req.user)) return costumeClosed(res);
  const [r] = await sql`select u.costume_photo_public, p.version from users u left join costume_photos p on p.user_id = u.id where u.id = ${req.user.id}`;
  if (!r?.version) return res.status(400).json({ error: 'Tu dois d\'abord uploader une photo' });
  const isPublic = !r.costume_photo_public;
  await sql`update users set costume_photo_public = ${isPublic} where id = ${req.user.id}`;
  res.json({ success: true, isPublic, message: isPublic ? 'Ta photo est maintenant visible dans la galerie !' : 'Ta photo a été retirée de la galerie' });
}));

// Chaque joueur a COSTUME_VOTES coups de cœur à répartir sur des looks différents (jamais le sien)
const COSTUME_VOTES = 3;
app.get('/api/costume/my-vote', requireAuth, wrap(async (req, res) => {
  const votes = await sql`select cv.voted_for, cv.voted_at, u.pseudo::text as voted_for_pseudo
    from costume_votes cv join users u on cv.voted_for = u.id where cv.voter_id = ${req.user.id} order by cv.voted_at`;
  res.json({ votes, max: COSTUME_VOTES });
}));

app.post('/api/costume/vote', requireAuth, wrap(async (req, res) => {
  if (!costumeAllowed(req.user)) return costumeClosed(res);
  const votedForId = Number(req.body.votedForId);
  if (!Number.isInteger(votedForId)) return res.status(400).json({ error: 'Sélectionne un joueur' });
  if (votedForId === req.user.id) return res.status(400).json({ error: 'Tu ne peux pas voter pour toi-même !' });
  const [target] = await sql`select id, pseudo::text as pseudo, is_admin, community from users where id = ${votedForId}`;
  if (!target) return res.status(404).json({ error: 'Joueur non trouvé' });
  if (!costumeAllowed(target)) return res.status(400).json({ error: "Ce joueur ne participe pas au concours de costume." });

  // Retoucher un look déjà choisi retire le coup de cœur
  const removed = await sql`delete from costume_votes where voter_id = ${req.user.id} and voted_for = ${votedForId} returning voter_id`;
  if (!removed.length) {
    const added = await sql`insert into costume_votes (voter_id, voted_for)
      select ${req.user.id}, ${votedForId} where (select count(*) from costume_votes where voter_id = ${req.user.id}) < ${COSTUME_VOTES}
      on conflict do nothing returning voter_id`;
    if (!added.length) return res.status(400).json({ error: `Tu as déjà donné tes ${COSTUME_VOTES} coups de cœur : retires-en un d'abord.` });
  }
  await recalculateCostumePoints();
  const [{ c }] = await sql`select count(*) as c from costume_votes where voter_id = ${req.user.id}`;
  const left = COSTUME_VOTES - Number(c);
  res.json({ success: true, voted: !removed.length, left,
    message: removed.length ? `Coup de cœur retiré pour ${target.pseudo}.` : `Coup de cœur pour ${target.pseudo} ! ${left ? `Il t'en reste ${left}.` : 'Tu les as tous donnés.'}` });
}));

app.get('/api/costume/results', requireAuth, wrap(async (req, res) => {
  const results = await sql`
    select u.id, u.pseudo::text as pseudo, u.community, count(cv.voter_id) as votes
    from users u left join costume_votes cv on u.id = cv.voted_for
    group by u.id order by votes desc, u.pseudo asc`;
  const [{ c }] = await sql`select count(*) as c from costume_votes`;
  res.json({ results: results.filter(inCostume).map(({ community, ...r }) => r), totalVotes: c });
}));

// ============================================
// BLIND TEST en direct : l'admin ouvre une chanson, les joueurs répondent, l'admin révèle.
// Plusieurs blind tests peuvent être prévus (edition.blindTests) : ils se jouent l'un après l'autre.
// État dans official_results.blind = { test, phase, index, done } ; phases : idle → open ⇄ revealed → theme → done.
// `test` : numéro du blind test en cours ; `done` : numéros de ceux qui sont terminés.
// La bonne réponse et le thème ne sont envoyés aux téléphones qu'une fois révélés.
// ============================================

const BLINDS = (edition.blindTests || (edition.blindTest ? [edition.blindTest] : [])).filter(t => t && t.songs?.length);
const BLIND = BLINDS[0] || null; // sert seulement à savoir s'il existe un blind test
// Salles : en plus de la salle principale (''), une communauté à distance peut jouer les mêmes blind tests de son côté
// (edition.blindRooms = [{ id, name, host }], où id est la clé de la communauté). Son hôte a la télécommande ; réponses,
// chrono, classement et podium sont à part. La salle d'un joueur est sa communauté (users.community) ;
// official_results.blind_rooms garde l'état de chaque salle.
const ROOMS = (edition.blindRooms || []).filter(r => r && r.id);
const ROOM_IDS = ROOMS.length ? ROOMS.map(r => r.id) : ['-'];
const roomById = (id) => ROOMS.find(r => r.id === id) || null;
const userRoom = (user) => (user && !user.is_admin && roomById(user.community) ? user.community : '');
const isRoomHost = (user) => { const r = user && !user.is_admin && roomById(user.community); return Boolean(r && r.host && normalizeText(r.host) === normalizeText(user.pseudo)); };
// L'hôte voit les titres sur sa télécommande : comme l'admin dans la salle principale, il ne marque pas de points
const roomHost = (room) => String(roomById(room)?.host || '').toLowerCase();
const roomInfo = (room) => (room ? { id: room, name: roomById(room).name || room } : null);
const blindState = (official, room = '') => {
  const st = { test: 0, phase: 'idle', index: -1, done: [], ...((room ? official?.blind_rooms?.[room] : official?.blind) || {}) };
  if (!BLINDS[st.test]) st.test = 0;
  if (!Array.isArray(st.done)) st.done = [];
  return st;
};
const blindAnyDone = (official) => ['', ...ROOMS.map(r => r.id)].some(room => blindState(official, room).done.length);
async function saveBlindState(room, next) {
  if (!room) return sql`update official_results set blind = ${sql.json(next)} where id = 1`;
  const official = await getOfficial();
  return sql`update official_results set blind_rooms = ${sql.json({ ...(official.blind_rooms || {}), [room]: next })} where id = 1`;
}
const blindThemeId = (t) => t.themeId || 'theme';
// Bonus « phrase » : pour les chansons qui en ont une (song.phrase), une réponse libre en plus, rangée sous l'identifiant « <chanson>:p »
const blindPhraseId = (song) => `${song.id}:p`;
const blindIds = (t) => [...t.songs.map(x => x.id), ...t.songs.filter(x => x.phrase).map(blindPhraseId), blindThemeId(t)];
// Rapidité : t.fastest = [2, 1] donne des points en plus aux plus rapides à avoir BIEN répondu (1er, 2e…), à la révélation.
// Le chrono part à l'ouverture des réponses par l'admin (st.openedAt, heure de la base) et s'arrête à la DERNIÈRE réponse
// envoyée (blind_answers.created_at) : changer d'avis coûte du temps.
const blindFastRows = (song, room = '') => sql`
  select a.user_id, u.pseudo::text as pseudo, a.created_at from blind_answers a join users u on u.id = a.user_id
  where a.question_id = ${song.id} and a.is_correct and not u.is_admin and (case when u.community in ${sql(ROOM_IDS)} then u.community else '' end) = ${room} and lower(u.pseudo::text) <> ${roomHost(room)} order by a.created_at, a.user_id`;
// Une chanson difficile peut valoir plus (song.points), sinon pointsPerSong
const blindSongBase = (t, song) => song.points || t.pointsPerSong || 1;
async function blindAwardFastest(t, song, room = '') {
  const base = blindSongBase(t, song); const bonus = t.fastest || [];
  const rows = await blindFastRows(song, room);
  await sql`update blind_answers set points = ${base} where question_id = ${song.id} and is_correct
    and user_id in (select u.id from users u where (case when u.community in ${sql(ROOM_IDS)} then u.community else '' end) = ${room})`;
  for (let i = 0; i < Math.min(bonus.length, rows.length); i++) {
    await sql`update blind_answers set points = ${base + bonus[i]} where question_id = ${song.id} and user_id = ${rows[i].user_id}`;
  }
}
// Le thème peut être annoncé d'entrée (theme.announce) : sans theme.question, pas de question finale
const blindAsksTheme = (t) => Boolean(t.theme?.question);
// La phrase est acceptée si elle contient le mot du thème (stems) et assez de mots marquants de la vraie phrase (keys, need)
const blindPhraseOk = (song, text) => {
  const s = normalizeText(text); const p = song.phrase;
  if (!s || !p) return false;
  return (p.stems || ['cheveu', 'poil']).some(k => s.includes(k)) && (p.keys || []).filter(k => s.includes(k)).length >= (p.need || 1);
};
const blindName = (i) => BLINDS[i].name || `Blind test n° ${i + 1}`;
// Réponse libre au thème : soit un mot de chaque groupe de `match`, soit l'un des `keywords`
const blindThemeOk = (t, text) => {
  const s = normalizeText(text);
  if (!s) return false;
  if (t.theme?.match) return t.theme.match.every(group => group.some(k => s.includes(k)));
  return (t.theme?.keywords || []).some(k => s.includes(k));
};

const blindRows = (room = '') => sql`
  select u.id, u.pseudo::text as pseudo, a.question_id, a.points
  from blind_answers a join users u on u.id = a.user_id where not u.is_admin and (case when u.community in ${sql(ROOM_IDS)} then u.community else '' end) = ${room} and lower(u.pseudo::text) <> ${roomHost(room)}`;
// Classement d'un blind test : total des points de chaque joueur sur ses questions
function blindTotals(rows, t) {
  const ids = new Set(blindIds(t)); const by = new Map();
  for (const r of rows) {
    if (!ids.has(r.question_id)) continue;
    const cur = by.get(r.id) || { id: r.id, pseudo: r.pseudo, points: 0 };
    cur.points += r.points; by.set(r.id, cur);
  }
  return [...by.values()].sort((a, b) => b.points - a.points || a.pseudo.localeCompare(b.pseudo));
}
// Points au général d'un blind test terminé : 15 / 10 / 5 aux trois premiers, ex æquo au même rang
function blindAwards(rows, t) {
  const ranked = blindTotals(rows, t).filter(r => r.points > 0);
  const table = t.awards || [15, 10, 5]; const out = new Map(); let rank = 0;
  ranked.forEach((r, k) => { if (k === 0 || r.points !== ranked[k - 1].points) rank = k; if (table[rank]) out.set(r.id, table[rank]); });
  return out;
}
// blind_points = somme des points gagnés à chaque blind test terminé
async function recalculateBlindPoints() {
  const official = await getOfficial();
  const total = new Map();
  // Chaque salle a son propre podium
  for (const room of ['', ...ROOMS.map(r => r.id)]) {
    const st = blindState(official, room);
    if (!st.done.length) continue;
    const rows = await blindRows(room);
    for (const i of st.done) { if (BLINDS[i]) blindAwards(rows, BLINDS[i]).forEach((pts, id) => total.set(id, (total.get(id) || 0) + pts)); }
  }
  await sql.begin(async tx => {
    await tx`update scores set blind_points = 0`;
    for (const [id, pts] of total) await tx`update scores set blind_points = ${pts} where user_id = ${id}`;
    await recomputeTotals(tx);
  });
}

// À la révélation : le temps et le rang de rapidité du joueur, et les plus rapides (avec leur bonus)
async function blindSpeedView(t, song, st, userId, room = '') {
  if (!t.fastest || !st.openedAt) return null;
  const rows = await blindFastRows(song, room);
  const secs = (r) => Math.max(0, Math.round((new Date(r.created_at).getTime() - st.openedAt) / 100) / 10);
  const mine = rows.findIndex(r => r.user_id === userId);
  return {
    count: rows.length,
    me: mine >= 0 ? { rank: mine + 1, time: secs(rows[mine]), bonus: t.fastest[mine] || 0 } : null,
    top: rows.slice(0, Math.max(3, t.fastest.length)).map((r, i) => ({ pseudo: r.pseudo, time: secs(r), bonus: t.fastest[i] || 0, me: r.user_id === userId }))
  };
}

app.get('/api/blind', requireAuth, wrap(async (req, res) => {
  if (!BLIND) return res.json({ enabled: false });
  const room = userRoom(req.user);
  if (!req.user.is_admin && req.user.location === 'away' && !room) return res.json({ enabled: true, away: true, phase: 'idle', index: -1, total: BLIND.songs.length });
  const st = blindState(await getOfficial(), room);
  const T = BLINDS[st.test];
  const ids = new Set(blindIds(T)); const themeId = blindThemeId(T);
  const mine = (await sql`select question_id, answer, is_correct, points from blind_answers where user_id = ${req.user.id}`).filter(m => ids.has(m.question_id));
  const out = {
    enabled: true, phase: st.phase, index: st.index, total: T.songs.length,
    room: roomInfo(room), host: isRoomHost(req.user),
    test: st.test, tests: BLINDS.length, name: blindName(st.test), more: BLINDS.some((_, i) => i !== st.test && !st.done.includes(i)),
    themeBonus: blindAsksTheme(T) ? T.themeBonus : 0, awards: T.awards,
    fastest: T.fastest || null, pointsPerSong: T.pointsPerSong || 1, hardPoints: Math.max(0, ...T.songs.map(x => x.points || 0)),
    announce: T.theme?.announce || null, phraseBonus: T.songs.some(x => x.phrase) ? (T.phraseBonus || 1) : 0, phraseLabel: T.phraseLabel || null
  };
  const song = T.songs[st.index];
  if ((st.phase === 'open' || st.phase === 'revealed') && song) {
    const a = mine.find(m => m.question_id === song.id);
    const p = song.phrase ? mine.find(m => m.question_id === blindPhraseId(song)) : null;
    out.question = { id: song.id, number: st.index + 1, ask: song.ask, options: song.options, points: blindSongBase(T, song), phraseId: song.phrase ? blindPhraseId(song) : null };
    out.myAnswer = a ? Number(a.answer) : null;
    out.myPhrase = p ? p.answer : null;
    if (st.phase === 'revealed') {
      out.reveal = { correct: song.correct, title: song.title, artist: song.artist, isCorrect: Boolean(a?.is_correct), points: a?.points || 0, last: st.index === T.songs.length - 1,
        speed: await blindSpeedView(T, song, st, req.user.id, room),
        final: blindAsksTheme(T), phraseOk: Boolean(p?.is_correct), link: song.phrase ? song.link : null };
    }
  }
  if (st.phase === 'done' && !blindAsksTheme(T)) {
    out.songs = T.songs.map(x => ({ title: x.title, artist: x.artist, link: x.link, ok: Boolean(mine.find(m => m.question_id === x.id)?.is_correct),
      phrase: Boolean(x.phrase), phraseOk: Boolean(x.phrase && mine.find(m => m.question_id === blindPhraseId(x))?.is_correct) }));
  } else if (st.phase === 'theme' || st.phase === 'done') {
    const g = mine.find(m => m.question_id === themeId);
    out.theme = { id: themeId, question: T.theme.question, myGuess: g ? g.answer : null };
    if (st.phase === 'done') {
      out.theme.answer = T.theme.answer;
      out.theme.explanation = T.theme.explanation;
      out.theme.isCorrect = Boolean(g?.is_correct);
      out.songs = T.songs.map(x => ({ title: x.title, artist: x.artist, link: x.link, ok: Boolean(mine.find(m => m.question_id === x.id)?.is_correct) }));
    }
  }
  // Le score ne compte que les chansons déjà révélées (la réponse en cours reste secrète)
  const hidden = st.phase === 'open' && song ? [song.id, blindPhraseId(song)] : st.phase === 'theme' ? [themeId] : [];
  out.myPoints = mine.filter(m => !hidden.includes(m.question_id)).reduce((n, m) => n + m.points, 0);
  if (st.phase === 'revealed' || st.phase === 'done') {
    const rows = await blindRows(room);
    const awards = st.phase === 'done' ? blindAwards(rows, T) : new Map();
    out.ranking = blindTotals(rows, T).map(r => ({ pseudo: r.pseudo, points: r.points, awarded: awards.get(r.id) || 0, me: r.id === req.user.id }));
  }
  res.json(out);
}));

app.post('/api/blind/answer', requireAuth, wrap(async (req, res) => {
  if (!BLIND) return res.status(404).json({ error: 'Pas de blind test' });
  const room = userRoom(req.user);
  if (!req.user.is_admin && req.user.location === 'away' && !room) return res.status(403).json({ error: 'Le blind test se joue sur place.' });
  const st = blindState(await getOfficial(), room);
  const T = BLINDS[st.test];
  const { questionId, answer } = req.body;
  let stored, isCorrect, points;
  if (st.phase === 'open' && T.songs[st.index]?.id === questionId) {
    const song = T.songs[st.index];
    const idx = Number(answer);
    if (!Number.isInteger(idx) || idx < 0 || idx >= song.options.length) return res.status(400).json({ error: 'Réponse invalide' });
    stored = String(idx);
    isCorrect = idx === song.correct;
    points = isCorrect ? blindSongBase(T, song) : 0;
  } else if (st.phase === 'open' && T.songs[st.index]?.phrase && questionId === blindPhraseId(T.songs[st.index])) {
    if (typeof answer !== 'string' || !answer.trim()) return res.status(400).json({ error: 'Écris la phrase' });
    stored = answer.trim().slice(0, 160);
    isCorrect = blindPhraseOk(T.songs[st.index], stored);
    points = isCorrect ? (T.phraseBonus || 1) : 0;
  } else if (st.phase === 'theme' && blindAsksTheme(T) && questionId === blindThemeId(T)) {
    if (typeof answer !== 'string' || !answer.trim()) return res.status(400).json({ error: 'Écris ta réponse' });
    stored = answer.trim().slice(0, 80);
    isCorrect = blindThemeOk(T, stored);
    points = isCorrect ? (T.themeBonus || 0) : 0;
  } else {
    return res.status(409).json({ error: 'Trop tard : les réponses sont fermées.' });
  }
  await sql`insert into blind_answers (user_id, question_id, answer, is_correct, points)
    values (${req.user.id}, ${questionId}, ${stored}, ${isCorrect}, ${points})
    on conflict (user_id, question_id) do update set answer = excluded.answer, is_correct = excluded.is_correct, points = excluded.points, created_at = now()`;
  res.json({ success: true });
}));

// ============================================
// ÉQUIPES : score = moyenne des points individuels des membres (pour ne pas avantager
// l'équipe la plus nombreuse) + points gagnés aux épreuves d'équipe saisies par l'admin.
// ============================================

async function teamStandings() {
  const members = await sql`
    select u.id, u.pseudo::text as pseudo, u.team, s.total_score, s.pronostics_score from users u join scores s on s.user_id = u.id
    where not u.is_admin and u.location = 'home' and u.team is not null order by s.total_score desc, u.pseudo asc`;
  const events = await sql`select id, label, team, points from team_events order by id`;
  const round1 = (n) => Math.round(n * 10) / 10;
  return TEAMS.map(t => {
    const mine = members.filter(m => m.team === t.key);
    const average = mine.length ? mine.reduce((n, m) => n + Number(m.total_score), 0) / mine.length : 0;
    const averagePronos = mine.length ? mine.reduce((n, m) => n + Number(m.pronostics_score), 0) / mine.length : 0;
    const ev = events.filter(e => e.team === t.key);
    const bonus = ev.reduce((n, e) => n + e.points, 0);
    return {
      ...t, size: mine.length, average: round1(average), bonus, total: round1(average + bonus), averagePronos: round1(averagePronos),
      members: mine.map(m => ({ id: m.id, pseudo: m.pseudo, points: Number(m.total_score), pronos: Number(m.pronostics_score) })),
      events: ev.map(e => ({ id: e.id, label: e.label, points: e.points }))
    };
  });
}

app.get('/api/teams', requireAuth, wrap(async (req, res) => {
  res.json({ teams: await teamStandings(), myTeam: req.user.team || null });
}));

// ============================================
// DUELS DE CHANT : l'admin enregistre et analyse les voix sur son téléphone (rien d'audio
// n'arrive ici), puis publie le résultat chiffré pour que tout le monde puisse le consulter.
// Les références (mélodie d'une version a cappella) sont gardées sous forme de courbe de notes.
// ============================================

const num = (v, min, max, fallback = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; };
const round2 = (n) => Math.round(n * 100) / 100;

// Ne garde d'un résultat envoyé par le téléphone que des champs connus, bornés et typés
function cleanDuelResult(body) {
  // Un duel a deux chanteurs, un passage en solo un seul
  const solo = body?.mode === 'solo';
  const singers = Array.isArray(body?.singers) ? body.singers.slice(0, solo ? 1 : 2) : [];
  if (singers.length !== (solo ? 1 : 2)) return null;
  const text = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : null);
  const clean = singers.map(x => ({
    song: text(x?.song),
    ref: text(x?.ref),
    name: String(x?.name ?? '').trim().slice(0, 24) || 'Chanteur',
    team: teamOf(x?.team)?.key || null,
    total: round2(num(x?.total, 0, 100)),
    justesse: round2(num(x?.justesse, 0, 100)),
    stabilite: round2(num(x?.stabilite, 0, 100)),
    fidelite: x?.fidelite === null || x?.fidelite === undefined ? null : round2(num(x.fidelite, 0, 100)),
    n: Math.round(num(x?.n, 0, 5000)),
    voiced: round2(num(x?.voiced, 0, 600)),
    low: x?.n ? round2(num(x?.low, 0, 127)) : null,
    high: x?.n ? round2(num(x?.high, 0, 127)) : null,
    offsetc: round2(num(x?.offsetc, -50, 50)),
    devc: round2(num(x?.devc, 0, 50)),           // mesures brutes, gardées pour recaler le barème
    driftc: round2(num(x?.driftc, 0, 300)),
    fidcost: x?.fidcost === null || x?.fidcost === undefined ? null : round2(num(x.fidcost, 0, 6)), // écart moyen à la référence, en demi-tons
    engine: Math.round(num(x?.engine, 0, 999)),
    dur: round2(num(x?.dur, 0, 600)),
    notes: (Array.isArray(x?.notes) ? x.notes.slice(0, 800) : [])
      .filter(n => Array.isArray(n) && n.length >= 4)
      .map(n => [round2(num(n[0], 0, 600)), round2(num(n[1], 0, 60)), round2(num(n[2], 0, 127)), Math.round(num(n[3], 0, 50))])
  }));
  if (solo) return { mode: 'solo', different: false, ref: clean[0].ref, sim: null, winner: -1, singers: clean };
  const diff = clean[0].total - clean[1].total;
  const nobody = clean[0].n === 0 && clean[1].n === 0;
  const different = body.different === true; // chacun sa chanson : la ressemblance n'a pas de sens
  return {
    mode: 'duel', different,
    ref: text(body.ref),
    sim: different || body.sim === null || body.sim === undefined ? null : round2(num(body.sim, 0, 100)),
    winner: nobody || Math.abs(diff) < 3 ? -1 : diff > 0 ? 0 : 1,
    singers: clean
  };
}

app.get('/api/duels', requireAuth, wrap(async (req, res) => {
  const rows = await sql`
    select d.id, d.song, d.result, d.created_at, e.points as awarded
    from duels d left join team_events e on e.id = d.team_event_id order by d.id desc limit 30`;
  res.json(rows.map(r => ({ id: r.id, song: r.song, at: r.created_at, awarded: r.awarded ?? 0, ...r.result })));
}));

// ============================================
// MISS KARAOKÉ : le public note. L'admin ouvre un passage (un chanteur en solo, deux en duel),
// chaque personne présente vote sur son téléphone (une note de 1 à 10 en solo, son préféré en duel),
// puis l'admin clôture et le résultat s'affiche partout.
// Chaque passage donne une note sur 10 à chaque chanteur : la moyenne des votes en solo,
// 10 × sa part des voix en duel. La meilleure note de chacun fait le classement du karaoké,
// dont les trois premiers gagnent des points au classement général.
// ============================================

const KARAOKE_AWARDS = [15, 10, 5];
const round1 = (n) => Math.round(n * 10) / 10;
const karaokeOpenRound = async () => (await sql`select * from karaoke_rounds where status = 'open' order by id desc limit 1`)[0] || null;
const karaokeEligible = (user) => user.is_admin || user.location !== 'away';
const karaokeCanVote = (user, round) => karaokeEligible(user) && !round.singers.some(x => x.id === user.id);

function karaokeResult(round, values) {
  const n = values.length;
  if (round.mode === 'solo') {
    const avg = n ? round1(values.reduce((a, b) => a + b, 0) / n) : null;
    return { n, marks: [avg], counts: null, winner: -1 };
  }
  const c1 = values.filter(v => v === 1).length, c0 = n - c1;
  return { n, marks: n ? [round1(10 * c0 / n), round1(10 * c1 / n)] : [null, null], counts: [c0, c1], winner: n === 0 || c0 === c1 ? -1 : c0 > c1 ? 0 : 1 };
}

// Classement : la meilleure note de chaque chanteur, tous passages clôturés confondus
function karaokeRanking(rounds) {
  const best = new Map();
  for (const r of rounds) {
    (r.singers || []).forEach((x, i) => {
      const mark = r.result?.marks?.[i];
      if (mark === null || mark === undefined) return;
      const key = x.id ? `u${x.id}` : `n${normalizeText(x.name)}`;
      const cur = best.get(key) || { id: x.id || null, name: x.name, best: -1, passes: 0 };
      cur.passes++; if (mark > cur.best) cur.best = mark;
      best.set(key, cur);
    });
  }
  return [...best.values()].sort((a, b) => b.best - a.best || a.name.localeCompare(b.name));
}

async function recalculateKaraokePoints() {
  const rounds = await sql`select singers, result from karaoke_rounds where status = 'closed'`;
  const ranked = karaokeRanking(rounds).filter(x => x.id);
  const players = ranked.length ? await sql`select id, pseudo::text as pseudo from users` : [];
  const rows = ranked.map(x => ({ id: x.id, pseudo: players.find(p => p.id === x.id)?.pseudo, v: x.best })).filter(x => x.pseudo);
  return sql.begin(tx => awardByRank(tx, rows, 'karaoke_points', KARAOKE_AWARDS));
}

app.get('/api/karaoke', requireAuth, wrap(async (req, res) => {
  // Jeu de salon : réservé aux personnes sur place (comme le blind test)
  if (!karaokeEligible(req.user)) return res.json({ away: true, eligible: false, round: null, history: [], ranking: [], awards: KARAOKE_AWARDS });
  const open = await karaokeOpenRound();
  const closed = await sql`select id, mode, song, singers, result, closed_at from karaoke_rounds where status = 'closed' order by id desc limit 60`;
  const awards = await sql`select user_id, karaoke_points from scores where karaoke_points > 0`;
  let round = null;
  if (open) {
    const [mine] = await sql`select value from karaoke_votes where round_id = ${open.id} and voter_id = ${req.user.id}`;
    round = {
      id: open.id, mode: open.mode, song: open.song, singers: open.singers.map(x => ({ name: x.name })),
      isSinger: open.singers.some(x => x.id === req.user.id), canVote: karaokeCanVote(req.user, open), myVote: mine ? mine.value : null
    };
  }
  res.json({
    eligible: karaokeEligible(req.user),
    round,
    history: closed.map(r => ({ id: r.id, mode: r.mode, song: r.song, singers: r.singers.map(x => ({ name: x.name, me: x.id === req.user.id })), result: r.result, at: r.closed_at })),
    ranking: karaokeRanking(closed).map(x => ({ name: x.name, best: x.best, passes: x.passes, me: x.id === req.user.id, awarded: x.id ? (awards.find(a => a.user_id === x.id)?.karaoke_points || 0) : 0 })),
    awards: KARAOKE_AWARDS
  });
}));

app.post('/api/karaoke/vote', requireAuth, wrap(async (req, res) => {
  const open = await karaokeOpenRound();
  if (!open || open.id !== Number(req.body.roundId)) return res.status(409).json({ error: 'Trop tard : les votes sont clos.' });
  if (!karaokeEligible(req.user)) return res.status(403).json({ error: 'Le vote est réservé aux personnes présentes.' });
  if (!karaokeCanVote(req.user, open)) return res.status(403).json({ error: 'On ne vote pas pour soi-même.' });
  const value = Number(req.body.value);
  const valid = Number.isInteger(value) && (open.mode === 'solo' ? value >= 1 && value <= 10 : value === 0 || value === 1);
  if (!valid) return res.status(400).json({ error: 'Vote invalide' });
  await sql`insert into karaoke_votes (round_id, voter_id, value) values (${open.id}, ${req.user.id}, ${value})
    on conflict (round_id, voter_id) do update set value = excluded.value, created_at = now()`;
  res.json({ success: true });
}));

// ============================================
// NOTIFICATIONS PUSH (Web Push, clés VAPID dans VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).
// Sans ces clés, rien n'est envoyé : l'annonce s'affiche seulement dans l'appli ouverte.
// Chaque téléphone qui accepte les notifications enregistre son abonnement dans push_subs.
// ============================================

const VAPID = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
  ? { publicKey: process.env.VAPID_PUBLIC_KEY.trim(), privateKey: process.env.VAPID_PRIVATE_KEY.trim() } : null;
if (VAPID) {
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://miss-france.example';
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || site, VAPID.publicKey, VAPID.privateKey);
} else {
  console.warn('⚠️  VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY non définis : pas de notifications push.');
}

// On n'envoie qu'aux services de notification des navigateurs (pas à une adresse quelconque)
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
function cleanSubscription(body) {
  const sub = body?.subscription || body;
  const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : '';
  const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh : '';
  const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth : '';
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname) || endpoint.length > 1000) return null;
  if (!/^[\w\-+/=]{20,200}$/.test(p256dh) || !/^[\w\-+/=]{8,100}$/.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

// Envoie une notification à une liste d'abonnements ; ne lève jamais d'erreur.
// Renvoie le nombre d'envois acceptés. Les abonnements périmés (404 / 410) sont supprimés.
async function pushSend(subs, payload) {
  if (!VAPID || !subs.length) return 0;
  const body = JSON.stringify(payload);
  const results = await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 900, urgency: 'high', timeout: 5000 });
      return 1;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await sql`delete from push_subs where endpoint = ${s.endpoint}`.catch(() => {});
      else console.warn('Notification non envoyée :', e.statusCode || e.message);
      return 0;
    }
  }));
  return results.reduce((a, b) => a + b, 0);
}

app.post('/api/push/subscribe', requireAuth, wrap(async (req, res) => {
  if (!VAPID) return res.status(503).json({ error: 'Les notifications ne sont pas configurées.' });
  const sub = cleanSubscription(req.body);
  if (!sub) return res.status(400).json({ error: 'Abonnement invalide' });
  await sql`insert into push_subs (endpoint, user_id, p256dh, auth) values (${sub.endpoint}, ${req.user.id}, ${sub.p256dh}, ${sub.auth})
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now()`;
  // Au plus 5 appareils par personne : on oublie les plus anciens
  await sql`delete from push_subs where user_id = ${req.user.id} and endpoint not in
    (select endpoint from push_subs where user_id = ${req.user.id} order by created_at desc limit 5)`;
  res.json({ success: true });
}));

app.post('/api/push/unsubscribe', requireAuth, wrap(async (req, res) => {
  const endpoint = typeof req.body.endpoint === 'string' ? req.body.endpoint : '';
  await sql`delete from push_subs where endpoint = ${endpoint} and user_id = ${req.user.id}`;
  res.json({ success: true });
}));

// Compte à rebours du matin : un cron (Supabase pg_cron, 8 h UTC = 9 h à Paris en hiver) appelle cette
// adresse une fois par jour. Elle n'envoie qu'entre 9 h et 10 h, heure de Paris, et une seule fois par jour
// (la « réservation » du jour est une ligne de rate_limits, nettoyée ensuite comme les autres) :
// l'appeler à la main ne peut donc ni avancer ni doubler l'envoi.
const parisNow = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(p => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
};
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

function dailyMessage(days, open) {
  const title = days === 0 ? `C'est ce soir : Miss France ${YEAR}` : days === 1 ? `Demain, c'est Miss France ${YEAR}` : `J-${days} avant Miss France ${YEAR}`;
  const theme = edition.theme?.name;
  const closed = [
    `${candidates.length} candidates à découvrir dans l'appli : laquelle a ta préférence ?`,
    theme ? `Le thème de la soirée : ${theme}. Ta tenue est prête ?` : 'Ta tenue de soirée est prête ?',
    'Photos, biographies : révise tes candidates avant le grand soir.',
    'Le comité se prépare. Les jeux ouvrent bientôt !'
  ];
  const opened = [
    `Tes pronostics sont faits ? Le Top ${SEMI} et le prono d'or t'attendent.`,
    'Le vrai test de culture générale des candidates : oseras-tu ?',
    theme ? `Thème de la soirée : ${theme}. Pense à poster ton look.` : 'Pense à poster ton look pour le concours.'
  ];
  let body;
  if (days === 0) body = open ? 'Rendez-vous ce soir. Dernière ligne droite pour les pronostics !' : 'Rendez-vous ce soir : les jeux ouvrent très bientôt.';
  else { const lines = open ? opened : closed; body = lines[days % lines.length]; }
  return { title, body, tag: 'mf-daily', url: '/app.html' };
}

app.get('/api/push/daily', wrap(async (req, res) => {
  const now = parisNow();
  const days = daysBetween(now.day, edition.electionDate);
  if (!VAPID || now.hour !== 9 || !(days >= 0 && days <= 30)) return res.json({ ok: true, sent: false });
  const claimed = await sql`insert into rate_limits (key, count, reset_at) values (${`daily-push:${now.day}`}, 1, now() + interval '2 days')
    on conflict (key) do nothing returning key`;
  if (!claimed.length) return res.json({ ok: true, sent: false });
  const subs = await sql`select endpoint, p256dh, auth, user_id from push_subs`;
  const sent = await pushSend(subs, dailyMessage(days, await isAppOpen()));
  res.json({ ok: true, sent: true, devices: sent });
}));

// ============================================
// ÇA PIQUE : des piments de plus en plus forts (edition.pique.peppers), réservé aux personnes sur place.
// L'admin « démarre la soirée » ; à partir de là l'appli lance une alerte toute seule, à intervalles
// irréguliers (entre `min` et `max` minutes après la manche précédente). Pas de tirage au sort : chaque
// alerte ouvre une MANCHE de `window` minutes pendant laquelle tout le monde peut jouer. Chacun tente SON
// piment suivant (chacun grimpe sa propre échelle) et déclare lui-même « tenu » ou « calé » ; l'admin peut
// corriger depuis la télécommande. Chaque piment réussi rapporte ses points au classement général.
// État : official_results.pique = { status: idle|running|paused, startedAt, nextAt, min, max, window,
// round: { n, openedAt, closesAt } | null, rounds } ; résultats : table pique_draws, une ligne par joueur
// et par manche (index unique sur round_id + user_id).
// Il n'y a pas de minuteur sur Vercel : l'alerte est déclenchée par la première requête qui arrive après
// l'échéance (les téléphones ouverts interrogent /api/pique, et un cron Supabase appelle /api/pique/tick
// chaque minute pour que ça marche aussi quand tous les téléphones sont verrouillés).
// ============================================

const PIQUE = edition.pique?.peppers?.length ? edition.pique : null;
const PEPPERS = PIQUE ? PIQUE.peppers : [];
const PIQUE_MAX = PEPPERS.reduce((n, p) => n + p.points, 0);
const pepperOf = (level) => {
  const p = PEPPERS[level - 1];
  return p ? { level, name: p.name, heat: p.heat || null, points: p.points } : null;
};
const piqueMinutes = (v, fallback) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 && n <= 180 ? n : fallback; };
function piqueState(official) {
  const raw = official?.pique || {};
  const min = piqueMinutes(raw.min, PIQUE?.interval?.min || 10);
  const max = Math.max(min, piqueMinutes(raw.max, PIQUE?.interval?.max || 20));
  const r = raw.round;
  const round = r && Number(r.n) > 0 && Number(r.closesAt) > 0 ? { n: Number(r.n), openedAt: Number(r.openedAt) || 0, closesAt: Number(r.closesAt) } : null;
  return {
    status: raw.status === 'running' || raw.status === 'paused' ? raw.status : 'idle', startedAt: raw.startedAt || null, nextAt: Number(raw.nextAt) || null,
    min, max, window: piqueMinutes(raw.window, PIQUE?.window || 10), round, rounds: Math.max(Number(raw.rounds) || 0, round ? round.n : 0)
  };
}
const piqueDelay = (st) => Date.now() + crypto.randomInt(st.min * 60, st.max * 60 + 1) * 1000;
const savePique = (st) => sql`update official_results set pique = ${sql.json(st)} where id = 1`;
const piqueIdle = (st) => ({ status: 'idle', startedAt: null, nextAt: null, min: st.min, max: st.max, window: st.window, round: null, rounds: 0 });

// Les résultats d'une manche, dans l'ordre où ils ont été déclarés
const piqueRoundRows = (n) => sql`
  select d.id, d.user_id, d.level, d.status, d.points, u.pseudo::text as pseudo
  from pique_draws d join users u on u.id = d.user_id
  where d.round_id = ${n} and d.status <> 'pending' order by d.resolved_at asc, d.id asc`;

// Les joueurs sur place, avec leur niveau (nombre de piments réussis), leurs points et leur nombre de tentatives
const piquePlayers = async () => (await sql`
  select u.id, u.pseudo::text as pseudo, u.pique_out as out,
         count(d.id) filter (where d.status = 'success') as level,
         count(d.id) as draws,
         coalesce(sum(d.points) filter (where d.status = 'success'), 0) as points
  from users u left join pique_draws d on d.user_id = u.id
  where u.location is distinct from 'away'
  group by u.id order by points desc, u.pseudo asc`)
  .map(p => ({ id: p.id, pseudo: p.pseudo, out: Boolean(p.out), level: Number(p.level), draws: Number(p.draws), points: Number(p.points) }));

async function recalculatePiquePoints() {
  await sql.begin(async tx => {
    await tx`update scores set pique_points = coalesce((select sum(d.points) from pique_draws d where d.user_id = scores.user_id and d.status = 'success'), 0)`;
    await recomputeTotals(tx);
  });
}
const piqueAfterChange = recalculatePiquePoints;

// Qui prévenir : tous les présents (chacun avec son piment du moment) et l'organisateur
async function piqueNotify(round, players, st) {
  const subs = await sql`
    select s.endpoint, s.p256dh, s.auth, s.user_id from push_subs s join users u on u.id = s.user_id
    where u.is_admin or u.location is distinct from 'away'`;
  const levels = new Map(players.map(p => [p.id, p.level + 1]));
  const groups = new Map();
  for (const s of subs) {
    const level = levels.get(s.user_id) || 0;
    if (!groups.has(level)) groups.set(level, []);
    groups.get(level).push(s);
  }
  const minutes = `${st.window} minute${st.window > 1 ? 's' : ''}`;
  await Promise.all([...groups].map(([level, list]) => {
    const p = pepperOf(level);
    return pushSend(list, {
      tag: 'pique', url: '/app.html#pique', title: `🌶️ Ça pique ! Manche n° ${round.n}`,
      body: p ? `Tout le monde peut jouer pendant ${minutes}. Ta sauce : la n° ${level} (${p.name}), +${p.points} pts si tu tiens !`
        : `Tout le monde peut jouer pendant ${minutes} : chacun goûte sa sauce suivante.`
    });
  }));
}

// Ouvre une manche : tout le monde peut jouer jusqu'à `closesAt`. Rien ne s'ouvre si plus personne n'a de piment à goûter.
async function piqueOpen(st) {
  const players = (await piquePlayers()).filter(p => !p.out && p.level < PEPPERS.length);
  if (!players.length) return null;
  const [{ last }] = await sql`select coalesce(max(round_id), 0) as last from pique_draws`;
  const n = Math.max(st.rounds, Number(last)) + 1;
  const now = Date.now();
  const round = { n, openedAt: now, closesAt: now + st.window * 60000 };
  await savePique({ ...st, nextAt: null, round, rounds: n });
  await piqueNotify(round, players, st);
  return round;
}

// La manche se termine : le compte à rebours de l'alerte suivante repart (si la soirée n'est pas en pause)
const piqueClosed = (st) => ({ ...st, round: null, nextAt: st.status === 'running' ? piqueDelay(st) : null });

// Fin de manche et alerte automatique, quand leur échéance est passée. Plusieurs requêtes peuvent arriver
// en même temps : seule celle qui réussit à modifier l'état fait l'action.
async function piqueTick() {
  if (!PIQUE) return;
  const st = piqueState(await getOfficial());
  if (st.round) {
    if (Date.now() < st.round.closesAt) return;
    await sql`update official_results set pique = ${sql.json(piqueClosed(st))}
      where id = 1 and pique->'round'->>'closesAt' = ${String(st.round.closesAt)}`;
    return;
  }
  if (st.status !== 'running' || !st.nextAt || Date.now() < st.nextAt) return;
  // Échéance repoussée de 2 minutes : si personne ne peut jouer pour l'instant, on réessaiera alors
  const claimed = await sql`update official_results set pique = ${sql.json({ ...st, nextAt: Date.now() + 120000 })}
    where id = 1 and pique->>'nextAt' = ${String(st.nextAt)} returning id`;
  if (!claimed.length) return;
  if (TORTILLA && await tortillaPending()) return; // un duel de tortilla est en cours : on réessaie dans 2 minutes
  await piqueOpen(st);
}

// Appelé chaque minute par un cron (Supabase pg_cron) : sans effet tant que rien n'est dû
app.get('/api/pique/tick', wrap(async (req, res) => {
  await piqueTick();
  await tortillaTick();
  res.json({ ok: true });
}));

const piqueDrawView = (d, meId) => ({ id: d.id, pseudo: d.pseudo, me: d.user_id === meId, pepper: pepperOf(d.level), status: d.status, points: d.points || 0 });

// Enregistre, corrige ou efface (`none`) le résultat d'un joueur pour une manche. Renvoie un message d'erreur, ou null.
async function piqueSetResult(n, userId, result) {
  const [row] = await sql`select id, level from pique_draws where round_id = ${n} and user_id = ${userId}`;
  if (result === 'none') {
    if (row) await sql`delete from pique_draws where id = ${row.id}`;
  } else if (row) {
    await sql`update pique_draws set status = ${result}, points = ${result === 'success' ? pepperOf(row.level).points : 0}, resolved_at = now() where id = ${row.id}`;
  } else {
    const player = (await piquePlayers()).find(p => p.id === userId);
    if (!player) return 'Ça pique se joue sur place.';
    const pepper = pepperOf(player.level + 1);
    if (!pepper) return 'Toutes les sauces sont déjà réussies.';
    await sql`insert into pique_draws (user_id, level, status, points, round_id, resolved_at)
      values (${userId}, ${pepper.level}, ${result}, ${result === 'success' ? pepper.points : 0}, ${n}, now())
      on conflict (round_id, user_id) do nothing`;
  }
  await recalculatePiquePoints();
  return null;
}

app.get('/api/pique', requireAuth, wrap(async (req, res) => {
  if (!PIQUE) return res.json({ enabled: false });
  const base = { enabled: true, peppers: PEPPERS.map((p, i) => pepperOf(i + 1)), maxPoints: PIQUE_MAX, push: Boolean(VAPID) };
  if (!req.user.is_admin && req.user.location === 'away') return res.json({ ...base, away: true, status: 'idle', round: null, previous: null, ranking: [], history: [], me: null });
  await piqueTick().catch(e => console.error('Ça pique, alerte automatique :', e));
  const st = piqueState(await getOfficial());
  const players = await piquePlayers();
  const shown = st.round ? st.round.n : st.rounds;
  const results = shown ? (await piqueRoundRows(shown)).map(d => piqueDrawView(d, req.user.id)) : [];
  const recent = await sql`
    select d.id, d.user_id, d.level, d.status, d.points, u.pseudo::text as pseudo
    from pique_draws d join users u on u.id = d.user_id where d.status <> 'pending'
    order by d.resolved_at desc, d.id desc limit 40`;
  const mine = players.find(p => p.id === req.user.id);
  const played = results.find(r => r.me) || null;
  res.json({
    ...base,
    status: st.status, window: st.window,
    me: mine ? { level: mine.level, points: mine.points, out: mine.out, next: mine.out ? null : pepperOf(mine.level + 1) } : null,
    // Manche ouverte : `mine` est ma réponse (success, fail) ou null tant que je n'ai rien déclaré
    round: st.round ? { n: st.round.n, openedAt: st.round.openedAt, closesAt: st.round.closesAt, now: Date.now(), results, mine: played ? played.status : null, pepper: played ? played.pepper : null } : null,
    previous: !st.round && shown ? { n: shown, results } : null,
    ranking: players.filter(p => p.draws > 0 || p.points > 0).map(p => ({ pseudo: p.pseudo, level: p.level, points: p.points, out: p.out, me: p.id === req.user.id })),
    players: players.filter(p => !p.out).length,
    history: recent.map(d => piqueDrawView(d, req.user.id))
  });
}));

// Pendant une manche, chacun déclare son résultat : « tenu » (success), « calé » (fail), ou l'efface (none)
app.post('/api/pique/play', requireAuth, wrap(async (req, res) => {
  if (!PIQUE) return res.status(404).json({ error: 'Pas de jeu de piments' });
  const result = req.body.result;
  if (!['success', 'fail', 'none'].includes(result)) return res.status(400).json({ error: 'Réponse invalide' });
  if (req.user.location === 'away') return res.status(403).json({ error: 'Ça pique se joue sur place.' });
  const st = piqueState(await getOfficial());
  if (!st.round || Date.now() >= st.round.closesAt) return res.status(409).json({ error: 'La manche est terminée : attends la prochaine alerte.' });
  const [me] = await sql`select pique_out from users where id = ${req.user.id}`;
  if (me?.pique_out && result !== 'none') return res.status(409).json({ error: 'Tu t\'es retiré(e) du jeu : reviens d\'abord dans la partie.' });
  const error = await piqueSetResult(st.round.n, req.user.id, result);
  if (error) return res.status(409).json({ error });
  res.json({ success: true });
}));

// « Je ne mange pas de piment » : le joueur se retire du jeu (ou y revient)
app.post('/api/pique/out', requireAuth, wrap(async (req, res) => {
  if (!PIQUE) return res.status(404).json({ error: 'Pas de jeu de piments' });
  const out = req.body.out === true;
  await sql`update users set pique_out = ${out} where id = ${req.user.id}`;
  res.json({ success: true, out });
}));

// ============================================
// TORTILLA CHALLENGE : un duel entre deux personnes sur place, tirées au sort (même mécanique que Ça pique).
// De l'eau plein la bouche, un chifoumi : le gagnant met une claque de tortilla à l'autre, qui ne doit pas rire.
// Celui qui rit (et recrache son eau) a perdu ; le vainqueur du duel gagne edition.tortilla.points (7).
// État : official_results.tortilla = { status, startedAt, nextAt, min, max } ; duels : table tortilla_duels
// (un seul « pending » à la fois). Le cron de Ça pique (/api/pique/tick) déclenche aussi ces tirages.
// ============================================

const TORTILLA = edition.tortilla ? { name: 'Tortilla challenge', ...edition.tortilla } : null;
const TORTILLA_POINTS = TORTILLA ? Number(TORTILLA.points) || 7 : 0;
function tortillaState(official) {
  const raw = official?.tortilla || {};
  const min = piqueMinutes(raw.min, TORTILLA?.interval?.min || 15);
  const max = Math.max(min, piqueMinutes(raw.max, TORTILLA?.interval?.max || 30));
  return { status: raw.status === 'running' || raw.status === 'paused' ? raw.status : 'idle', startedAt: raw.startedAt || null, nextAt: Number(raw.nextAt) || null, min, max };
}
const saveTortilla = (st) => sql`update official_results set tortilla = ${sql.json(st)} where id = 1`;

const tortillaPending = async () => (await sql`
  select d.id, d.a_id, d.b_id, d.winner_id, d.status, d.points, ua.pseudo::text as a_pseudo, ub.pseudo::text as b_pseudo
  from tortilla_duels d join users ua on ua.id = d.a_id join users ub on ub.id = d.b_id
  where d.status = 'pending' order by d.id desc limit 1`)[0] || null;
const tortillaRecent = (limit) => sql`
  select d.id, d.a_id, d.b_id, d.winner_id, d.status, d.points, ua.pseudo::text as a_pseudo, ub.pseudo::text as b_pseudo
  from tortilla_duels d join users ua on ua.id = d.a_id join users ub on ub.id = d.b_id
  where d.status <> 'pending' order by d.resolved_at desc, d.id desc limit ${limit}`;

// Les joueurs sur place : nombre de duels joués, de victoires, et points
const tortillaPlayers = async () => (await sql`
  select u.id, u.pseudo::text as pseudo, u.tortilla_out as out,
         (select count(*) from tortilla_duels d where d.a_id = u.id or d.b_id = u.id) as duels,
         (select count(*) from tortilla_duels d where d.winner_id = u.id and d.status = 'won') as wins,
         (select coalesce(sum(d.points), 0) from tortilla_duels d where d.winner_id = u.id and d.status = 'won') as points
  from users u where u.location is distinct from 'away'
  order by 6 desc, 5 desc, u.pseudo asc`)
  .map(p => ({ id: p.id, pseudo: p.pseudo, out: Boolean(p.out), duels: Number(p.duels), wins: Number(p.wins), points: Number(p.points) }));

async function recalculateTortillaPoints() {
  await sql.begin(async tx => {
    await tx`update scores set tortilla_points = coalesce((select sum(d.points) from tortilla_duels d where d.winner_id = scores.user_id and d.status = 'won'), 0)`;
    await recomputeTotals(tx);
  });
}

async function tortillaNotify(a, b) {
  const subs = await sql`
    select s.endpoint, s.p256dh, s.auth, s.user_id from push_subs s join users u on u.id = s.user_id
    where u.is_admin or u.location is distinct from 'away'`;
  const common = { tag: 'tortilla', url: '/app.html#tortilla' };
  const mine = (me, other) => pushSend(subs.filter(s => s.user_id === me.id), { ...common, title: '🫓 Tortilla challenge : c\'est ton tour !', body: `Duel contre ${other.pseudo}. De l'eau plein la bouche, et surtout ne ris pas : ${TORTILLA_POINTS} pts pour le vainqueur.` });
  await Promise.all([
    mine(a, b), mine(b, a),
    pushSend(subs.filter(s => s.user_id !== a.id && s.user_id !== b.id), { ...common, title: '🫓 Tortilla challenge : duel !', body: `${a.pseudo} contre ${b.pseudo}. Tous au salon.` })
  ]);
}

// Tirage pondéré : ceux qui ont le moins joué ont plus de chances
function tortillaPick(pool) {
  const most = Math.max(...pool.map(p => p.duels));
  const weights = pool.map(p => most - p.duels + 1);
  let roll = crypto.randomInt(weights.reduce((x, y) => x + y, 0));
  for (let i = 0; i < pool.length; i++) { if (roll < weights[i]) return pool[i]; roll -= weights[i]; }
  return pool[0];
}

// Tire deux personnes au sort. On évite de rejouer tout de suite la même affiche (`avoid`, sinon le dernier duel).
async function tortillaDraw(st, { avoid = null } = {}) {
  const players = (await tortillaPlayers()).filter(p => !p.out);
  if (players.length < 2) return null;
  if (!avoid) {
    const [last] = await sql`select a_id, b_id from tortilla_duels order by id desc limit 1`;
    if (last) avoid = [last.a_id, last.b_id];
  }
  const first = tortillaPick(players);
  let others = players.filter(p => p.id !== first.id);
  if (avoid && avoid.includes(first.id)) {
    const fresh = others.filter(p => !avoid.includes(p.id));
    if (fresh.length) others = fresh;
  }
  const second = tortillaPick(others);
  const [a, b] = crypto.randomInt(2) ? [first, second] : [second, first];
  let duel;
  try {
    [duel] = await sql`insert into tortilla_duels (a_id, b_id) values (${a.id}, ${b.id}) returning id`;
  } catch (e) {
    if (e.code === '23505') return null; // un duel est déjà en attente
    throw e;
  }
  await saveTortilla({ ...st, nextAt: null });
  await tortillaNotify(a, b);
  return { id: duel.id, a: a.pseudo, b: b.pseudo };
}

async function tortillaTick() {
  if (!TORTILLA) return;
  const official = await getOfficial();
  const st = tortillaState(official);
  if (st.status !== 'running' || !st.nextAt || Date.now() < st.nextAt) return;
  const claimed = await sql`update official_results set tortilla = ${sql.json({ ...st, nextAt: Date.now() + 120000 })}
    where id = 1 and tortilla->>'nextAt' = ${String(st.nextAt)} returning id`;
  if (!claimed.length) return;
  if (await tortillaPending()) { await saveTortilla({ ...st, nextAt: null }); return; }
  if (PIQUE && piqueState(official).round) return; // une manche de piments est en cours : on réessaie dans 2 minutes
  await tortillaDraw(st);
}

// Après une suppression (joueur, remise à zéro d'un joueur) : si le tirage en attente a disparu, on relance le minuteur
async function rearmDraws() {
  const official = await getOfficial();
  if (PIQUE) { const st = piqueState(official); if (st.status === 'running' && !st.nextAt && !st.round) await savePique({ ...st, nextAt: piqueDelay(st) }); }
  if (TORTILLA) { const st = tortillaState(official); if (st.status === 'running' && !st.nextAt && !await tortillaPending()) await saveTortilla({ ...st, nextAt: piqueDelay(st) }); }
}

const tortillaDuelView = (d, meId) => ({
  id: d.id, status: d.status, points: d.points || 0,
  a: { pseudo: d.a_pseudo, me: d.a_id === meId }, b: { pseudo: d.b_pseudo, me: d.b_id === meId },
  me: d.a_id === meId || d.b_id === meId,
  winner: d.status !== 'won' ? null : d.winner_id === d.a_id ? 'a' : 'b'
});

app.get('/api/tortilla', requireAuth, wrap(async (req, res) => {
  if (!TORTILLA) return res.json({ enabled: false });
  const base = { enabled: true, name: TORTILLA.name, points: TORTILLA_POINTS };
  if (!req.user.is_admin && req.user.location === 'away') return res.json({ ...base, away: true, status: 'idle', current: null, last: null, ranking: [], history: [], me: null });
  await tortillaTick().catch(e => console.error('Tortilla, tirage automatique :', e));
  const st = tortillaState(await getOfficial());
  const players = await tortillaPlayers();
  const pending = await tortillaPending();
  const recent = await tortillaRecent(40);
  const mine = players.find(p => p.id === req.user.id);
  res.json({
    ...base,
    status: st.status,
    me: mine ? { duels: mine.duels, wins: mine.wins, points: mine.points, out: mine.out } : null,
    current: pending ? tortillaDuelView(pending, req.user.id) : null,
    last: recent[0] ? tortillaDuelView(recent[0], req.user.id) : null,
    ranking: players.filter(p => p.duels > 0).map(p => ({ pseudo: p.pseudo, duels: p.duels, wins: p.wins, points: p.points, me: p.id === req.user.id })),
    players: players.filter(p => !p.out).length,
    history: recent.map(d => tortillaDuelView(d, req.user.id))
  });
}));

app.post('/api/tortilla/out', requireAuth, wrap(async (req, res) => {
  if (!TORTILLA) return res.status(404).json({ error: 'Pas de Tortilla challenge' });
  const out = req.body.out === true;
  await sql`update users set tortilla_out = ${out} where id = ${req.user.id}`;
  res.json({ success: true, out });
}));

// ============================================
// MINI-JEUX EN DUEL : Puissance 4 et Géo express. Chacun peut défier n'importe quel autre joueur,
// sur place ou à distance. Pas de connexion instantanée : les téléphones interrogent /api/mini.
// Table mini_games : status invited → playing → done. Une victoire rapporte edition.mini.points,
// plafonné à edition.mini.cap par jeu (scores.mini_points).
// Géo express se joue aussi en solo, pour l'entraînement (table geo_runs, meilleurs scores, sans points).
// ============================================

const GEO = require('./geo-data');
const MINI = edition.mini === false ? null : { points: 2, cap: 10, ...(edition.mini || {}) };
const MINI_KINDS = { p4: 'Puissance 4', geo: 'Géo express' };
const GEO_TOTAL = 10;
const GEO_LIMIT_MS = 10000;  // temps pour répondre à une ville
const GEO_PAUSE_MS = 1300;   // pause entre deux villes (la bonne réponse reste affichée)
const GEO_MAP_LIMIT_MS = 15000;  // sur la carte, on a un peu plus de temps
const GEO_MAP_FULL_KM = 15;      // à moins de 15 km : le maximum
const GEO_MAP_ZERO_KM = 400;     // au-delà de 400 km : rien
const GEO_MODES = [
  { key: 'dept', label: 'Départements', hint: 'Une ville, quatre départements : trouve le bon, vite.' },
  { key: 'carte', label: 'Sur la carte', hint: 'Une ville à placer sur la carte : plus tu es près, plus ça rapporte.' }
];
const geoLevel = (v) => (GEO.levels.some(l => l.key === v) ? v : null);
const geoMode = (v) => (v === 'carte' ? 'carte' : 'dept');
function geoKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const h = Math.sin((lat2 - lat1) * rad / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Dix villes du niveau. Les mauvaises réponses viennent de partout (facile), à moitié de la même région
// (moyen), ou toutes de la même région (difficile).
function geoBuild(level, mode) {
  if (mode === 'carte') {
    return shuffle(GEO.cities[level].filter(c => c.lat !== undefined)).slice(0, GEO_TOTAL)
      .map(c => ({ city: c.city, code: c.code, lat: c.lat, lon: c.lon }));
  }
  const near = { facile: 0, moyen: 2, difficile: 3 }[level];
  const all = [...GEO.departments.values()];
  return shuffle(GEO.cities[level]).slice(0, GEO_TOTAL).map(c => {
    const d = GEO.departments.get(c.code);
    const same = shuffle(all.filter(x => x.code !== c.code && x.region === d.region)).slice(0, near);
    const other = shuffle(all.filter(x => x.region !== d.region));
    const wrong = [...same, ...other].slice(0, 3);
    return { city: c.city, answer: c.code, choices: shuffle([c.code, ...wrong.map(x => x.code)]) };
  });
}
const geoQuestion = (questions, n) => {
  const q = questions[n];
  if (!q) return null;
  if (!q.choices) return { n, total: questions.length, city: q.city, limitMs: GEO_MAP_LIMIT_MS };
  return { n, total: questions.length, city: q.city, limitMs: GEO_LIMIT_MS,
    choices: q.choices.map(code => ({ code, name: GEO.departments.get(code).name })) };
};
const geoFresh = () => ({ idx: 0, score: 0, correct: 0, time: 0, qStart: Date.now() + 600, done: false });
// Une réponse. Départements : 100 points si elle est juste, plus jusqu'à 100 points de vitesse.
// Sur la carte : jusqu'à 200 points selon la distance (le maximum à moins de 15 km, plus rien au-delà de 400 km).
// Le temps est compté par le serveur.
function geoStep(questions, st, n, body) {
  if (!st || st.done || n !== st.idx) return null;
  const q = questions[st.idx];
  const elapsed = Math.max(0, Date.now() - st.qStart);
  const map = !q.choices;
  const limit = map ? GEO_MAP_LIMIT_MS : GEO_LIMIT_MS;
  const inTime = elapsed <= limit + 2500;
  let correct = false, points = 0, extra;
  if (map) {
    const lat = Number(body.lat), lon = Number(body.lon);
    const placed = inTime && body.lat != null && body.lon != null && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
    const km = placed ? geoKm(lat, lon, q.lat, q.lon) : null;
    if (placed) points = Math.round(200 * Math.min(1, Math.max(0, 1 - (km - GEO_MAP_FULL_KM) / (GEO_MAP_ZERO_KM - GEO_MAP_FULL_KM))));
    correct = placed && km <= 50;
    const d = GEO.departments.get(q.code);
    extra = { km: placed ? Math.round(km) : null, lat: q.lat, lon: q.lon, dept: d ? `${d.name} (${d.code})` : null };
  } else {
    correct = body.code === q.answer && inTime;
    points = correct ? 100 + Math.round(100 * Math.max(0, 1 - elapsed / limit)) : 0;
    extra = { answer: q.answer };
  }
  const idx = st.idx + 1;
  const pauseMs = map ? 2600 : GEO_PAUSE_MS;
  const next = { idx, score: st.score + points, correct: st.correct + (correct ? 1 : 0), time: st.time + Math.min(elapsed, limit), qStart: Date.now() + pauseMs, done: idx >= questions.length };
  return { next, reply: { correct, ...extra, points, score: next.score, done: next.done, pauseMs, question: next.done ? null : geoQuestion(questions, idx) } };
}

// ---------- Géo express en solo ----------

const geoBests = async () => sql`
  select r.user_id, r.mode, r.level, max(r.score) as best from geo_runs r where r.done group by r.user_id, r.mode, r.level`;

app.get('/api/geo', requireAuth, wrap(async (req, res) => {
  const bests = await geoBests();
  const users = await sql`select id, pseudo::text as pseudo from users`;
  const total = new Map();
  bests.forEach(b => total.set(b.user_id, (total.get(b.user_id) || 0) + Number(b.best)));
  const ranking = [...total].map(([id, score]) => ({ pseudo: users.find(u => u.id === id)?.pseudo, score, me: id === req.user.id }))
    .filter(x => x.pseudo).sort((x, y) => y.score - x.score || x.pseudo.localeCompare(y.pseudo));
  const best = { dept: {}, carte: {} };
  bests.filter(b => b.user_id === req.user.id).forEach(b => { best[geoMode(b.mode)][b.level] = Number(b.best); });
  res.json({ modes: GEO_MODES, levels: GEO.levels, total: GEO_TOTAL, max: GEO_TOTAL * 200, best, ranking });
}));

app.post('/api/geo/start', requireAuth, wrap(async (req, res) => {
  const level = geoLevel(req.body.level);
  if (!level) return res.status(400).json({ error: 'Niveau inconnu' });
  const mode = geoMode(req.body.mode);
  const questions = geoBuild(level, mode);
  await sql`delete from geo_runs where user_id = ${req.user.id} and not done`;
  const [run] = await sql`insert into geo_runs (user_id, mode, level, questions, state) values (${req.user.id}, ${mode}, ${level}, ${sql.json(questions)}, ${sql.json(geoFresh())}) returning id`;
  res.json({ runId: run.id, mode, level, question: geoQuestion(questions, 0) });
}));

app.post('/api/geo/answer', requireAuth, wrap(async (req, res) => {
  const [run] = await sql`select id, mode, level, questions, state from geo_runs where id = ${Number(req.body.runId)} and user_id = ${req.user.id}`;
  const step = run && geoStep(run.questions, run.state, Number(req.body.n), req.body);
  if (!step) return res.status(409).json({ error: 'Cette partie est terminée, relance-en une.' });
  const saved = await sql`update geo_runs set state = ${sql.json(step.next)}, score = ${step.next.score}, done = ${step.next.done}
    where id = ${run.id} and (state->>'idx')::int = ${run.state.idx} returning id`;
  if (!saved.length) return res.status(409).json({ error: 'Réponse déjà enregistrée.' });
  if (step.next.done) {
    const [{ best }] = await sql`select max(score) as best from geo_runs where user_id = ${req.user.id} and mode = ${run.mode} and level = ${run.level} and done`;
    step.reply.final = { score: step.next.score, correct: step.next.correct, total: run.questions.length, best: Number(best), record: Number(best) === step.next.score };
  }
  res.json(step.reply);
}));

// ---------- Duels ----------

const miniGet = async (id) => (await sql`
  select g.*, ua.pseudo::text as a_pseudo, ub.pseudo::text as b_pseudo
  from mini_games g join users ua on ua.id = g.a_id join users ub on ub.id = g.b_id where g.id = ${id}`)[0] || null;
const miniOf = (userId) => sql`
  select g.*, ua.pseudo::text as a_pseudo, ub.pseudo::text as b_pseudo
  from mini_games g join users ua on ua.id = g.a_id join users ub on ub.id = g.b_id
  where (g.a_id = ${userId} or g.b_id = ${userId}) and (g.status in ('invited', 'playing') or g.updated_at > now() - interval '12 hours')
  order by g.id desc limit 60`;

async function recalculateMiniPoints() {
  if (!MINI) return;
  await sql.begin(async tx => {
    await tx`update scores set mini_points =
      least(${MINI.cap}::int, ${MINI.points}::int * (select count(*) from mini_games g where g.winner_id = scores.user_id and g.status = 'done' and g.kind = 'p4'))::int
      + least(${MINI.cap}::int, ${MINI.points}::int * (select count(*) from mini_games g where g.winner_id = scores.user_id and g.status = 'done' and g.kind = 'geo'))::int`;
    await recomputeTotals(tx);
  });
}
async function miniFinish(id, winnerId, result) {
  const done = await sql`update mini_games set status = 'done', winner_id = ${winnerId}, result = ${result}, updated_at = now() where id = ${id} and status = 'playing' returning id`;
  if (done.length) await recalculateMiniPoints();
  return done.length > 0;
}
// Invitations sans réponse (10 min) et parties abandonnées par les deux (30 min) : on fait le ménage
const miniCleanup = () => sql`delete from mini_games where (status = 'invited' and created_at < now() - interval '10 minutes')
  or (status = 'playing' and updated_at < now() - interval '30 minutes')`;

// Puissance 4 : joueur 1 = a, joueur 2 = b ; `first` dit qui commence ; `moves` = colonnes jouées dans l'ordre
const p4Turn = (g) => ((g.moves.length + g.first - 1) % 2) + 1;
function p4Columns(g) {
  const cols = Array.from({ length: 7 }, () => []);
  g.moves.forEach((c, i) => cols[c].push(((i + g.first - 1) % 2) + 1));
  return cols;
}
function p4Line(cols) {
  const at = (c, r) => (c >= 0 && c < 7 && r >= 0 && r < 6 ? cols[c][r] || 0 : 0);
  for (let c = 0; c < 7; c++) for (let r = 0; r < 6; r++) {
    const p = at(c, r);
    if (!p) continue;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const cells = [0, 1, 2, 3].map(k => [c + dc * k, r + dr * k]);
      if (cells.every(([x, y]) => at(x, y) === p)) return cells;
    }
  }
  return null;
}

const CLAIM_AFTER = { p4: 90 * 1000, geo: 5 * 60 * 1000 };
function miniView(g, meId) {
  const iAmA = g.a_id === meId;
  const me = iAmA ? 1 : 2;
  const idle = Date.now() - new Date(g.updated_at).getTime();
  const base = {
    id: g.id, kind: g.kind, status: g.status, opponent: iAmA ? g.b_pseudo : g.a_pseudo, opponentId: iAmA ? g.b_id : g.a_id, result: g.result || null,
    outcome: g.status !== 'done' ? null : !g.winner_id ? 'draw' : g.winner_id === meId ? 'win' : 'loss'
  };
  if (g.kind === 'p4') {
    const turn = p4Turn(g);
    return { ...base, me, first: g.first, moves: g.moves, turn, myTurn: g.status === 'playing' && turn === me,
      line: g.status === 'done' ? p4Line(p4Columns(g)) : null,
      canClaim: g.status === 'playing' && turn !== me && idle > CLAIM_AFTER.p4 };
  }
  const mine = iAmA ? g.a_state : g.b_state;
  const theirs = iAmA ? g.b_state : g.a_state;
  const reveal = g.status === 'done' || Boolean(mine?.done);
  return { ...base, level: g.level, mode: geoMode(g.mode), total: GEO_TOTAL,
    mine: mine ? { idx: mine.idx, score: mine.score, correct: mine.correct, done: mine.done } : null,
    theirs: theirs ? { done: theirs.done, started: true, ...(reveal ? { score: theirs.score, correct: theirs.correct } : {}) } : null,
    canClaim: g.status === 'playing' && Boolean(mine?.done) && !theirs?.done && idle > CLAIM_AFTER.geo };
}

app.get('/api/mini', requireAuth, wrap(async (req, res) => {
  if (!MINI) return res.json({ enabled: false });
  if (crypto.randomInt(20) === 0) await miniCleanup();
  const me = req.user.id;
  const rows = await miniOf(me);
  const fresh = (g) => Date.now() - new Date(g.created_at).getTime() < 10 * 60 * 1000;
  const show = Number(req.query.show) || 0;
  const users = await sql`select id, pseudo::text as pseudo, location from users order by pseudo`;
  const done = await sql`select kind, a_id, b_id, winner_id from mini_games where status = 'done'`;
  const ranking = {}; const stats = {};
  for (const kind of Object.keys(MINI_KINDS)) {
    const tally = new Map();
    const add = (id, win) => { const t = tally.get(id) || { wins: 0, played: 0 }; t.played++; if (win) t.wins++; tally.set(id, t); };
    done.filter(g => g.kind === kind).forEach(g => { add(g.a_id, g.winner_id === g.a_id); add(g.b_id, g.winner_id === g.b_id); });
    ranking[kind] = [...tally].map(([id, t]) => ({ pseudo: users.find(u => u.id === id)?.pseudo, ...t, points: Math.min(MINI.cap, MINI.points * t.wins), me: id === me }))
      .filter(x => x.pseudo).sort((x, y) => y.wins - x.wins || x.played - y.played || x.pseudo.localeCompare(y.pseudo));
    const mine = tally.get(me) || { wins: 0, played: 0 };
    stats[kind] = { ...mine, points: Math.min(MINI.cap, MINI.points * mine.wins) };
  }
  res.json({
    enabled: true, points: MINI.points, cap: MINI.cap, levels: GEO.levels, modes: GEO_MODES,
    players: users.filter(u => u.id !== me).map(u => ({ id: u.id, pseudo: u.pseudo, away: u.location === 'away' })),
    invitesIn: rows.filter(g => g.status === 'invited' && g.b_id === me && fresh(g)).map(g => ({ id: g.id, kind: g.kind, from: g.a_pseudo, level: g.level, mode: g.kind === 'geo' ? geoMode(g.mode) : null })),
    invitesOut: rows.filter(g => g.status === 'invited' && g.a_id === me && fresh(g)).map(g => ({ id: g.id, kind: g.kind, to: g.b_pseudo, toId: g.b_id })),
    games: rows.filter(g => g.status === 'playing' || (g.status === 'done' && g.id === show)).map(g => miniView(g, me)),
    history: rows.filter(g => g.status === 'done').slice(0, 12).map(g => { const v = miniView(g, me); return { id: v.id, kind: v.kind, opponent: v.opponent, outcome: v.outcome, result: v.result, mode: v.mode || null, level: v.level || null }; }),
    stats, ranking
  });
}));

app.post('/api/mini/challenge', requireAuth, wrap(async (req, res) => {
  if (!MINI) return res.status(404).json({ error: 'Pas de mini-jeux' });
  const kind = MINI_KINDS[req.body.kind] ? req.body.kind : null;
  const level = kind === 'geo' ? geoLevel(req.body.level) : null;
  const mode = kind === 'geo' ? geoMode(req.body.mode) : null;
  if (!kind || (kind === 'geo' && !level)) return res.status(400).json({ error: 'Défi invalide' });
  const [target] = await sql`select id, pseudo::text as pseudo from users where id = ${Number(req.body.userId)}`;
  if (!target || target.id === req.user.id) return res.status(400).json({ error: 'Choisis un autre joueur.' });
  await miniCleanup();
  const open = await sql`select id, a_id, b_id, status from mini_games where kind = ${kind} and status in ('invited', 'playing') and (a_id = ${req.user.id} or b_id = ${req.user.id})`;
  if (open.some(g => g.a_id === target.id || g.b_id === target.id)) return res.status(409).json({ error: `Un défi est déjà en cours avec ${target.pseudo}.` });
  if (open.filter(g => g.status === 'invited' && g.a_id === req.user.id).length >= 3) return res.status(409).json({ error: 'Tu as déjà trois défis en attente : laisse-leur le temps de répondre.' });
  const [game] = await sql`insert into mini_games (kind, a_id, b_id, level, mode, first) values (${kind}, ${req.user.id}, ${target.id}, ${level}, ${mode}, ${crypto.randomInt(2) + 1}) returning id`;
  const subs = await sql`select endpoint, p256dh, auth, user_id from push_subs where user_id = ${target.id}`;
  pushSend(subs, { tag: `mini-${game.id}`, url: `/app.html#${kind}`, title: `🎯 ${req.user.pseudo} te défie`, body: `Un duel de ${MINI_KINDS[kind]} t'attend : accepte-le dans l'appli.` }).catch(() => {});
  res.json({ success: true, id: game.id, message: `Défi envoyé à ${target.pseudo}.` });
}));

app.post('/api/mini/respond', requireAuth, wrap(async (req, res) => {
  const g = await miniGet(Number(req.body.id));
  if (!g || g.b_id !== req.user.id || g.status !== 'invited') return res.status(409).json({ error: 'Ce défi n\'est plus d\'actualité.' });
  if (req.body.accept !== true) {
    await sql`delete from mini_games where id = ${g.id} and status = 'invited'`;
    return res.json({ success: true, declined: true });
  }
  const busy = await sql`select a_id, b_id from mini_games where kind = ${g.kind} and status = 'playing' and (a_id in (${g.a_id}, ${g.b_id}) or b_id in (${g.a_id}, ${g.b_id}))`;
  if (busy.some(x => x.a_id === req.user.id || x.b_id === req.user.id)) return res.status(409).json({ error: `Termine d'abord ta partie de ${MINI_KINDS[g.kind]} en cours.` });
  if (busy.length) return res.status(409).json({ error: `${g.a_pseudo} est déjà en pleine partie : réessaie dans un instant.` });
  const questions = g.kind === 'geo' ? geoBuild(g.level, geoMode(g.mode)) : null;
  const ok = await sql`update mini_games set status = 'playing', questions = ${questions ? sql.json(questions) : null}, updated_at = now() where id = ${g.id} and status = 'invited' returning id`;
  if (!ok.length) return res.status(409).json({ error: 'Ce défi n\'est plus d\'actualité.' });
  const subs = await sql`select endpoint, p256dh, auth, user_id from push_subs where user_id = ${g.a_id}`;
  pushSend(subs, { tag: `mini-${g.id}`, url: `/app.html#${g.kind}`, title: `🎯 ${req.user.pseudo} relève le défi`, body: `Votre duel de ${MINI_KINDS[g.kind]} commence.` }).catch(() => {});
  res.json({ success: true, id: g.id });
}));

app.post('/api/mini/cancel', requireAuth, wrap(async (req, res) => {
  await sql`delete from mini_games where id = ${Number(req.body.id)} and a_id = ${req.user.id} and status = 'invited'`;
  res.json({ success: true });
}));

app.post('/api/mini/p4/move', requireAuth, wrap(async (req, res) => {
  const g = await miniGet(Number(req.body.id));
  const col = Number(req.body.col);
  if (!g || g.kind !== 'p4' || g.status !== 'playing' || (g.a_id !== req.user.id && g.b_id !== req.user.id)) return res.status(409).json({ error: 'Cette partie est terminée.' });
  const me = g.a_id === req.user.id ? 1 : 2;
  if (p4Turn(g) !== me) return res.status(409).json({ error: 'Ce n\'est pas ton tour.' });
  const cols = p4Columns(g);
  if (!Number.isInteger(col) || col < 0 || col > 6 || cols[col].length >= 6) return res.status(400).json({ error: 'Cette colonne est pleine.' });
  const moves = [...g.moves, col];
  const saved = await sql`update mini_games set moves = ${sql.json(moves)}, updated_at = now() where id = ${g.id} and status = 'playing' and jsonb_array_length(moves) = ${g.moves.length} returning id`;
  if (!saved.length) return res.status(409).json({ error: 'Coup déjà joué.' });
  const after = { ...g, moves };
  if (p4Line(p4Columns(after))) await miniFinish(g.id, req.user.id, 'win');
  else if (moves.length >= 42) await miniFinish(g.id, null, 'draw');
  res.json({ game: miniView(await miniGet(g.id), req.user.id) });
}));

// Abandonner (l'autre gagne), ou réclamer la victoire quand l'adversaire ne joue plus
app.post('/api/mini/forfeit', requireAuth, wrap(async (req, res) => {
  const g = await miniGet(Number(req.body.id));
  if (!g || g.status !== 'playing' || (g.a_id !== req.user.id && g.b_id !== req.user.id)) return res.status(409).json({ error: 'Cette partie est terminée.' });
  await miniFinish(g.id, g.a_id === req.user.id ? g.b_id : g.a_id, 'forfeit');
  res.json({ success: true });
}));
app.post('/api/mini/claim', requireAuth, wrap(async (req, res) => {
  const g = await miniGet(Number(req.body.id));
  if (!g || (g.a_id !== req.user.id && g.b_id !== req.user.id) || !miniView(g, req.user.id).canClaim) return res.status(409).json({ error: 'Ton adversaire a encore un peu de temps.' });
  await miniFinish(g.id, req.user.id, 'timeout');
  res.json({ success: true });
}));

// Géo express en duel : les mêmes dix villes pour les deux, chacun à son rythme
// Les deux ont fini : meilleur score ; à égalité, le plus rapide ; sinon match nul
async function geoDuelSettle(id) {
  const g = await miniGet(id);
  const a = g && g.a_state, b = g && g.b_state;
  if (!g || g.status !== 'playing' || !a?.done || !b?.done) return;
  const winner = a.score !== b.score ? (a.score > b.score ? g.a_id : g.b_id) : a.time !== b.time ? (a.time < b.time ? g.a_id : g.b_id) : null;
  await miniFinish(g.id, winner, winner ? 'win' : 'draw');
}

// Commencer ses dix villes, ou les reprendre après avoir quitté l'écran : la ville qui était affichée est alors perdue
app.post('/api/mini/geo/start', requireAuth, wrap(async (req, res) => {
  const g = await miniGet(Number(req.body.id));
  if (!g || g.kind !== 'geo' || g.status !== 'playing' || (g.a_id !== req.user.id && g.b_id !== req.user.id)) return res.status(409).json({ error: 'Ce duel est terminé.' });
  const col = g.a_id === req.user.id ? 'a_state' : 'b_state';
  const st = g[col];
  if (st?.done) return res.status(409).json({ error: 'Tu as déjà joué tes dix villes.' });
  let next = geoFresh();
  if (st) {
    const seen = Date.now() > st.qStart + 1500;
    next = seen ? geoStep(g.questions, st, st.idx, {}).next : { ...st };
    next.qStart = Date.now() + 600;
  }
  await sql`update mini_games set ${sql(col)} = ${sql.json(next)}, updated_at = now() where id = ${g.id} and status = 'playing'`;
  if (next.done) await geoDuelSettle(g.id);
  res.json({ id: g.id, level: g.level, mode: geoMode(g.mode), score: next.score, done: next.done, question: next.done ? null : geoQuestion(g.questions, next.idx) });
}));

app.post('/api/mini/geo/answer', requireAuth, wrap(async (req, res) => {
  const g = await miniGet(Number(req.body.id));
  if (!g || g.kind !== 'geo' || g.status !== 'playing' || (g.a_id !== req.user.id && g.b_id !== req.user.id)) return res.status(409).json({ error: 'Ce duel est terminé.' });
  const col = g.a_id === req.user.id ? 'a_state' : 'b_state';
  const step = geoStep(g.questions, g[col], Number(req.body.n), req.body);
  if (!step) return res.status(409).json({ error: 'Réponse déjà enregistrée.' });
  const saved = await sql`update mini_games set ${sql(col)} = ${sql.json(step.next)}, updated_at = now() where id = ${g.id} and status = 'playing' and (${sql(col)}->>'idx')::int = ${g[col].idx} returning id`;
  if (!saved.length) return res.status(409).json({ error: 'Réponse déjà enregistrée.' });
  if (step.next.done) {
    await geoDuelSettle(g.id);
    step.reply.final = { score: step.next.score, correct: step.next.correct, total: g.questions.length };
  }
  res.json(step.reply);
}));

// ============================================
// ROUTES : CLASSEMENT
// ============================================

app.get('/api/leaderboard', requireAuth, wrap(async (req, res) => {
  res.json(await sql`
    select u.pseudo::text as pseudo, u.location, u.community, u.team, s.user_id, s.culture_g_score, s.pronostics_score, s.defis_score, s.blind_points, s.karaoke_points, s.pique_points, s.tortilla_points, s.mini_points, s.total_score
    from scores s join users u on s.user_id = u.id
    order by s.total_score desc, u.pseudo asc`);
}));

// Classements par communauté + classement général (tout le monde mélangé) : voir src/communities.js
app.get('/api/communities', requireAuth, wrap(async (req, res) => {
  const rows = await sql`
    select u.id, u.pseudo::text as pseudo, u.community,
           s.pronostics_score, s.culture_g_score, s.culture_g_correct, s.defis_score, s.blind_points, s.karaoke_points, s.pique_points, s.tortilla_points, s.mini_points,
           coalesce((select sum(c.points) from culture_g_answers c where c.user_id = u.id), 0) as culture_raw,
           (select count(*) from costume_votes v where v.voted_for = u.id) as costume_votes
    from users u join scores s on s.user_id = u.id`;
  res.json(buildStandings(COMMUNITIES, rows));
}));

app.get('/api/official-results', requireAuth, wrap(async (req, res) => {
  const r = await getOfficial();
  res.json({
    top15: r.top15 || [], top5: r.top5 || [], classement_final: r.classement_final || [],
    miss_france: r.miss_france, current_step: r.current_step, updated_at: r.updated_at,
    app_open: Boolean(r.app_open),
    blind: BLIND ? (st => ({ test: st.test, phase: st.phase, index: st.index, total: BLINDS[st.test].songs.length }))(blindState(r, userRoom(req.user))) : null
  });
}));

// ============================================
// RÉVÉLATIONS EN DIRECT : ce que chaque joueur a gagné à l'étape validée
// + statistiques des pronostics du groupe (uniquement pour les étapes déjà validées)
// ============================================

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);

app.get('/api/reveal', requireAuth, wrap(async (req, res) => {
  const official = await getOfficial();
  const step = official.current_step || 0;
  const base = {
    step, year: YEAR, updated_at: official.updated_at,
    official: { top15: official.top15 || [], top5: official.top5 || [], classement_final: official.classement_final || [] }
  };
  if (step === 0) return res.json(base);

  const pronos = await sql`select p.* from pronostics p`;
  const mine = (await sql`select * from pronostics where user_id = ${req.user.id}`)[0] || null;
  const at = (s) => ({ ...official, current_step: s });

  // Ce que j'ai gagné à cette étape
  let me = { hasProno: Boolean(mine), gained: 0, total: 0 };
  if (mine) {
    const now = computePronoScore(mine, at(step)).score;
    const before = computePronoScore(mine, at(step - 1)).score;
    me = { hasProno: true, gained: now - before, total: now };
    if (step === 1) {
      const picks = mine.top15 || [];
      me.correct = picks.filter(c => base.official.top15.includes(c));
      me.picks = picks.length;
      me.bonus = mine.bonus_top15 ? { name: mine.bonus_top15, won: !base.official.top15.includes(mine.bonus_top15) } : null;
    } else if (step === 2) {
      const picks = mine.top5 || [];
      me.correct = picks.filter(c => base.official.top5.includes(c));
      me.picks = picks.length;
      me.bonus = mine.bonus_top5 ? { name: mine.bonus_top5, won: bonusTop5Won(mine, official) } : null;
    } else {
      const picks = mine.classement_final || [];
      me.correct = picks.filter((c, i) => base.official.classement_final[i] === c);
      me.picks = picks.length;
      me.pronoOr = mine.prono_or ? { name: mine.prono_or, won: mine.prono_or === base.official.classement_final[0] } : null;
    }
  }

  // Statistiques du groupe
  const count = (list) => {
    const m = new Map();
    list.forEach(n => { if (n) m.set(n, (m.get(n) || 0) + 1); });
    return m;
  };
  let stats;
  if (step === 1 || step === 2) {
    const key = step === 1 ? 'top15' : 'top5';
    const officialList = base.official[key];
    const players = pronos.filter(p => (p[key] || []).length > 0);
    const counts = count(players.flatMap(p => p[key] || []));
    const scores = players.map(p => (p[key] || []).filter(c => officialList.includes(c)).length);
    stats = {
      players: players.length,
      qualified: officialList.map(name => ({ name, pct: pct(counts.get(name) || 0, players.length) }))
        .sort((a, b) => a.pct - b.pct),
      favorites: [...counts.entries()].map(([name, n]) => ({ name, pct: pct(n, players.length), qualified: officialList.includes(name) }))
        .sort((a, b) => b.pct - a.pct).slice(0, 5),
      best: scores.length ? Math.max(...scores) : 0,
      bestCount: scores.length ? scores.filter(s => s === Math.max(...scores)).length : 0,
      average: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0
    };
  } else {
    const winner = base.official.classement_final[0];
    const withOr = pronos.filter(p => p.prono_or);
    const orCounts = count(withOr.map(p => p.prono_or));
    const withFinal = pronos.filter(p => (p.classement_final || []).length === 5);
    stats = {
      players: withOr.length,
      winner,
      winnerPct: pct(orCounts.get(winner) || 0, withOr.length),
      pronoOrWinners: orCounts.get(winner) || 0,
      favorites: [...orCounts.entries()].map(([name, n]) => ({ name, pct: pct(n, withOr.length) }))
        .sort((a, b) => b.pct - a.pct).slice(0, 3),
      exactPodium: withFinal.filter(p => p.classement_final.every((c, i) => c === base.official.classement_final[i])).length
    };
  }
  res.json({ ...base, me, stats });
}));

// QR code d'invitation (adresse publique de l'appli)
app.get('/api/invite-qr.svg', wrap(async (req, res) => {
  const url = `${req.protocol}://${req.get('host')}/`;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14121A', light: '#F7F2EE' } });
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(svg);
}));

// ============================================
// ROUTES ADMIN
// ============================================

const admin = express.Router();
admin.use(requireAuth, requireAdmin);

admin.get('/candidates', (req, res) => res.json(candidates));

// Télécommande du blind test
const adminBlindView = async (room = '') => {
  const st = blindState(await getOfficial(), room);
  const T = BLINDS[st.test];
  const song = T.songs[st.index];
  const next = T.songs[st.index + 1];
  const qid = st.phase === 'theme' ? blindThemeId(T) : song?.id;
  const [{ n }] = qid ? await sql`select count(*) as n from blind_answers a join users u on u.id = a.user_id where a.question_id = ${qid} and not u.is_admin and (case when u.community in ${sql(ROOM_IDS)} then u.community else '' end) = ${room} and lower(u.pseudo::text) <> ${roomHost(room)}` : [{ n: 0 }];
  const [{ players }] = room
    ? await sql`select count(*) as players from users where not is_admin and community = ${room} and lower(pseudo::text) <> ${roomHost(room)}`
    : await sql`select count(*) as players from users where not is_admin and location is distinct from 'away'`;
  const brief = (x) => (x ? { title: x.title, artist: x.artist, ask: x.ask, cue: x.cue, points: blindSongBase(T, x), phrase: x.phrase ? x.link : null } : null);
  return {
    enabled: true, phase: st.phase, index: st.index, total: T.songs.length,
    room: roomInfo(room),
    test: st.test, name: blindName(st.test),
    tests: BLINDS.map((t, i) => ({ name: blindName(i), songs: t.songs.length, done: st.done.includes(i) })),
    current: brief(song), next: brief(next), answered: n, players,
    theme: blindAsksTheme(T) ? { question: T.theme.question, answer: T.theme.answer } : null, announce: T.theme?.announce || null
  };
};

admin.get('/blind', wrap(async (req, res) => res.json(BLIND ? await adminBlindView() : { enabled: false })));

// Une action de télécommande : sur la salle principale (l'admin) ou sur la salle d'une communauté (son hôte)
async function blindRemoteAct(room, body, res) {
  if (!BLIND) return res.status(404).json({ error: 'Pas de blind test' });
  const st = blindState(await getOfficial(), room);
  const T = BLINDS[st.test];
  const last = st.index >= T.songs.length - 1;
  const action = body.action;
  const keep = { test: st.test, done: st.done };
  let next = null;
  if (action === 'next' && (st.phase === 'idle' || st.phase === 'revealed')) {
    // Après la dernière chanson : la question du thème s'il y en a une, sinon directement le podium
    next = !(last && st.phase === 'revealed') ? { ...keep, phase: 'open', index: st.index + 1, openedAt: Date.now() }
      : blindAsksTheme(T) ? { ...keep, phase: 'theme', index: st.index }
      : { ...keep, phase: 'done', index: st.index, done: [...new Set([...st.done, st.test])] };
  } else if (action === 'reveal' && st.phase === 'open') {
    next = { ...keep, phase: 'revealed', index: st.index, openedAt: st.openedAt };
  } else if (action === 'reveal' && st.phase === 'theme') {
    next = { ...keep, phase: 'done', index: st.index, done: [...new Set([...st.done, st.test])] };
  } else if (action === 'reset') {
    // Remet à zéro le blind test en cours seulement
    next = { test: st.test, phase: 'idle', index: -1, done: st.done.filter(i => i !== st.test) };
  } else if (action === 'select' && (st.phase === 'idle' || st.phase === 'done')) {
    // Passer à un autre blind test (entre deux manches seulement)
    const i = Number(body.test);
    if (Number.isInteger(i) && BLINDS[i]) {
      const finished = st.done.includes(i);
      next = { test: i, phase: finished ? 'done' : 'idle', index: finished ? BLINDS[i].songs.length - 1 : -1, done: st.done };
    }
  }
  if (!next) return res.status(409).json({ error: "Action impossible à cette étape (l'écran n'était peut-être plus à jour)." });
  if (action === 'reset') await sql`delete from blind_answers where question_id in ${sql(blindIds(T))}
    and user_id in (select u.id from users u where (case when u.community in ${sql(ROOM_IDS)} then u.community else '' end) = ${room})`;
  // Le chrono part à l'heure de la base, la même horloge que celle qui date les réponses
  if (next.phase === 'open') { const [{ t }] = await sql`select (extract(epoch from now()) * 1000)::float8 as t`; next.openedAt = Math.round(Number(t)); }
  if (next.phase === 'revealed' && T.fastest) await blindAwardFastest(T, T.songs[st.index], room);
  await saveBlindState(room, next);
  if (next.phase === 'done' || action === 'reset') await recalculateBlindPoints();
  res.json(await adminBlindView(room));
}
admin.post('/blind', wrap((req, res) => blindRemoteAct('', req.body, res)));
// La même télécommande pour l'hôte d'une communauté, sur sa salle seulement
const requireBlindHost = (req, res, next) => (isRoomHost(req.user) ? next() : res.status(403).json({ error: "Réservé à la personne qui anime le blind test de ta communauté." }));
app.get('/api/blind/host', requireAuth, requireBlindHost, wrap(async (req, res) => res.json(BLIND ? await adminBlindView(userRoom(req.user)) : { enabled: false })));
app.post('/api/blind/host', requireAuth, requireBlindHost, wrap((req, res) => blindRemoteAct(userRoom(req.user), req.body, res)));

// Télécommande de Miss Karaoké
const adminKaraokeView = async () => {
  const open = await karaokeOpenRound();
  const players = await sql`select id, pseudo::text as pseudo from users where location is distinct from 'away' order by pseudo`;
  let round = null;
  if (open) {
    const [{ n }] = await sql`select count(*) as n from karaoke_votes where round_id = ${open.id}`;
    const singerIds = open.singers.map(x => x.id).filter(Boolean);
    round = { id: open.id, mode: open.mode, song: open.song, singers: open.singers.map(x => ({ name: x.name })), votes: n, voters: players.filter(p => !singerIds.includes(p.id)).length };
  }
  return { round, players };
};

admin.get('/karaoke', wrap(async (req, res) => res.json(await adminKaraokeView())));

admin.post('/karaoke/open', wrap(async (req, res) => {
  if (await karaokeOpenRound()) return res.status(409).json({ error: 'Un passage est déjà en cours : clôture-le d\'abord.' });
  const mode = req.body.mode === 'duel' ? 'duel' : 'solo';
  const wanted = Array.isArray(req.body.singers) ? req.body.singers.slice(0, mode === 'duel' ? 2 : 1) : [];
  if (wanted.length !== (mode === 'duel' ? 2 : 1)) return res.status(400).json({ error: mode === 'duel' ? 'Choisis les deux chanteurs' : 'Choisis le chanteur' });
  const players = await sql`select id, pseudo::text as pseudo from users`;
  const singers = [];
  for (const w of wanted) {
    const p = w?.id ? players.find(x => x.id === Number(w.id)) : null;
    const name = p ? p.pseudo : (typeof w?.name === 'string' ? w.name.trim().slice(0, 24) : '');
    if (!name) return res.status(400).json({ error: 'Chanteur manquant' });
    singers.push({ id: p ? p.id : null, name });
  }
  if (mode === 'duel' && normalizeText(singers[0].name) === normalizeText(singers[1].name)) return res.status(400).json({ error: 'Il faut deux chanteurs différents' });
  const song = typeof req.body.song === 'string' ? req.body.song.trim().slice(0, 60) : '';
  await sql`insert into karaoke_rounds (mode, song, singers) values (${mode}, ${song || null}, ${sql.json(singers)})`;
  res.json(await adminKaraokeView());
}));

admin.post('/karaoke/close', wrap(async (req, res) => {
  const open = await karaokeOpenRound();
  if (!open) return res.status(409).json({ error: 'Aucun passage en cours.' });
  const votes = await sql`select value from karaoke_votes where round_id = ${open.id}`;
  const result = karaokeResult(open, votes.map(v => v.value));
  await sql`update karaoke_rounds set status = 'closed', result = ${sql.json(result)}, closed_at = now() where id = ${open.id}`;
  await recalculateKaraokePoints();
  res.json({ ...(await adminKaraokeView()), closed: { id: open.id, result } });
}));

// Annuler le passage en cours (erreur de chanteur, faux départ) : ses votes sont jetés
admin.post('/karaoke/cancel', wrap(async (req, res) => {
  await sql`delete from karaoke_rounds where status = 'open'`;
  res.json(await adminKaraokeView());
}));

admin.delete('/karaoke', wrap(async (req, res) => {
  const gone = await sql`delete from karaoke_rounds returning id`;
  await recalculateKaraokePoints();
  res.json({ success: true, message: gone.length ? `${gone.length} passage${gone.length > 1 ? 's' : ''} effacé${gone.length > 1 ? 's' : ''}.` : 'Il n\'y avait rien à effacer.' });
}));

admin.delete('/karaoke/:id', wrap(async (req, res) => {
  const gone = await sql`delete from karaoke_rounds where id = ${Number(req.params.id)} returning id`;
  if (!gone.length) return res.status(404).json({ error: 'Passage non trouvé' });
  await recalculateKaraokePoints();
  res.json({ success: true, message: 'Passage supprimé.' });
}));

// Télécommande de « Ça pique » : démarrer la soirée, lancer ou clore une manche, corriger les résultats, régler le rythme
const adminPiqueView = async () => {
  const st = piqueState(await getOfficial());
  const players = await piquePlayers();
  // La manche que l'admin peut corriger : celle en cours, sinon la dernière
  const editable = st.round ? st.round.n : st.rounds || null;
  const rows = editable ? await piqueRoundRows(editable) : [];
  const [{ phones }] = await sql`select count(distinct user_id) as phones from push_subs`;
  return {
    enabled: true, status: st.status, min: st.min, max: st.max, window: st.window, nextAt: st.nextAt, startedAt: st.startedAt, now: Date.now(),
    round: st.round, editable,
    players: players.map(p => {
      const row = rows.find(r => r.user_id === p.id);
      return { ...p, result: row ? row.status : null, pepper: row ? pepperOf(row.level) : pepperOf(p.level + 1) };
    }),
    total: PEPPERS.length, push: Boolean(VAPID), phones
  };
};

admin.get('/pique', wrap(async (req, res) => {
  if (!PIQUE) return res.json({ enabled: false });
  await piqueTick().catch(e => console.error('Ça pique, alerte automatique :', e));
  res.json(await adminPiqueView());
}));

admin.post('/pique', wrap(async (req, res) => {
  if (!PIQUE) return res.status(404).json({ error: 'Pas de jeu de piments' });
  const st = piqueState(await getOfficial());
  const action = req.body.action;
  const stale = () => res.status(409).json({ error: "Action impossible à cette étape (l'écran n'était peut-être plus à jour)." });
  let message = null;

  if (action === 'start' && st.status === 'idle') {
    // Démarrer la soirée : la première alerte tombera toute seule, après un délai tiré au hasard
    await savePique({ ...st, status: 'running', startedAt: Date.now(), nextAt: st.round ? null : piqueDelay(st) });
    message = 'La soirée est démarrée : la première alerte tombera toute seule.';
  } else if (action === 'pause' && st.status === 'running') {
    await savePique({ ...st, status: 'paused', nextAt: null });
  } else if (action === 'resume' && st.status === 'paused') {
    await savePique({ ...st, status: 'running', nextAt: st.round ? null : piqueDelay(st) });
  } else if (action === 'interval') {
    const min = piqueMinutes(req.body.min, null);
    const max = piqueMinutes(req.body.max, null);
    const window = req.body.window === undefined ? st.window : piqueMinutes(req.body.window, null);
    if (!min || !max || max < min || !window) return res.status(400).json({ error: 'Rythme invalide : entre 1 et 180 minutes, le minimum avant le maximum.' });
    const next = { ...st, min, max, window };
    // Une alerte déjà programmée est replanifiée avec le nouveau rythme (la manche en cours garde sa durée)
    if (st.status === 'running' && st.nextAt) next.nextAt = piqueDelay(next);
    await savePique(next);
    message = `Une alerte ${min} à ${max} minutes après chaque manche, et ${window} minute${window > 1 ? 's' : ''} pour jouer.`;
  } else if (action === 'alert' && st.status !== 'idle' && !st.round) {
    const round = await piqueOpen(st);
    if (!round) return res.status(409).json({ error: 'Personne pour jouer : tout le monde a fini, ou s\'est retiré du jeu.' });
    message = `Manche n° ${round.n} lancée : tout le monde peut jouer.`;
  } else if (action === 'close' && st.round && st.round.n === Number(req.body.round)) {
    await savePique(piqueClosed(st));
    message = `Manche n° ${st.round.n} terminée.`;
  } else if (action === 'set' && ['success', 'fail', 'none'].includes(req.body.result)) {
    // Correction par l'organisateur, sur la manche en cours ou sur la dernière
    const editable = st.round ? st.round.n : st.rounds || null;
    if (!editable || editable !== Number(req.body.round)) return stale();
    const error = await piqueSetResult(editable, Number(req.body.userId), req.body.result);
    if (error) return res.status(409).json({ error });
  } else if (action === 'out') {
    const [target] = await sql`update users set pique_out = ${req.body.out === true} where id = ${Number(req.body.userId)} returning id`;
    if (!target) return res.status(404).json({ error: 'Joueur non trouvé' });
  } else if (action === 'test') {
    if (!VAPID) return res.status(503).json({ error: 'Les notifications ne sont pas configurées (clés VAPID).' });
    const subs = await sql`select endpoint, p256dh, auth, user_id from push_subs`;
    const sent = await pushSend(subs, { tag: 'pique-test', url: '/app.html#pique', title: '🌶️ Ça pique : test', body: 'Les notifications fonctionnent sur ce téléphone.' });
    message = subs.length ? `Notification de test envoyée à ${sent} appareil${sent > 1 ? 's' : ''} sur ${subs.length}.` : 'Personne n\'a encore activé les notifications.';
  } else if (action === 'reset') {
    await sql`delete from pique_draws`;
    await recalculatePiquePoints();
    await savePique(piqueIdle(st));
    message = 'Ça pique est remis à zéro.';
  } else {
    return stale();
  }
  res.json({ ...(await adminPiqueView()), message });
}));

// Télécommande du Tortilla challenge
const adminTortillaView = async () => {
  const st = tortillaState(await getOfficial());
  const pending = await tortillaPending();
  const players = await tortillaPlayers();
  const [last] = await tortillaRecent(1);
  const brief = (d) => ({ id: d.id, a: d.a_pseudo, b: d.b_pseudo, status: d.status, winner: d.status !== 'won' ? null : d.winner_id === d.a_id ? d.a_pseudo : d.b_pseudo });
  return {
    enabled: true, status: st.status, min: st.min, max: st.max, nextAt: st.nextAt, startedAt: st.startedAt, now: Date.now(), points: TORTILLA_POINTS,
    pending: pending ? brief(pending) : null, last: last ? brief(last) : null, players
  };
};

admin.get('/tortilla', wrap(async (req, res) => {
  if (!TORTILLA) return res.json({ enabled: false });
  await tortillaTick().catch(e => console.error('Tortilla, tirage automatique :', e));
  res.json(await adminTortillaView());
}));

admin.post('/tortilla', wrap(async (req, res) => {
  if (!TORTILLA) return res.status(404).json({ error: 'Pas de Tortilla challenge' });
  const st = tortillaState(await getOfficial());
  const pending = await tortillaPending();
  const action = req.body.action;
  const mine = pending && pending.id === Number(req.body.id);
  const stale = () => res.status(409).json({ error: "Action impossible à cette étape (l'écran n'était peut-être plus à jour)." });
  let message = null;

  if (action === 'start' && st.status === 'idle') {
    await saveTortilla({ ...st, status: 'running', startedAt: Date.now(), nextAt: pending ? null : piqueDelay(st) });
    message = 'C\'est parti : le premier duel tombera tout seul.';
  } else if (action === 'pause' && st.status === 'running') {
    await saveTortilla({ ...st, status: 'paused', nextAt: null });
  } else if (action === 'resume' && st.status === 'paused') {
    await saveTortilla({ ...st, status: 'running', nextAt: pending ? null : piqueDelay(st) });
  } else if (action === 'interval') {
    const min = piqueMinutes(req.body.min, null);
    const max = piqueMinutes(req.body.max, null);
    if (!min || !max || max < min) return res.status(400).json({ error: 'Rythme invalide : entre 1 et 180 minutes, le minimum avant le maximum.' });
    const next = { ...st, min, max };
    if (st.status === 'running' && st.nextAt) next.nextAt = piqueDelay(next);
    await saveTortilla(next);
    message = `Un duel toutes les ${min} à ${max} minutes.`;
  } else if (action === 'draw' && st.status !== 'idle' && !pending) {
    const duel = await tortillaDraw(st);
    if (!duel) return res.status(409).json({ error: 'Il faut au moins deux joueurs sur place dans le tirage.' });
  } else if (action === 'win' && mine && (req.body.winner === 'a' || req.body.winner === 'b')) {
    const winner = req.body.winner === 'a' ? pending.a_id : pending.b_id;
    await sql`update tortilla_duels set status = 'won', winner_id = ${winner}, points = ${TORTILLA_POINTS}, resolved_at = now() where id = ${pending.id} and status = 'pending'`;
    await recalculateTortillaPoints();
    if (st.status === 'running') await saveTortilla({ ...st, nextAt: piqueDelay(st) });
  } else if (action === 'tie' && mine) {
    // Les deux ont ri (ou personne) : pas de vainqueur, pas de points
    await sql`update tortilla_duels set status = 'draw', winner_id = null, points = 0, resolved_at = now() where id = ${pending.id} and status = 'pending'`;
    if (st.status === 'running') await saveTortilla({ ...st, nextAt: piqueDelay(st) });
  } else if (action === 'skip' && mine) {
    await sql`delete from tortilla_duels where id = ${pending.id}`;
    const duel = await tortillaDraw(st, { avoid: [pending.a_id, pending.b_id] });
    if (!duel && st.status === 'running') await saveTortilla({ ...st, nextAt: piqueDelay(st) });
  } else if (action === 'undo' && !pending) {
    const [last] = await sql`select id from tortilla_duels where status <> 'pending' order by resolved_at desc, id desc limit 1`;
    if (!last) return stale();
    await sql`update tortilla_duels set status = 'pending', winner_id = null, points = 0, resolved_at = null where id = ${last.id}`;
    await recalculateTortillaPoints();
    await saveTortilla({ ...st, nextAt: null });
  } else if (action === 'out') {
    const [target] = await sql`update users set tortilla_out = ${req.body.out === true} where id = ${Number(req.body.userId)} returning id`;
    if (!target) return res.status(404).json({ error: 'Joueur non trouvé' });
  } else if (action === 'reset') {
    await resetGames(['tortilla']);
    message = 'Le Tortilla challenge est remis à zéro.';
  } else {
    return stale();
  }
  res.json({ ...(await adminTortillaView()), message });
}));

// ---------- Remises à zéro : une épreuve, toutes les épreuves, ou un seul joueur ----------
// Les comptes, les photos de costume et les résultats officiels ne sont jamais touchés ici.
const RESET_GAMES = {
  pronostics: 'Les pronostics', culture: 'La Culture G', blind: 'Le blind test', karaoke: 'Miss Karaoké',
  ...(PIQUE ? { pique: PIQUE.name || 'Ça pique' } : {}), ...(TORTILLA ? { tortilla: TORTILLA.name } : {}),
  ...(MINI ? { mini: 'Les mini-jeux' } : {}), costume: 'Les votes du costume'
};
async function resetGames(games) {
  const official = await getOfficial();
  await sql.begin(async tx => {
    for (const g of games) {
      if (g === 'pronostics') { await tx`delete from pronostics`; await tx`update scores set pronostics_score = 0`; }
      if (g === 'culture') { await tx`delete from culture_g_answers`; await tx`update scores set culture_g_score = 0, culture_g_correct = 0`; }
      if (g === 'costume') { await tx`delete from costume_votes`; await tx`update scores set defis_score = 0`; }
      if (g === 'blind') {
        await tx`delete from blind_answers`;
        await tx`update official_results set blind = ${tx.json({ test: 0, phase: 'idle', index: -1, done: [] })}, blind_rooms = ${tx.json({})} where id = 1`;
        await tx`update scores set blind_points = 0, blind_score = 0`;
      }
      if (g === 'karaoke') { await tx`delete from karaoke_rounds`; await tx`update scores set karaoke_points = 0`; }
      if (g === 'pique') {
        const st = piqueState(official);
        await tx`delete from pique_draws`;
        await tx`update official_results set pique = ${tx.json(piqueIdle(st))} where id = 1`;
        await tx`update scores set pique_points = 0`;
      }
      if (g === 'mini') { await tx`delete from mini_games`; await tx`delete from geo_runs`; await tx`update scores set mini_points = 0`; }
      if (g === 'tortilla') {
        const st = tortillaState(official);
        await tx`delete from tortilla_duels`;
        await tx`update official_results set tortilla = ${tx.json({ status: 'idle', startedAt: null, nextAt: null, min: st.min, max: st.max })} where id = 1`;
        await tx`update scores set tortilla_points = 0`;
      }
    }
    await recomputeTotals(tx);
  });
}

admin.post('/reset-game', wrap(async (req, res) => {
  const game = String(req.body.game || '');
  if (game === 'all') {
    await resetGames(Object.keys(RESET_GAMES));
    return res.json({ success: true, message: 'Toutes les épreuves sont remises à zéro. Les joueurs restent inscrits.' });
  }
  if (!RESET_GAMES[game]) return res.status(400).json({ error: 'Épreuve inconnue' });
  await resetGames([game]);
  res.json({ success: true, message: `${RESET_GAMES[game]} : remis à zéro.` });
}));

// Un seul joueur : comme s'il venait de s'inscrire (son compte et sa photo de costume restent)
admin.post('/users/:id/reset', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [user] = await sql`select pseudo::text as pseudo from users where id = ${id}`;
  if (!user) return res.status(404).json({ error: 'Joueur non trouvé' });
  await sql.begin(async tx => {
    await tx`delete from pronostics where user_id = ${id}`;
    await tx`delete from quiz_answers where user_id = ${id}`;
    await tx`delete from culture_g_answers where user_id = ${id}`;
    await tx`delete from blind_answers where user_id = ${id}`;
    await tx`delete from costume_votes where voter_id = ${id} or voted_for = ${id}`;
    await tx`delete from pique_draws where user_id = ${id}`;
    await tx`delete from tortilla_duels where a_id = ${id} or b_id = ${id}`;
    await tx`delete from mini_games where a_id = ${id} or b_id = ${id}`;
    await tx`delete from geo_runs where user_id = ${id}`;
    await tx`delete from karaoke_votes where voter_id = ${id}`;
    // Karaoké : il disparaît des passages où il a chanté ; un passage sans plus personne est supprimé
    await tx`update karaoke_rounds set singers = coalesce((select jsonb_agg(x) from jsonb_array_elements(singers) x where x->>'id' is distinct from ${String(id)}), '[]'::jsonb)
      where exists (select 1 from jsonb_array_elements(singers) x where x->>'id' = ${String(id)})`;
    await tx`delete from karaoke_rounds where jsonb_array_length(singers) = 0`;
    await tx`update scores set quiz_score = 0, quiz_correct = 0, culture_g_score = 0, culture_g_correct = 0, pronostics_score = 0,
      defis_score = 0, blind_points = 0, blind_score = 0, karaoke_points = 0, pique_points = 0, tortilla_points = 0, mini_points = 0, total_score = 0 where user_id = ${id}`;
  });
  await recalculateCultureGPoints();
  await recalculateCostumePoints();
  if (BLIND && blindAnyDone(await getOfficial())) await recalculateBlindPoints();
  await recalculateKaraokePoints();
  if (PIQUE) await piqueAfterChange();
  if (TORTILLA) await recalculateTortillaPoints();
  await recalculateMiniPoints();
  await rearmDraws();
  res.json({ success: true, message: `${user.pseudo} repart de zéro.` });
}));

admin.post('/app-open', wrap(async (req, res) => {
  const open = req.body.open === true;
  await sql`update official_results set app_open = ${open} where id = 1`;
  openCache = { value: open, at: Date.now() };
  res.json({ success: true, open, message: open ? "L'appli est ouverte aux joueurs." : "L'appli est refermée : les joueurs ne voient plus que les candidates." });
}));

// Message libre de l'organisateur, envoyé en notification à tout le monde ou aux seuls présents
admin.get('/push', wrap(async (req, res) => {
  const [{ total }] = await sql`select count(distinct user_id) as total from push_subs`;
  const [{ home }] = await sql`select count(distinct s.user_id) as home from push_subs s join users u on u.id = s.user_id where u.is_admin or u.location is distinct from 'away'`;
  res.json({ enabled: Boolean(VAPID), all: total, home });
}));

admin.post('/push', wrap(async (req, res) => {
  if (!VAPID) return res.status(503).json({ error: 'Les notifications ne sont pas configurées (clés VAPID).' });
  const body = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 160) : '';
  if (!body) return res.status(400).json({ error: 'Écris ton message' });
  const title = (typeof req.body.title === 'string' && req.body.title.trim().slice(0, 50)) || `Miss France ${YEAR} · le comité`;
  const subs = req.body.audience === 'home'
    ? await sql`select s.endpoint, s.p256dh, s.auth, s.user_id from push_subs s join users u on u.id = s.user_id where u.is_admin or u.location is distinct from 'away'`
    : await sql`select endpoint, p256dh, auth, user_id from push_subs`;
  if (!subs.length) return res.status(409).json({ error: 'Personne n\'a encore activé les notifications.' });
  const sent = await pushSend(subs, { title, body, tag: `mf-msg-${Date.now()}`, url: '/app.html' });
  res.json({ success: true, message: `Message envoyé à ${sent} appareil${sent > 1 ? 's' : ''} sur ${subs.length}.` });
}));

admin.get('/stats', wrap(async (req, res) => {
  const [{ users }] = await sql`select count(*) as users from users`;
  const [{ pronos }] = await sql`select count(*) as pronos from pronostics`;
  res.json({ totalUsers: users, totalPronostics: pronos });
}));

// Statistiques avancées : tous les pronostics joueur par joueur et les votes du concours de costume.
// Les décomptes par candidate et par étape sont calculés à l'écran (public/admin.js), rafraîchis en direct.
admin.get('/advanced-stats', wrap(async (req, res) => {
  const official = await getOfficial();
  const players = await sql`
    select u.id, u.pseudo::text as pseudo, u.community, u.is_admin, s.pronostics_score,
           s.culture_g_score, s.culture_g_correct, s.defis_score, s.blind_points, s.karaoke_points, s.pique_points, s.tortilla_points, s.mini_points, s.total_score,
           (select count(*) from costume_votes v where v.voted_for = u.id) as costume_votes,
           (select coalesce(sum(b.points), 0) from blind_answers b where b.user_id = u.id) as blind_raw,
           p.photo_picks, p.top15, p.bonus_top15, p.prono_or, p.top5, p.bonus_top5, p.classement_final, p.submitted_at
    from users u left join scores s on s.user_id = u.id left join pronostics p on p.user_id = u.id
    order by u.pseudo`;
  const votes = await sql`
    select a.pseudo::text as voter, b.pseudo::text as voted_for
    from costume_votes cv join users a on a.id = cv.voter_id join users b on b.id = cv.voted_for
    order by cv.voted_at`;
  // Réussite question par question (Culture G) et chanson par chanson (blind tests, toutes salles confondues)
  const perQuestion = (rows) => new Map(rows.map(r => [r.question_id, r]));
  const cultureBy = perQuestion(await sql`select a.question_id, count(*) as answered, count(*) filter (where a.is_correct) as correct
    from culture_g_answers a join users u on u.id = a.user_id where not u.is_admin group by a.question_id`);
  const blindBy = perQuestion(await sql`select a.question_id, count(*) as answered, count(*) filter (where a.is_correct) as correct
    from blind_answers a join users u on u.id = a.user_id where not u.is_admin group by a.question_id`);
  res.json({
    at: Date.now(),
    step: official.current_step || 0,
    semi: SEMI,
    photo: Boolean(PHOTO),
    official: { top15: official.top15 || [], top5: official.top5 || [], classement_final: official.classement_final || [] },
    players: players.map(p => ({
      id: p.id, pseudo: p.pseudo, community: p.community || null, isAdmin: Boolean(p.is_admin), score: Number(p.pronostics_score) || 0,
      photo_picks: p.photo_picks || [], top15: p.top15 || [], bonus_top15: p.bonus_top15 || null, prono_or: p.prono_or || null,
      top5: p.top5 || [], bonus_top5: p.bonus_top5 || null, classement_final: p.classement_final || [], submitted_at: p.submitted_at || null,
      // Détail des points : pronostics ligne par ligne, puis chaque épreuve (les mini-jeux sont hors total)
      points: {
        pronoLines: pronoBreakdown(p, official),
        pronos: Number(p.pronostics_score) || 0,
        culture: { correct: Number(p.culture_g_correct) || 0, pts: Number(p.culture_g_score) || 0 },
        costume: { votes: Number(p.costume_votes) || 0, pts: Number(p.defis_score) || 0 },
        blind: { raw: Number(p.blind_raw) || 0, pts: Number(p.blind_points) || 0 },
        karaoke: Number(p.karaoke_points) || 0, pique: Number(p.pique_points) || 0, tortilla: Number(p.tortilla_points) || 0,
        mini: Number(p.mini_points) || 0, total: Number(p.total_score) || 0
      }
    })),
    costumeVotes: votes,
    culture: [...cultureGIndex.values()].map(({ question: q, categoryKey }) => {
      const r = cultureBy.get(q.id) || { answered: 0, correct: 0 };
      return { id: q.id, category: cultureGQuestions[categoryKey].name, question: q.question, answered: Number(r.answered), correct: Number(r.correct) };
    }),
    blind: BLINDS.map((t, i) => ({
      name: blindName(i),
      songs: t.songs.map((x, k) => {
        const r = blindBy.get(x.id) || { answered: 0, correct: 0 }; const ph = x.phrase ? (blindBy.get(blindPhraseId(x)) || { answered: 0, correct: 0 }) : null;
        return { n: k + 1, title: x.title, artist: x.artist, points: blindSongBase(t, x), answered: Number(r.answered), correct: Number(r.correct), phrase: ph ? { answered: Number(ph.answered), correct: Number(ph.correct) } : null };
      })
    }))
  });
}));

admin.get('/users', wrap(async (req, res) => {
  const rows = await sql`
    select u.id, u.pseudo::text as pseudo, u.is_admin, u.location, u.community, u.team, u.costume_photo_public, p.version,
           s.total_score, s.pronostics_score, s.culture_g_score, s.defis_score
    from users u left join scores s on u.id = s.user_id left join costume_photos p on p.user_id = u.id
    order by u.pseudo`;
  res.json(rows.map(({ version, ...r }) => ({ ...r, is_admin: r.is_admin ? 1 : 0, costume_photo: photoUrl(r.id, version) })));
}));

// Changer un joueur d'équipe à la main
admin.put('/users/:id/team', wrap(async (req, res) => {
  const team = teamOf(req.body.team);
  if (!team) return res.status(400).json({ error: 'Équipe inconnue' });
  const [target] = await sql`update users set team = ${team.key} where id = ${Number(req.params.id)} and not is_admin and location = 'home' returning id`;
  if (!target) return res.status(404).json({ error: 'Joueur non trouvé (ou pas sur place)' });
  res.json({ success: true, message: `Joueur passé dans l'${team.name}.` });
}));

// Épreuves d'équipe (karaoké, défis…) : l'admin attribue des points à une équipe
admin.post('/team-events', wrap(async (req, res) => {
  const team = teamOf(req.body.team);
  const label = typeof req.body.label === 'string' ? req.body.label.trim().slice(0, 60) : '';
  const points = Number(req.body.points);
  if (!team) return res.status(400).json({ error: 'Choisis une équipe' });
  if (!label) return res.status(400).json({ error: "Donne un nom à l'épreuve" });
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 500) return res.status(400).json({ error: 'Points invalides' });
  await sql`insert into team_events (label, team, points) values (${label}, ${team.key}, ${points})`;
  res.json({ success: true, message: `${points > 0 ? '+' : ''}${points} pts pour l'${team.name}.`, teams: await teamStandings() });
}));

// Miss Karaoké (duels et solos de chant) : publier un résultat (et, au passage, donner les points à l'équipe gagnante)
admin.post('/duels', wrap(async (req, res) => {
  const result = cleanDuelResult(req.body.result);
  if (!result) return res.status(400).json({ error: 'Résultat de duel invalide' });
  const song = typeof req.body.song === 'string' ? req.body.song.trim().slice(0, 60) : '';
  const points = Math.round(num(req.body.points, 0, 500));
  const id = await sql.begin(async tx => {
    let eventId = null;
    // Points d'équipe : au vainqueur d'un duel, ou au chanteur d'un solo si l'admin en accorde
    const solo = result.mode === 'solo';
    const w = solo ? result.singers[0] : result.winner >= 0 ? result.singers[result.winner] : null;
    if (w && w.team && points > 0 && (!solo || w.n > 0)) {
      const label = (solo ? `Miss Karaoké solo : ${w.name} (${Math.round(w.total)}/100)` : `Miss Karaoké : ${w.name} bat ${result.singers[1 - result.winner].name}`).slice(0, 60);
      const [ev] = await tx`insert into team_events (label, team, points) values (${label}, ${w.team}, ${points}) returning id`;
      eventId = ev.id;
    }
    const [d] = await tx`insert into duels (song, result, team_event_id) values (${song || null}, ${tx.json(result)}, ${eventId}) returning id`;
    return d.id;
  });
  res.json({ success: true, id, message: `${result.mode === 'solo' ? 'Passage publié' : 'Duel publié'} : tout le monde peut voir le résultat.` });
}));

// Nettoyage : efface tous les passages publiés (essais, répétitions) et retire les points qu'ils avaient rapportés
admin.delete('/duels', wrap(async (req, res) => {
  const n = await sql.begin(async tx => {
    await tx`delete from team_events where id in (select team_event_id from duels where team_event_id is not null)`;
    const gone = await tx`delete from duels returning id`;
    return gone.length;
  });
  res.json({ success: true, deleted: n, message: n ? `${n} passage${n > 1 ? 's' : ''} effacé${n > 1 ? 's' : ''}, points retirés.` : 'Il n\'y avait rien à effacer.' });
}));

admin.delete('/duels/:id', wrap(async (req, res) => {
  const [d] = await sql`delete from duels where id = ${Number(req.params.id)} returning team_event_id`;
  if (!d) return res.status(404).json({ error: 'Duel non trouvé' });
  if (d.team_event_id) await sql`delete from team_events where id = ${d.team_event_id}`;
  res.json({ success: true, message: d.team_event_id ? 'Duel supprimé, points retirés.' : 'Duel supprimé.' });
}));

// Références enregistrées (courbe de notes d'une version a cappella, sans audio ni paroles)
admin.get('/duel-refs', wrap(async (req, res) => {
  res.json(await sql`select id, title, jsonb_array_length(contour) as points from duel_refs order by title`);
}));

admin.get('/duel-refs/:id', wrap(async (req, res) => {
  const [r] = await sql`select id, title, contour from duel_refs where id = ${Number(req.params.id)}`;
  if (!r) return res.status(404).json({ error: 'Référence non trouvée' });
  res.json(r);
}));

admin.post('/duel-refs', wrap(async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 60) : '';
  const contour = (Array.isArray(req.body.contour) ? req.body.contour.slice(0, 3000) : []).map(v => round2(num(v, 0, 127, NaN))).filter(Number.isFinite);
  if (!title) return res.status(400).json({ error: 'Donne un titre à la référence' });
  if (contour.length < 30) return res.status(400).json({ error: 'Référence trop courte pour être utile' });
  const [r] = await sql`insert into duel_refs (title, contour) values (${title}, ${sql.json(contour)}) returning id`;
  res.json({ success: true, id: r.id, message: `Référence « ${title} » enregistrée.` });
}));

admin.put('/duel-refs/:id', wrap(async (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 60) : '';
  if (!title) return res.status(400).json({ error: 'Donne un titre à la référence' });
  const [r] = await sql`update duel_refs set title = ${title} where id = ${Number(req.params.id)} returning id`;
  if (!r) return res.status(404).json({ error: 'Référence non trouvée' });
  res.json({ success: true, message: `Référence renommée en « ${title} ».` });
}));

admin.delete('/duel-refs/:id', wrap(async (req, res) => {
  await sql`delete from duel_refs where id = ${Number(req.params.id)}`;
  res.json({ success: true, message: 'Référence supprimée.' });
}));

admin.delete('/team-events/:id', wrap(async (req, res) => {
  await sql`delete from team_events where id = ${Number(req.params.id)}`;
  res.json({ success: true, message: 'Épreuve supprimée.', teams: await teamStandings() });
}));

admin.put('/users/:id/location', wrap(async (req, res) => {
  const location = cleanLocation(req.body.location);
  if (!location) return res.status(400).json({ error: 'Choix invalide' });
  const [cur] = await sql`select community from users where id = ${Number(req.params.id)} and not is_admin`;
  if (!cur) return res.status(404).json({ error: 'Joueur non trouvé' });
  // La communauté suit le lieu : on garde l'actuelle si elle y est, sinon celle du lieu de la soirée (ou aucune)
  const community = communityOf(cur.community)?.location === location ? cur.community
    : (location === 'home' ? COMMUNITIES.find(c => c.location === 'home')?.key ?? null : null);
  const [target] = await sql`update users set location = ${location}, community = ${community} where id = ${Number(req.params.id)} and not is_admin returning id, team`;
  await syncTeam(target.id, location, target.team);
  res.json({ success: true, message: location === 'home' ? 'Joueur noté sur place.' : 'Joueur noté à distance.' });
}));

// Classer un joueur dans une communauté (le lieu suit)
admin.put('/users/:id/community', wrap(async (req, res) => {
  const c = communityOf(req.body.community);
  if (!c) return res.status(400).json({ error: 'Communauté inconnue' });
  const [target] = await sql`update users set community = ${c.key}, location = ${c.location} where id = ${Number(req.params.id)} and not is_admin returning id, team`;
  if (!target) return res.status(404).json({ error: 'Joueur non trouvé' });
  await syncTeam(target.id, c.location, target.team);
  res.json({ success: true, message: `Joueur classé dans la communauté ${c.name}.` });
}));

admin.put('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const error = validatePseudo(req.body.pseudo);
  if (error) return res.status(400).json({ error });
  const pseudo = cleanPseudo(req.body.pseudo);
  try {
    const r = await sql`update users set pseudo = ${pseudo} where id = ${id}`;
    if (r.count === 0) return res.status(404).json({ error: 'Joueur non trouvé' });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: 'Ce pseudo est déjà utilisé' });
    throw e;
  }
  res.json({ success: true, message: `Pseudo modifié en "${pseudo}"` });
}));

admin.delete('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const [user] = await sql`select pseudo::text as pseudo, is_admin from users where id = ${id}`;
  if (!user) return res.status(404).json({ error: 'Joueur non trouvé' });
  if (user.is_admin) return res.status(403).json({ error: 'Impossible de supprimer un administrateur' });
  await sql`delete from users where id = ${id}`; // cascade : scores, pronos, réponses, votes, photo
  await sql`delete from sessions where (sess->>'userId')::bigint = ${id}`;
  await recalculateCultureGPoints();
  await recalculateCostumePoints();
  if (BLIND && blindAnyDone(await getOfficial())) await recalculateBlindPoints();
  await recalculateKaraokePoints();
  if (PIQUE) await piqueAfterChange();
  if (TORTILLA) await recalculateTortillaPoints();
  await recalculateMiniPoints();
  await rearmDraws();
  res.json({ success: true, message: `Joueur "${user.pseudo}" supprimé` });
}));

admin.delete('/users/:id/photo', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const r = await sql`delete from costume_photos where user_id = ${id}`;
  if (r.count === 0) return res.status(400).json({ error: 'Ce joueur n\'a pas de photo' });
  await sql`update users set costume_photo_public = false where id = ${id}`;
  res.json({ success: true, message: 'Photo supprimée' });
}));

admin.post('/costume-awards', wrap(async (req, res) => {
  const awarded = await recalculateCostumePoints();
  if (awarded.length === 0) return res.status(400).json({ error: 'Aucun vote enregistré' });
  res.json({ success: true, message: 'Points attribués !', awarded: awarded.map(a => ({ pseudo: a.pseudo, votes: a.value, points: a.points })) });
}));

admin.post('/validate-top15', wrap(async (req, res) => {
  const top15 = validateCandidateList(req.body.top15, SEMI, { exact: true });
  if (!top15) return res.status(400).json({ error: `Le top ${SEMI} doit contenir exactement ${SEMI} candidates différentes` });
  await sql`update official_results set top15 = ${sql.json(top15)}, top5 = null, classement_final = null,
    miss_france = null, current_step = 1, updated_at = now() where id = 1`;
  const c = await recomputePronostics();
  res.json({ success: true, message: `Top ${SEMI} validé ! ${c.bonusTop15} joueur(s) ont gagné le bonus "pas dans le top ${SEMI}".`, usersUpdated: c.usersUpdated, bonusWinners: c.bonusTop15, currentStep: 1 });
}));

admin.post('/validate-top5', wrap(async (req, res) => {
  const official = await getOfficial();
  if (official.current_step < 1) return res.status(400).json({ error: `Le top ${SEMI} doit être validé avant le top 5` });
  const top5 = validateCandidateList(req.body.top5, 5, { exact: true, allowed: new Set(official.top15 || []) });
  if (!top5) return res.status(400).json({ error: `Le top 5 doit contenir exactement 5 candidates différentes issues du top ${SEMI}` });
  await sql`update official_results set top5 = ${sql.json(top5)}, classement_final = null, miss_france = null,
    current_step = 2, updated_at = now() where id = 1`;
  const c = await recomputePronostics();
  res.json({ success: true, message: `Top 5 validé ! ${c.bonusTop5} joueur(s) ont gagné le bonus "pas dans le top 5".`, usersUpdated: c.usersUpdated, bonusTop5Winners: c.bonusTop5, currentStep: 2 });
}));

admin.post('/validate-final', wrap(async (req, res) => {
  const official = await getOfficial();
  if (official.current_step < 2) return res.status(400).json({ error: 'Le top 5 doit être validé avant le classement final' });
  const classement = validateCandidateList(req.body.classementFinal, 5, { exact: true, allowed: new Set(official.top5 || []) });
  if (!classement) return res.status(400).json({ error: 'Le classement final doit contenir les 5 finalistes, chacune une seule fois' });
  const missFrance = classement[0];
  await sql`update official_results set classement_final = ${sql.json(classement)}, miss_france = ${missFrance},
    current_step = 3, updated_at = now() where id = 1`;
  const c = await recomputePronostics();
  res.json({
    success: true,
    message: `Classement final validé ! ${missFrance} est Miss France ${YEAR} ! ${c.pronoOr} joueur(s) ont gagné le Prono d'Or !`,
    usersUpdated: c.usersUpdated, pronoOrWinners: c.pronoOr, currentStep: 3, missFrance
  });
}));

admin.post('/reset-step', wrap(async (req, res) => {
  const targetStep = Number(req.body.targetStep);
  if (![0, 1, 2].includes(targetStep)) return res.status(400).json({ error: 'Étape cible invalide (doit être 0, 1 ou 2)' });
  const official = await getOfficial();
  if (official.current_step <= targetStep) return res.status(400).json({ error: 'Impossible de revenir à cette étape' });
  if (targetStep === 0) await sql`update official_results set top15 = null, top5 = null, classement_final = null, miss_france = null, current_step = 0, updated_at = now() where id = 1`;
  if (targetStep === 1) await sql`update official_results set top5 = null, classement_final = null, miss_france = null, current_step = 1, updated_at = now() where id = 1`;
  if (targetStep === 2) await sql`update official_results set classement_final = null, miss_france = null, current_step = 2, updated_at = now() where id = 1`;
  const c = await recomputePronostics();
  const stepNames = ['Aucune validation', `Top ${SEMI} validé`, 'Top 5 validé'];
  res.json({ success: true, message: `Retour effectué ! État actuel : ${stepNames[targetStep]}`, currentStep: targetStep, usersUpdated: c.usersUpdated });
}));

admin.post('/reset-all-data', wrap(async (req, res) => {
  const result = await sql.begin(async tx => {
    const [{ photos }] = await tx`select count(*) as photos from costume_photos`;
    const del = await tx`delete from users where not is_admin`;
    await tx`delete from pronostics`;
    await tx`delete from quiz_answers`;
    await tx`delete from culture_g_answers`;
    await tx`delete from costume_votes`;
    await tx`delete from costume_photos`;
    await tx`update users set costume_photo_public = false`;
    await tx`update scores set quiz_score = 0, quiz_correct = 0, culture_g_score = 0, culture_g_correct = 0,
      pronostics_score = 0, defis_score = 0, blind_points = 0, karaoke_points = 0, pique_points = 0, tortilla_points = 0, mini_points = 0, total_score = 0`;
    await tx`delete from mini_games`;
    await tx`delete from geo_runs`;
    await tx`delete from tortilla_duels`;
    await tx`update users set tortilla_out = false`;
    await tx`update official_results set tortilla = null where id = 1`;
    await tx`delete from pique_draws`;
    await tx`update users set pique_out = false`;
    await tx`update official_results set pique = null where id = 1`;
    await tx`delete from blind_answers`;
    await tx`delete from karaoke_rounds`;
    await tx`delete from duels`;
    await tx`delete from team_events`;
    await tx`update official_results set blind = ${tx.json({ test: 0, phase: 'idle', index: -1, done: [] })}, blind_rooms = ${tx.json({})} where id = 1`;
    await tx`update official_results set top15 = null, top5 = null, classement_final = null, miss_france = null,
      current_step = 0, updated_at = now() where id = 1`;
    await tx`delete from sessions where sid <> ${req.sessionID}`;
    const [{ admins }] = await tx`select count(*) as admins from users`;
    return { usersDeleted: del.count, photosDeleted: photos, adminsKept: admins };
  });
  res.json({
    success: true,
    message: `Reset complet effectué ! ${result.usersDeleted} joueur(s) supprimé(s), ${result.photosDeleted} photo(s) supprimée(s). Les comptes admin sont vierges.`,
    ...result
  });
}));

admin.get('/culture-g-ranking', wrap(async (req, res) => {
  const rankings = await sql`
    select u.id, u.pseudo::text as pseudo, s.culture_g_correct, s.culture_g_score,
           (select count(*) from culture_g_answers where user_id = u.id) as total_answered
    from users u join scores s on u.id = s.user_id
    order by s.culture_g_correct desc, total_answered desc`;
  res.json({ rankings, isValidated: rankings.some(r => r.culture_g_score > 0) });
}));

admin.post('/validate-culture-g', wrap(async (req, res) => {
  const awarded = await recalculateCultureGPoints();
  if (awarded.length === 0) return res.status(400).json({ error: 'Aucun joueur n\'a participé au questionnaire Culture G' });
  res.json({
    success: true,
    message: 'Points Culture G attribués aux 3 meilleurs.',
    awarded: awarded.map(a => ({ pseudo: a.pseudo, points: a.points, correctAnswers: a.value }))
  });
}));

app.use('/api/admin', admin);

// ============================================
// ERREURS
// ============================================

app.use('/api', (req, res) => res.status(404).json({ error: 'Route inconnue' }));

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Photo trop lourde (4 Mo maximum)' : 'Upload invalide' });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Requête invalide' });
  const cut = DB_CUT.has(err.code);
  const status = cut ? 503 : (err.status || err.statusCode || 500);
  if (status >= 500) console.error('Erreur serveur:', err);
  if (res.headersSent) return; // le garde-fou a déjà répondu
  res.status(status).json({ error: cut ? HICCUP : status >= 500 ? 'Erreur serveur' : err.message });
});

module.exports = app;
module.exports.staticDir = path.join(__dirname, '..', 'public');
