// Classements par communauté (calcul pur, sans accès base : testé à part).
//
// Chaque communauté a ses épreuves (`games`) et son propre podium : les 3 premiers de la Culture G et du costume
// gagnent des points AU SEIN de leur communauté. Le classement « Général » mélange tout le monde avec les points
// distribués à l'échelle de la soirée (ceux de la base), en ne comptant que les épreuves ouvertes à chacun.

const CULTURE_AWARDS = [15, 10, 5];
const COSTUME_AWARDS = [30, 20, 10];

// Points aux 3 premiers (valeur > 0), ex æquo au même rang : même règle que `awardByRank` du serveur
function awardRanks(rows, value, table) {
  const ranked = rows.filter(r => value(r) > 0).sort((a, b) => value(b) - value(a) || a.pseudo.localeCompare(b.pseudo));
  const out = new Map();
  let rank = 0;
  ranked.forEach((r, i) => {
    if (i === 0 || value(r) !== value(ranked[i - 1])) rank = i;
    if (table[rank]) out.set(r.id, table[rank]);
  });
  return out;
}

const num = (v) => Number(v) || 0;
const sorter = (a, b) => b.total - a.total || a.pseudo.localeCompare(b.pseudo);

// rows : une ligne par joueur { id, pseudo, community, pronostics_score, culture_raw, costume_votes,
//        culture_g_score, defis_score, blind_points, karaoke_points, pique_points, tortilla_points, mini_points }
function buildStandings(communities, rows) {
  const has = (games, g) => games.includes(g);
  const everything = communities.flatMap(c => c.games).filter((g, i, a) => a.indexOf(g) === i);
  const byKey = new Map(communities.map(c => [c.key, c]));

  const member = (r, games, cultureAward, costumeAward) => {
    const m = {
      id: r.id, pseudo: r.pseudo, community: r.community || null,
      pronos: has(games, 'pronostics') ? num(r.pronostics_score) : 0,
      culture: has(games, 'culture') ? { raw: num(r.culture_raw), pts: cultureAward } : null,
      costume: has(games, 'costume') ? { votes: num(r.costume_votes), pts: costumeAward } : null,
      blind: has(games, 'blind') ? num(r.blind_points) : 0,
      karaoke: has(games, 'karaoke') ? num(r.karaoke_points) : 0,
      pique: has(games, 'pique') ? num(r.pique_points) : 0,
      tortilla: has(games, 'tortilla') ? num(r.tortilla_points) : 0,
      mini: has(games, 'mini') ? num(r.mini_points) : 0
    };
    m.total = m.pronos + (m.culture?.pts || 0) + (m.costume?.pts || 0) + m.blind + m.karaoke + m.pique + m.tortilla; // les mini-jeux ont leur classement à part : ils ne comptent jamais dans le total
    return m;
  };

  const groups = communities.map(c => {
    const mine = rows.filter(r => r.community === c.key);
    const cultureAwards = has(c.games, 'culture') ? awardRanks(mine, r => num(r.culture_g_correct), CULTURE_AWARDS) : new Map();
    const costumeAwards = has(c.games, 'costume') ? awardRanks(mine, r => num(r.costume_votes), COSTUME_AWARDS) : new Map();
    const members = mine.map(r => member(r, c.games, cultureAwards.get(r.id) || 0, costumeAwards.get(r.id) || 0)).sort(sorter);
    return { key: c.key, name: c.name, games: c.games, members };
  });

  // Général : points « soirée entière » (culture_g_score, defis_score) pour ceux dont la communauté joue l'épreuve.
  // Un joueur sans communauté (compte ancien, pas encore classé) compte toutes les épreuves.
  const general = rows.map(r => {
    const games = byKey.get(r.community)?.games || everything;
    return member(r, games, has(games, 'culture') ? num(r.culture_g_score) : 0, has(games, 'costume') ? num(r.defis_score) : 0);
  }).sort(sorter);

  return { communities: groups, general };
}

module.exports = { buildStandings, awardRanks, CULTURE_AWARDS, COSTUME_AWARDS };
