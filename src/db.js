'use strict';

const pg = require('postgres');
const postgres = pg.default || pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL manquant : URL de connexion Supabase (Transaction pooler, port 6543).');
}

// Connexion au pooler Supabase (mode transaction) : pas de requêtes préparées.
// Les bigint (ids, COUNT) sont convertis en Number : on reste très loin de 2^53.
const create = () => postgres(process.env.DATABASE_URL, {
  prepare: false,
  ssl: process.env.DATABASE_SSL === 'disable' ? false : 'require',
  max: process.env.VERCEL ? 3 : 5,
  // Une seule requête à la fois par connexion. Par défaut, le client en envoie plusieurs d'affilée sans
  // attendre les réponses ; or, sans requêtes préparées, chaque requête à paramètres part en deux temps,
  // et le pooler (mode transaction) rend la connexion à la base entre deux requêtes : la seconde se perdait
  // en route, la connexion restait muette 8 s et toutes les requêtes en attente tombaient en « Erreur serveur ».
  max_pipeline: 0,
  idle_timeout: 20,
  connect_timeout: 5, // une connexion qui cale est retentée avant le garde-fou de src/app.js (8 s)
  types: {
    bigint: { to: 20, from: [20], serialize: x => String(x), parse: x => Number(x) }
  }
});

// Le client n'est créé qu'à la première requête SQL, jamais au chargement du module : sur Vercel, une instance
// peut être préparée bien avant de servir, et un client né à ce moment-là restait muet à sa première requête
// (8 s d'attente après chaque mise en ligne), alors qu'un client créé pendant la requête répond aussitôt.
let current = null;
const client = () => current || (current = create());

// Sur Vercel, l'instance est gelée entre deux requêtes. Une connexion restée ouverte pendant le gel
// se bloque souvent au réveil (réponses de 5 à 15 s, voire « Task timed out »). `recycle()` abandonne
// donc l'ancien client : le suivant sera créé à la prochaine requête SQL. src/app.js l'appelle après une pause.
function recycle() {
  const old = current;
  current = null;
  if (old) old.end({ timeout: 0 }).catch(() => {});
}

// Transactions : le `begin` du client ne fonctionne pas avec `max_pipeline: 0` (il ne réserve la connexion
// qu'au moment d'un envoi groupé, et refuse alors la transaction : UNSAFE_TRANSACTION). On réserve donc
// nous-mêmes une connexion pour toute la transaction : begin, les requêtes de `fn(tx)`, puis commit ou rollback.
async function begin(fn) {
  const tx = await client().reserve();
  try {
    await tx`begin`;
    const result = await fn(tx);
    await tx`commit`;
    return result;
  } catch (error) {
    await tx`rollback`.catch(() => {});
    throw error;
  } finally {
    try { tx.release(); } catch { /* connexion déjà fermée (recyclage) */ }
  }
}

// Le reste du code garde un seul `sql` : il renvoie toujours vers le client en cours.
const sql = new Proxy(function () {}, {
  apply: (_target, _this, args) => client()(...args),
  get: (_target, prop) => {
    if (prop === 'recycle') return recycle;
    if (prop === 'begin') return begin;
    const c = client();
    const value = c[prop];
    return typeof value === 'function' ? value.bind(c) : value;
  }
});

module.exports = sql;
