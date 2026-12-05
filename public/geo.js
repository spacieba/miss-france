/* ============================================================
   Géo express : dix villes françaises, le plus vite et le plus juste possible.
   Deux façons de jouer :
     - « Départements » : une ville, quatre départements, il faut trouver le bon (la vitesse compte) ;
     - « Sur la carte » : une ville à placer sur la carte de France (plus on est près, plus ça rapporte).
   Trois niveaux. En solo pour s'entraîner, ou en duel contre un autre joueur (voir mini.js) :
   les mêmes dix villes pour les deux, chacun à son rythme, sur place ou à distance.
   ============================================================ */

const Geo = { home: null, mode: 'dept', level: 'facile', play: null, end: null, key: '' };

// ---------- La carte : contour de la France tracé à la main (longitude, latitude), sans aucun nom ----------

const GEO_MAP = { lon0: -5.3, lon1: 9.9, lat0: 41.2, lat1: 51.3, k: 100, cos: Math.cos(46.5 * Math.PI / 180) };
GEO_MAP.w = Math.round((GEO_MAP.lon1 - GEO_MAP.lon0) * GEO_MAP.cos * GEO_MAP.k);
GEO_MAP.h = Math.round((GEO_MAP.lat1 - GEO_MAP.lat0) * GEO_MAP.k);
const geoXY = (lat, lon) => [(lon - GEO_MAP.lon0) * GEO_MAP.cos * GEO_MAP.k, (GEO_MAP.lat1 - lat) * GEO_MAP.k];
const geoLatLon = (x, y) => [GEO_MAP.lat1 - y / GEO_MAP.k, GEO_MAP.lon0 + x / (GEO_MAP.cos * GEO_MAP.k)];

const GEO_MAINLAND = [
    // Frontière nord et est, de Dunkerque à Menton
    [2.55, 51.09], [2.63, 50.82], [3.15, 50.79], [3.28, 50.53], [3.67, 50.34], [4.03, 50.36], [4.15, 49.98], [4.68, 50.0], [4.82, 50.17],
    [4.87, 49.8], [5.47, 49.5], [5.82, 49.55], [6.37, 49.47], [6.73, 49.17], [7.45, 49.17], [8.23, 48.97], [7.81, 48.59], [7.58, 48.1],
    [7.59, 47.59], [7.13, 47.5], [6.88, 47.35], [6.45, 46.87], [6.12, 46.56], [6.08, 46.36], [5.97, 46.2], [6.25, 46.2], [6.3, 46.38],
    [6.8, 46.4], [6.86, 46.12], [7.04, 45.92], [6.82, 45.78], [7.0, 45.5], [7.13, 45.25], [6.63, 45.11], [6.76, 44.93], [7.07, 44.68],
    [6.87, 44.5], [7.0, 44.23], [7.38, 44.12], [7.68, 44.17], [7.53, 43.78],
    // Méditerranée, de Menton à Cerbère
    [7.3, 43.68], [7.13, 43.54], [6.93, 43.5], [6.76, 43.41], [6.7, 43.2], [6.4, 43.13], [6.15, 43.02], [5.93, 43.07], [5.6, 43.16],
    [5.35, 43.21], [5.05, 43.33], [4.83, 43.33], [4.43, 43.45], [4.13, 43.53], [3.93, 43.53], [3.7, 43.4], [3.5, 43.27], [3.25, 43.2],
    [3.07, 42.93], [3.05, 42.7], [3.17, 42.43],
    // Pyrénées, de Cerbère à Hendaye
    [2.48, 42.35], [1.97, 42.37], [1.73, 42.5], [1.45, 42.6], [0.72, 42.86], [0.67, 42.7], [0.0, 42.69], [-0.31, 42.84], [-0.75, 42.95],
    [-1.3, 43.05], [-1.44, 43.27], [-1.79, 43.37],
    // Atlantique, de Hendaye à la pointe bretonne
    [-1.67, 43.4], [-1.57, 43.5], [-1.45, 43.7], [-1.33, 44.2], [-1.26, 44.65], [-1.16, 45.45], [-1.07, 45.57], [-1.24, 45.72],
    [-1.12, 45.95], [-1.22, 46.15], [-1.47, 46.35], [-1.82, 46.49], [-2.15, 46.82], [-2.0, 47.05], [-2.19, 47.26], [-2.55, 47.29],
    [-2.5, 47.5], [-3.12, 47.48], [-3.38, 47.7], [-3.95, 47.85], [-4.37, 47.8], [-4.72, 48.04], [-4.3, 48.12], [-4.55, 48.25],
    [-4.77, 48.36], [-4.76, 48.52],
    // Manche, de la Bretagne à Dunkerque
    [-4.0, 48.72], [-3.58, 48.83], [-3.0, 48.85], [-2.72, 48.55], [-2.3, 48.68], [-2.02, 48.67], [-1.85, 48.7], [-1.55, 48.63],
    [-1.62, 48.85], [-1.6, 49.2], [-1.85, 49.38], [-1.94, 49.72], [-1.62, 49.67], [-1.27, 49.7], [-1.2, 49.38], [-0.37, 49.32],
    [0.06, 49.38], [0.25, 49.44], [0.07, 49.52], [0.2, 49.72], [0.63, 49.86], [1.08, 49.94], [1.37, 50.07], [1.55, 50.22],
    [1.57, 50.53], [1.58, 50.87], [1.86, 50.98], [2.38, 51.06]
];
const GEO_CORSICA = [
    [9.38, 43.0], [9.47, 42.7], [9.55, 42.15], [9.4, 41.65], [9.22, 41.37], [9.1, 41.4], [8.8, 41.55], [8.6, 41.9], [8.55, 42.25],
    [8.57, 42.38], [8.72, 42.58], [9.1, 42.73], [9.3, 42.68], [9.32, 42.9]
];
const geoPath = (pts) => `M${pts.map(([lon, lat]) => geoXY(lat, lon).map(v => v.toFixed(0)).join(' ')).join('L')}Z`;
const geoMapSvg = () => `
    <svg class="geo-map" id="geo-map" viewBox="0 0 ${GEO_MAP.w} ${GEO_MAP.h}" role="img" aria-label="Carte de France, sans les noms de villes">
        <path class="land" d="${geoPath(GEO_MAINLAND)}"/><path class="land" d="${geoPath(GEO_CORSICA)}"/>
        <g id="geo-marks"></g>
    </svg>`;
const geoPin = (lat, lon, cls) => {
    const [x, y] = geoXY(lat, lon);
    return `<g class="geo-pin ${cls}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="44" class="halo"/><circle r="17" class="dot"/></g>`;
};

// ---------- Accueil : choix du mode et du niveau, solo, duels ----------

const geoModeDef = (key) => ((Geo.home && Geo.home.modes) || []).find(m => m.key === key) || { key, label: key, hint: '' };
const geoLevelDef = (key) => ((Geo.home && Geo.home.levels) || []).find(l => l.key === key) || { key, label: key, hint: '' };

function geoDuelHtml(g, d) {
    const name = escapeHtml(g.opponent);
    const label = escapeHtml(geoLabel(g.mode, g.level));
    if (g.status === 'done') {
        const score = g.mine && g.theirs && g.theirs.score !== undefined ? `${g.mine.score} à ${g.theirs.score}` : '';
        const how = g.result === 'forfeit' ? (g.outcome === 'win' ? `${name} a abandonné.` : 'Tu as abandonné.') : g.result === 'timeout' ? (g.outcome === 'win' ? `${name} n'a pas joué à temps.` : 'Tu n\'as pas joué à temps.') : score;
        return `<div class="k-result big ${g.outcome === 'win' ? 'pq-current tt-current' : ''}">
                <p class="kicker">${g.outcome === 'win' ? 'Duel gagné' : g.outcome === 'loss' ? 'Duel perdu' : 'Match nul'} · ${label}</p>
                <h3 class="k-winner">${g.outcome === 'win' ? `Tu bats ${name}` : g.outcome === 'loss' ? `${name} l'emporte` : `Égalité avec ${name}`}</h3>
                <p class="small">${how}${g.outcome === 'win' ? ` +${mPts(d.points)} au classement général.` : ''}</p>
            </div>
            <div class="mini-row" style="margin-bottom: 8px;">
                <button type="button" class="btn btn-blue" data-geo-rematch="${g.opponentId}" data-mode="${g.mode}" data-level="${g.level}">Revanche</button>
                <button type="button" class="btn btn-ghost" data-mini-close="geo">Fermer</button>
            </div>`;
    }
    const mine = g.mine;
    if (mine && mine.done) {
        return `<div class="k-result big pq-current tt-current">
                <p class="kicker">Duel contre ${name} · ${label}</p>
                <h3 class="k-winner">${mine.score} points</h3>
                <p class="small">${g.theirs ? `${name} est en train de jouer ses dix villes…` : `En attente de ${name} : son score s'affichera ici.`}</p>
            </div>
            ${g.canClaim ? `<button type="button" class="btn btn-blue btn-block" data-mini-claim="${g.id}" style="margin-bottom: 8px;">${name} ne joue pas : prendre la victoire</button>` : ''}`;
    }
    return `<div class="k-result big pq-current tt-current">
            <p class="kicker">Duel contre ${name}</p>
            <h3 class="k-winner">${label}</h3>
            <p class="small">${mine ? `Tu t'es arrêté(e) à la ville ${mine.idx + 1} sur ${g.total} : celle qui était affichée est perdue.` : `Les mêmes dix villes pour vous deux.${g.theirs ? ` ${name} ${g.theirs.done ? 'a déjà joué' : 'a commencé'}.` : ''}`}</p>
        </div>
        <button type="button" class="btn btn-blue btn-block btn-between" data-geo-duel="${g.id}"><span>${mine ? 'Reprendre le duel' : 'Jouer mes dix villes'}</span>${ARROW}</button>
        <button type="button" class="btn-link" data-mini-forfeit="${g.id}" style="margin: 10px 0 4px;">Abandonner ce duel</button>`;
}

function geoHomeHtml() {
    const h = Geo.home, d = Mini.data;
    const g = miniGame('geo');
    const mode = geoModeDef(Geo.mode);
    const best = (h.best[Geo.mode] || {});
    let rank = 0;
    return `
        ${g ? geoDuelHtml(g, d) : ''}
        <div class="geo-modes" role="group" aria-label="Façon de jouer">${h.modes.map(m => `<button type="button" class="chip${m.key === Geo.mode ? ' active' : ''}" data-geo-mode="${m.key}" aria-pressed="${m.key === Geo.mode}">${escapeHtml(m.label)}</button>`).join('')}</div>
        <p class="lede geo-mode-hint">${escapeHtml(mode.hint)}</p>
        <div class="geo-levels" role="group" aria-label="Niveau">${h.levels.map(l => `
            <button type="button" class="where-btn${l.key === Geo.level ? ' active' : ''}" data-geo-level="${l.key}" aria-pressed="${l.key === Geo.level}">
                <span class="serif">${escapeHtml(l.label)}</span>
                <span class="small">${escapeHtml(l.hint)}</span>
                <span class="small geo-best">${best[l.key] !== undefined ? `Record : ${best[l.key]}` : 'Pas encore joué'}</span>
            </button>`).join('')}</div>
        <button type="button" class="btn btn-block btn-between" data-geo-solo><span>M'entraîner en solo</span>${ARROW}</button>
        <p class="hint" style="margin-top: 10px;">Dix villes, ${h.max} points au maximum. ${Geo.mode === 'carte' ? 'Touche la carte pour poser ton repère, déplace-le si besoin, puis valide.' : 'Une bonne réponse vaut 100 points, plus jusqu\'à 100 points de vitesse.'} L'entraînement ne rapporte pas de points au classement général : seuls les duels comptent.</p>
        ${miniLobbyHtml('geo', { hint: `Le duel se jouera en <strong>${escapeHtml(geoLabel(Geo.mode, Geo.level))}</strong> : les mêmes dix villes pour vous deux, chacun quand il veut. Le meilleur score gagne.` })}
        ${h.ranking.length ? `<h2 class="subhead">Les <em>records</em> en solo</h2>
        <ol class="blind-rank-list">${h.ranking.map((x, i) => {
            if (i === 0 || x.score !== h.ranking[i - 1].score) rank = i + 1;
            return `<li class="${x.me ? 'me' : ''}"><span class="r">${rank}</span><span class="n">${escapeHtml(x.pseudo)}${x.me ? ' <small>(toi)</small>' : ''}</span><span class="p">${x.score}<small> pts</small></span></li>`;
        }).join('')}</ol>
        <p class="hint" style="margin-top: 10px;">Addition des meilleurs scores de chacun, tous modes et tous niveaux confondus. Pour la gloire.</p>` : ''}`;
}

function geoEndHtml() {
    const e = Geo.end;
    return `
        <div class="k-result big ${e.record ? 'pq-current tt-current' : ''}">
            <p class="kicker">${e.record ? 'Nouveau record' : 'Partie terminée'} · ${escapeHtml(geoLabel(e.mode, e.level))}</p>
            <h3 class="k-winner">${e.score} points</h3>
            <p class="small">${e.mode === 'carte' ? `${e.correct} ville${e.correct > 1 ? 's' : ''} sur ${e.total} à moins de 50 km` : `${e.correct} bonne${e.correct > 1 ? 's' : ''} réponse${e.correct > 1 ? 's' : ''} sur ${e.total}`}${e.record ? '' : ` · record : ${e.best}`}</p>
        </div>
        <div class="mini-row">
            <button type="button" class="btn btn-blue" data-geo-solo>Rejouer</button>
            <button type="button" class="btn btn-ghost" data-geo-back>Retour</button>
        </div>`;
}

function renderGeo(force = false) {
    const box = $('geo-body');
    const d = Mini.data;
    if (!box || Geo.play) return;   // pendant une partie, l'écran se gère tout seul
    if (!d || !d.enabled || !Geo.home) { if (d && !d.enabled) box.innerHTML = '<p class="empty">Pas de mini-jeux cette année.</p>'; return; }
    const g = miniGame('geo');
    Mini.viewing.geo = g ? g.id : null;
    $('geo-score').textContent = mPts(d.stats.geo.points);
    $('geo-kicker').textContent = g && g.status === 'playing' ? 'Duel en cours' : 'Dix villes';
    const key = Geo.end ? `end${JSON.stringify(Geo.end)}` : JSON.stringify([Geo.mode, Geo.level, Geo.home.best, Geo.home.ranking, g && [g.id, g.status, g.mine, g.theirs, g.canClaim], miniLobbyKey('geo')]);
    if (!force && key === Geo.key) return;
    Geo.key = key;
    box.innerHTML = Geo.end ? geoEndHtml() : geoHomeHtml();
    if (g && g.status === 'done' && !Geo.end) miniCheer(g);
}

async function loadGeo() {
    Geo.key = '';
    if (Geo.play) return;
    const [home] = await Promise.all([api('/api/geo'), refreshMini({ force: true })]);
    Geo.home = home;
    renderGeo(true);
}
App.loaders.geo = loadGeo;

// ---------- Une partie ----------

function geoStopTimer() {
    const p = Geo.play;
    if (p && p.timer) { cancelAnimationFrame(p.timer); p.timer = null; }
}

// On quitte la rubrique en pleine partie : elle s'arrête (un duel pourra être repris)
function geoLeave() {
    if (!Geo.play) return;
    geoStopTimer();
    Geo.play = null;
    $('geo').classList.remove('playing');
    Geo.key = '';
}

function geoQuit() {
    geoLeave();
    loadGeo().catch(err => toast(errorText(err), 'error'));
}

function geoShowQuestion() {
    const p = Geo.play, q = p.q;
    const carte = p.mode === 'carte';
    p.placed = null; p.locked = false;
    $('geo-body').innerHTML = `
        <div class="geo-play">
            <div class="geo-top"><span class="kicker">Ville ${q.n + 1} / ${q.total}${p.duelId ? ` · duel contre ${escapeHtml(p.opponent)}` : ''}</span><span class="kicker">Score · <strong>${p.score}</strong></span></div>
            <div class="geo-timer" aria-hidden="true"><i id="geo-timer-bar"></i></div>
            <p class="kicker blue">${carte ? 'Où se trouve' : 'Dans quel département se trouve'}</p>
            <h2 class="geo-city">${escapeHtml(q.city)} <em>?</em></h2>
            ${carte ? `
                <div class="geo-map-wrap">${geoMapSvg()}</div>
                <button type="button" class="btn btn-blue btn-block" id="geo-validate" disabled>Touche la carte</button>`
            : `<div class="geo-choices">${q.choices.map(c => `<button type="button" class="geo-choice" data-geo-code="${escapeHtml(c.code)}"><span>${escapeHtml(c.name)}</span><small>${escapeHtml(c.code)}</small></button>`).join('')}</div>`}
            <p class="geo-feedback" id="geo-feedback" aria-live="polite">&nbsp;</p>
            <button type="button" class="btn-link" data-geo-quit>${p.duelId ? 'Quitter (la ville en cours sera perdue)' : 'Arrêter la partie'}</button>
        </div>`;
    const start = performance.now();
    const bar = $('geo-timer-bar');
    const frame = () => {
        if (Geo.play !== p || p.locked) return;
        const left = 1 - (performance.now() - start) / q.limitMs;
        bar.style.transform = `scaleX(${Math.max(0, left)})`;
        bar.classList.toggle('hurry', left < 0.3);
        if (left <= 0) { geoSubmit(carte && p.placed ? { lat: p.placed[0], lon: p.placed[1] } : (carte ? { lat: null, lon: null } : { code: null }), true); return; }
        p.timer = requestAnimationFrame(frame);
    };
    p.timer = requestAnimationFrame(frame);
}

async function geoSubmit(payload, timedOut = false) {
    const p = Geo.play;
    if (!p || p.locked) return;
    p.locked = true;
    geoStopTimer();
    const q = p.q;
    const carte = p.mode === 'carte';
    document.querySelectorAll('.geo-choice').forEach(b => { b.disabled = true; });
    const validate = $('geo-validate');
    if (validate) validate.disabled = true;
    let r;
    try {
        r = await api(p.duelId ? '/api/mini/geo/answer' : '/api/geo/answer', { method: 'POST', body: { ...(p.duelId ? { id: p.duelId } : { runId: p.runId }), n: q.n, ...payload } });
    } catch (err) {
        toast(errorText(err), 'error');
        if (Geo.play === p) geoQuit();
        return;
    }
    if (Geo.play !== p) return;
    p.score = r.score;
    const fb = $('geo-feedback');
    if (carte) {
        const marks = $('geo-marks');
        if (marks) {
            let line = '';
            if (r.km !== null && p.placed) {
                const [x1, y1] = geoXY(p.placed[0], p.placed[1]), [x2, y2] = geoXY(r.lat, r.lon);
                line = `<line class="geo-line" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
            }
            marks.innerHTML = line + (p.placed && r.km !== null ? geoPin(p.placed[0], p.placed[1], 'guess') : '') + geoPin(r.lat, r.lon, 'truth');
        }
        if (validate) validate.textContent = r.km === null ? 'Trop tard' : `À ${r.km} km`;
        fb.innerHTML = r.km === null ? `Pas de repère posé : ${escapeHtml(q.city)} est ici, en ${escapeHtml(r.dept || '')}.` : `<strong>+${r.points}</strong> · ${r.km <= 15 ? 'En plein dans le mille' : r.km <= 50 ? 'Tout près' : r.km <= 150 ? 'Pas loin' : r.km <= 300 ? 'Un peu loin' : 'À l\'autre bout'} · ${escapeHtml(r.dept || '')}`;
        fb.className = `geo-feedback ${r.points >= 150 ? 'ok' : r.points > 0 ? '' : 'ko'}`;
        if (r.points >= 150) MFX.good(); else if (r.points === 0) MFX.bad(); else MFX.tap();
    } else {
        document.querySelectorAll('.geo-choice').forEach(b => {
            if (b.dataset.geoCode === r.answer) b.classList.add('right');
            else if (b.dataset.geoCode === payload.code) b.classList.add('wrong');
        });
        const good = (q.choices.find(c => c.code === r.answer) || {}).name || '';
        fb.innerHTML = r.correct ? `<strong>+${r.points}</strong> · Bonne réponse` : `${timedOut ? 'Trop tard' : 'Raté'} : c'était ${escapeHtml(good)} (${escapeHtml(r.answer)})`;
        fb.className = `geo-feedback ${r.correct ? 'ok' : 'ko'}`;
        if (r.correct) MFX.good(); else MFX.bad();
    }
    setTimeout(() => {
        if (Geo.play !== p) return;
        if (!r.done) { p.q = r.question; geoShowQuestion(); return; }
        const duel = Boolean(p.duelId);
        if (!duel && r.final) {
            Geo.end = { ...r.final, mode: p.mode, level: p.level };
            if (r.final.record) { MFX.fanfare(); confetti(50); }
        }
        geoQuit();
    }, r.pauseMs || 1300);
}

async function geoStart(duelId) {
    if (Geo.play || Mini.busy) return;
    Mini.busy = true;
    try {
        const g = duelId ? miniGame('geo') : null;
        const r = duelId ? await api('/api/mini/geo/start', { method: 'POST', body: { id: duelId } })
            : await api('/api/geo/start', { method: 'POST', body: { level: Geo.level, mode: Geo.mode } });
        Geo.end = null;
        if (r.done || !r.question) { Mini.busy = false; Geo.key = ''; await loadGeo(); return; }
        Geo.play = { duelId: duelId || null, runId: r.runId || null, opponent: g ? g.opponent : '', mode: r.mode, level: r.level, q: r.question, score: r.score || 0, placed: null, locked: false, timer: null };
        $('geo').classList.add('playing');
        window.scrollTo({ top: 0 });
        geoShowQuestion();
    } catch (err) {
        toast(errorText(err), 'error');
        refreshMini({ force: true }).catch(() => {});
    }
    Mini.busy = false;
}

document.addEventListener('app:ready', () => {
    const section = $('geo');
    if (!section) return;

    section.addEventListener('click', (e) => {
        const map = e.target.closest('#geo-map');
        const p = Geo.play;
        if (map && p && !p.locked) {
            const box = map.getBoundingClientRect();
            const [lat, lon] = geoLatLon((e.clientX - box.left) / box.width * GEO_MAP.w, (e.clientY - box.top) / box.height * GEO_MAP.h);
            p.placed = [Math.round(lat * 1000) / 1000, Math.round(lon * 1000) / 1000];
            $('geo-marks').innerHTML = geoPin(p.placed[0], p.placed[1], 'guess');
            const validate = $('geo-validate');
            validate.disabled = false;
            validate.textContent = 'Valider';
            MFX.tap();
            return;
        }
        if (e.target.closest('#geo-validate') && p && p.placed) { geoSubmit({ lat: p.placed[0], lon: p.placed[1] }); return; }
        const choice = e.target.closest('[data-geo-code]');
        if (choice && p) { choice.classList.add('picked'); geoSubmit({ code: choice.dataset.geoCode }); return; }
        if (e.target.closest('[data-geo-quit]')) {
            if (p && p.duelId && !confirm('Quitter le duel maintenant ?\n\nTu pourras le reprendre, mais la ville affichée sera perdue.')) return;
            geoQuit();
            return;
        }
        const mode = e.target.closest('[data-geo-mode]');
        if (mode) { Geo.mode = mode.dataset.geoMode; renderGeo(); return; }
        const level = e.target.closest('[data-geo-level]');
        if (level) { Geo.level = level.dataset.geoLevel; renderGeo(); return; }
        if (e.target.closest('[data-geo-solo]')) { geoStart(null); return; }
        if (e.target.closest('[data-geo-back]')) { Geo.end = null; renderGeo(); return; }
        const duel = e.target.closest('[data-geo-duel]');
        if (duel) { geoStart(Number(duel.dataset.geoDuel)); return; }
        const rematch = e.target.closest('[data-geo-rematch]');
        if (rematch) {
            miniPost('/api/mini/challenge', { kind: 'geo', userId: Number(rematch.dataset.geoRematch), mode: rematch.dataset.mode, level: rematch.dataset.level });
        }
    });
});
