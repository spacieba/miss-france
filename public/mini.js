/* ============================================================
   Mini-jeux en duel : Puissance 4 et Géo express
   Chacun peut défier n'importe quel autre joueur, sur place ou à distance.
   Ce fichier gère ce qui est commun (défis, invitations, bandeau, classement des duels)
   et l'écran du Puissance 4. L'écran de Géo express est dans geo.js.
   ============================================================ */

const Mini = {
    data: null, ready: false, busy: false,
    viewing: { p4: null, geo: null },   // la partie affichée, même une fois terminée
    playing: new Map(), invites: new Set(), sent: new Set(), cheered: new Set(),
    key: '', p4Game: null, p4Shown: 0
};
const MINI_NAMES = { p4: 'Puissance 4', geo: 'Géo express' };
const miniOn = () => Boolean(App.edition.mini) && !isLocked('p4');
const mPts = (n) => `${n} pt${n > 1 ? 's' : ''}`;
const mWins = (n) => `${n} victoire${n > 1 ? 's' : ''}`;
const miniGame = (kind) => {
    const games = (Mini.data && Mini.data.games) || [];
    return games.find(g => g.kind === kind && g.status === 'playing') || games.find(g => g.kind === kind && g.id === Mini.viewing[kind]) || null;
};
// « Sur la carte · Facile » pour un duel de Géo express
function geoLabel(mode, level) {
    const d = Mini.data || {};
    const m = (d.modes || []).find(x => x.key === mode);
    const l = (d.levels || []).find(x => x.key === level);
    return [m && m.label, l && l.label].filter(Boolean).join(' · ');
}
const miniOutcomeText = (h) => {
    const how = h.result === 'forfeit' ? ' par abandon' : h.result === 'timeout' ? ' au temps' : '';
    return h.outcome === 'win' ? `Victoire${how}` : h.outcome === 'loss' ? `Défaite${how}` : 'Match nul';
};

// ---------- Ce qui est commun aux deux jeux : défier, répondre, classement ----------

function miniLobbyHtml(kind, { hint = '' } = {}) {
    const d = Mini.data;
    const invitesIn = d.invitesIn.filter(i => i.kind === kind);
    const invitesOut = d.invitesOut.filter(i => i.kind === kind);
    const waiting = new Set(invitesOut.map(i => i.toId));
    const stats = d.stats[kind];
    const ranking = d.ranking[kind];
    const history = d.history.filter(h => h.kind === kind);
    let rank = 0;
    return `
        ${invitesIn.map(i => `<div class="mini-invite">
            <p class="kicker blue">On te défie</p>
            <p class="mini-invite-who"><em>${escapeHtml(i.from)}</em> te propose un duel${kind === 'geo' ? `<small>${escapeHtml(geoLabel(i.mode, i.level))}</small>` : ''}</p>
            <div class="mini-row">
                <button type="button" class="btn btn-blue" data-mini-accept="${i.id}" data-kind="${kind}">Accepter</button>
                <button type="button" class="btn btn-ghost" data-mini-decline="${i.id}">Refuser</button>
            </div></div>`).join('')}
        ${invitesOut.map(i => `<p class="banner blue mini-sent"><span>Défi envoyé à <strong>${escapeHtml(i.to)}</strong> : la partie démarre dès qu'il ou elle accepte.</span>
            <button type="button" class="btn-link" data-mini-cancel="${i.id}">Annuler</button></p>`).join('')}
        <h2 class="subhead">Défier <em>un joueur</em></h2>
        ${hint ? `<p class="hint">${hint}</p>` : ''}
        ${d.players.length ? `<ul class="rules mini-players">${d.players.map(p => `<li>
            <span>${escapeHtml(p.pseudo)}${p.away ? ' <span class="away-tag">à distance</span>' : ''}</span>
            ${waiting.has(p.id) ? '<span class="small muted">En attente…</span>' : `<button type="button" class="btn btn-sm btn-blue" data-mini-challenge="${p.id}" data-kind="${kind}">Défier</button>`}</li>`).join('')}</ul>`
        : '<p class="empty">Personne d\'autre n\'est encore inscrit.</p>'}
        <p class="hint" style="margin-top: 12px;">${stats.played ? `${mWins(stats.wins)} en ${stats.played} duel${stats.played > 1 ? 's' : ''} : ${mPts(stats.points)} au classement général. ` : ''}Chaque victoire rapporte ${mPts(d.points)}, dans la limite de ${d.cap} points pour ce jeu. Perdre ne coûte rien.</p>
        ${ranking.length ? `<h2 class="subhead">Le <em>classement</em> des duels</h2>
        <ol class="blind-rank-list">${ranking.map((x, i) => {
            if (i === 0 || x.wins !== ranking[i - 1].wins) rank = i + 1;
            return `<li class="${x.me ? 'me' : ''}"><span class="r">${rank}</span>
                <span class="n">${escapeHtml(x.pseudo)}${x.me ? ' <small>(toi)</small>' : ''} <small>· ${x.wins}/${x.played} duel${x.played > 1 ? 's' : ''}</small></span>
                <span class="p">${x.points}<small> pts</small></span></li>`;
        }).join('')}</ol>` : ''}
        ${history.length ? `<h2 class="subhead">Mes derniers <em>duels</em></h2>
        <ul class="rules">${history.map(h => `<li><span>Contre ${escapeHtml(h.opponent)}${kind === 'geo' ? ` <small class="muted">· ${escapeHtml(geoLabel(h.mode, h.level))}</small>` : ''}</span><strong>${miniOutcomeText(h)}</strong></li>`).join('')}</ul>` : ''}`;
}
const miniLobbyKey = (kind) => {
    const d = Mini.data;
    return JSON.stringify([d.invitesIn, d.invitesOut, d.players, d.stats[kind], d.ranking[kind], d.history.filter(h => h.kind === kind).map(h => h.id)]);
};

function updateMiniBanner() {
    const banner = $('mini-banner');
    if (!banner) return;
    const d = Mini.data;
    let item = null;
    if (d && d.enabled && miniOn()) {
        const invite = d.invitesIn.find(i => i.kind !== App.current);
        const p4 = d.games.find(g => g.kind === 'p4' && g.myTurn);
        const geo = d.games.find(g => g.kind === 'geo' && g.status === 'playing' && !(g.mine && g.mine.done));
        if (invite) item = { go: invite.kind, text: `${invite.from} te défie : ${MINI_NAMES[invite.kind]}`, label: 'Voir' };
        else if (p4 && App.current !== 'p4') item = { go: 'p4', text: `Puissance 4 : à toi de jouer contre ${p4.opponent}`, label: 'Jouer' };
        else if (geo && App.current !== 'geo') item = { go: 'geo', text: `Géo express : ton duel contre ${geo.opponent} t'attend`, label: 'Jouer' };
    }
    banner.hidden = !item;
    if (!item) return;
    banner.dataset.go = item.go;
    $('mini-banner-text').textContent = item.text;
    $('mini-banner-go').textContent = item.label;
}

async function refreshMini({ force = false } = {}) {
    const show = Mini.viewing[App.current];
    const d = await api(`/api/mini${show ? `?show=${show}` : ''}`);
    Mini.data = d;
    if (!d.enabled) return;
    // Un nouveau défi reçu
    for (const inv of d.invitesIn) {
        if (Mini.invites.has(inv.id)) continue;
        Mini.invites.add(inv.id);
        if (Mini.ready) { toast(`${inv.from} te défie : ${MINI_NAMES[inv.kind]} !`); MFX.ding(); }
    }
    const now = new Map(d.games.filter(g => g.status === 'playing').map(g => [g.id, g]));
    // Un de mes défis vient d'être accepté
    for (const g of now.values()) {
        if (Mini.ready && !Mini.playing.has(g.id) && Mini.sent.has(g.id)) { toast(`${g.opponent} relève le défi : ${MINI_NAMES[g.kind]} !`, 'success'); MFX.ding(); }
    }
    // Une partie vient de se terminer
    let ended = false;
    for (const [id, g] of Mini.playing) {
        if (now.has(id)) continue;
        const h = d.history.find(x => x.id === id);
        if (!h) continue;
        ended = true;
        if (App.current === g.kind) continue;   // l'écran du jeu l'annonce lui-même
        Mini.cheered.add(id);
        toast(`${MINI_NAMES[g.kind]} contre ${h.opponent} : ${miniOutcomeText(h).toLowerCase()}${h.outcome === 'win' ? ` (+${mPts(d.points)})` : ''}.`, h.outcome === 'win' ? 'success' : '');
        if (h.outcome === 'win') MFX.good(); else if (h.outcome === 'loss') MFX.bad();
    }
    if (ended) refreshScore().catch(() => {});
    Mini.playing = now;
    Mini.sent = new Set(d.invitesOut.map(i => i.id));
    Mini.ready = true;
    updateMiniBanner();
    if (App.current === 'p4') renderP4(force);
    if (App.current === 'geo' && typeof renderGeo === 'function') renderGeo(force);
}

// Fin de partie vue sur l'écran du jeu : un peu de fête (une seule fois)
function miniCheer(g) {
    if (Mini.cheered.has(g.id)) return;
    Mini.cheered.add(g.id);
    if (g.outcome === 'win') { MFX.fanfare(); confetti(70); } else if (g.outcome === 'loss') MFX.bad(); else MFX.ding();
}

async function miniPost(url, body, { quiet = false } = {}) {
    if (Mini.busy) return null;
    Mini.busy = true;
    try {
        const r = await api(url, { method: 'POST', body });
        if (r && r.message && !quiet) toast(r.message, 'success');
        return r || {};
    } catch (err) {
        toast(errorText(err), 'error');
        return null;
    } finally {
        Mini.busy = false;
        refreshMini({ force: true }).catch(() => {});
    }
}

// ---------- Puissance 4 ----------

function p4BoardHtml(g) {
    const cols = Array.from({ length: 7 }, () => []);
    g.moves.forEach((c, i) => cols[c].push({ p: ((i + g.first - 1) % 2) + 1, i }));
    const win = new Set((g.line || []).map(([c, r]) => `${c}:${r}`));
    const last = g.moves.length - 1;
    return `<div class="p4-board${g.myTurn ? ' my-turn' : ''}${g.status === 'done' ? ' over' : ''}" data-me="${g.me}">${cols.map((col, c) => `
        <button type="button" class="p4-col" data-p4-col="${c}" ${g.myTurn && col.length < 6 ? '' : 'disabled'} aria-label="Colonne ${c + 1}${col.length >= 6 ? ', pleine' : ''}">${[5, 4, 3, 2, 1, 0].map(r => {
        const cell = col[r];
        const cls = cell ? ` p${cell.p}${cell.i >= Mini.p4Shown ? ' drop' : ''}${cell.i === last ? ' last' : ''}${win.has(`${c}:${r}`) ? ' win' : ''}` : '';
        return `<span class="p4-cell${cls}" style="--fall: ${6 - r}"></span>`;
    }).join('')}</button>`).join('')}</div>`;
}

function p4GameHtml(g, d) {
    const other = 3 - g.me;
    const over = g.status === 'done';
    const name = escapeHtml(g.opponent);
    let status;
    if (!over) status = g.myTurn ? 'À toi de jouer : touche une colonne.' : `${name} réfléchit…`;
    else if (g.outcome === 'draw') status = 'La grille est pleine : match nul.';
    else if (g.result === 'forfeit') status = g.outcome === 'win' ? `${name} a abandonné.` : 'Tu as abandonné.';
    else if (g.result === 'timeout') status = g.outcome === 'win' ? `${name} n'a plus joué : la partie est pour toi.` : `Tu n'as plus joué : la partie est pour ${name}.`;
    else status = g.outcome === 'win' ? 'Quatre à la suite !' : `${name} en aligne quatre.`;
    const end = !over ? '' : `
        <div class="k-result big ${g.outcome === 'win' ? 'pq-current tt-current' : ''}">
            <p class="kicker">${g.outcome === 'win' ? 'Victoire' : g.outcome === 'loss' ? 'Défaite' : 'Match nul'}</p>
            <h3 class="k-winner">${g.outcome === 'win' ? `Tu bats ${name}` : g.outcome === 'loss' ? `${name} l'emporte` : 'Personne ne gagne'}</h3>
            <p class="small">${g.outcome === 'win' ? `+${mPts(d.points)} au classement général, dans la limite de ${d.cap} points.` : 'Rien de perdu : tu peux demander ta revanche.'}</p>
        </div>
        <div class="mini-row">
            <button type="button" class="btn btn-blue" data-mini-challenge="${g.opponentId}" data-kind="p4">Revanche</button>
            <button type="button" class="btn btn-ghost" data-mini-close="p4">Retour aux défis</button>
        </div>`;
    return `
        <div class="p4-players">
            <span class="p4-who${(over ? g.outcome !== 'loss' : g.turn === g.me) ? ' on' : ''}"><i class="p4-dot p${g.me}"></i>Toi</span>
            <span class="kicker">contre</span>
            <span class="p4-who${(over ? g.outcome !== 'win' : g.turn === other) ? ' on' : ''}">${name}<i class="p4-dot p${other}"></i></span>
        </div>
        <p class="p4-status${!over && g.myTurn ? ' mine' : ''}" aria-live="polite">${status}</p>
        ${p4BoardHtml(g)}
        ${end}
        ${over ? '' : `
        ${g.canClaim ? `<button type="button" class="btn btn-blue btn-block" data-mini-claim="${g.id}" style="margin-top: 16px;">${name} ne joue plus : prendre la victoire</button>` : ''}
        <p class="hint" style="margin-top: 14px;">Le premier qui aligne quatre jetons gagne : en ligne, en colonne ou en diagonale. Si l'adversaire ne joue plus pendant une minute et demie, tu peux réclamer la victoire.</p>
        <button type="button" class="btn-link" data-mini-forfeit="${g.id}">Abandonner la partie</button>`}`;
}

function renderP4(force = false) {
    const box = $('p4-body');
    const d = Mini.data;
    if (!box || !d) return;
    if (!d.enabled) { box.innerHTML = '<p class="empty">Pas de mini-jeux cette année.</p>'; return; }
    const g = miniGame('p4');
    $('p4-score').textContent = mPts(d.stats.p4.points);
    $('p4-kicker').textContent = !g ? 'Duel à deux' : g.status === 'done' ? 'Partie terminée' : g.myTurn ? 'À toi de jouer' : 'Partie en cours';
    const key = g ? JSON.stringify(['game', g.id, g.status, g.moves.length, g.canClaim]) : `lobby${miniLobbyKey('p4')}`;
    if (!force && key === Mini.key) return;
    Mini.key = key;
    if (!g) {
        Mini.viewing.p4 = null;
        box.innerHTML = `
            <div class="blind-wait"><p class="lede">Deux joueurs, une grille, chacun son tour. Défie qui tu veux : la partie se joue à distance, chacun sur son téléphone.</p></div>
            ${miniLobbyHtml('p4')}`;
        return;
    }
    if (Mini.p4Game !== g.id) { Mini.p4Game = g.id; Mini.p4Shown = g.moves.length; }
    Mini.viewing.p4 = g.id;
    if (g.moves.length > Mini.p4Shown && g.status !== 'done') MFX.tap();
    box.innerHTML = p4GameHtml(g, d);
    Mini.p4Shown = g.moves.length;
    if (g.status === 'done') miniCheer(g);
}

async function loadP4() {
    Mini.key = '';
    await refreshMini({ force: true });
}
App.loaders.p4 = loadP4;

document.addEventListener('app:ready', () => {
    if (!$('p4')) return;

    document.addEventListener('click', async (e) => {
        const col = e.target.closest('[data-p4-col]');
        if (col) {
            const g = miniGame('p4');
            if (!g || !g.myTurn || col.disabled || Mini.busy) return;
            Mini.busy = true;
            try {
                const r = await api('/api/mini/p4/move', { method: 'POST', body: { id: g.id, col: Number(col.dataset.p4Col) } });
                const at = Mini.data.games.findIndex(x => x.id === g.id);
                if (at >= 0 && r.game) Mini.data.games[at] = r.game;
                if (r.game && r.game.status === 'done') { Mini.playing.delete(g.id); refreshScore().catch(() => {}); }
                renderP4();
                updateMiniBanner();
            } catch (err) {
                toast(errorText(err), 'error');
                refreshMini({ force: true }).catch(() => {});
            }
            Mini.busy = false;
            return;
        }
        const challenge = e.target.closest('[data-mini-challenge]');
        if (challenge) {
            const kind = challenge.dataset.kind;
            const body = { kind, userId: Number(challenge.dataset.miniChallenge) };
            if (kind === 'geo' && typeof Geo !== 'undefined') { body.level = Geo.level; body.mode = Geo.mode; }
            await miniPost('/api/mini/challenge', body);
            return;
        }
        const accept = e.target.closest('[data-mini-accept]');
        if (accept) {
            const r = await miniPost('/api/mini/respond', { id: Number(accept.dataset.miniAccept), accept: true });
            if (r && App.current !== accept.dataset.kind) go(accept.dataset.kind);
            return;
        }
        const decline = e.target.closest('[data-mini-decline]');
        if (decline) { await miniPost('/api/mini/respond', { id: Number(decline.dataset.miniDecline), accept: false }); return; }
        const cancel = e.target.closest('[data-mini-cancel]');
        if (cancel) { await miniPost('/api/mini/cancel', { id: Number(cancel.dataset.miniCancel) }); return; }
        const claim = e.target.closest('[data-mini-claim]');
        if (claim) { await miniPost('/api/mini/claim', { id: Number(claim.dataset.miniClaim) }); return; }
        const forfeit = e.target.closest('[data-mini-forfeit]');
        if (forfeit) {
            if (!confirm('Abandonner ?\n\nTon adversaire gagne le duel.')) return;
            await miniPost('/api/mini/forfeit', { id: Number(forfeit.dataset.miniForfeit) });
            return;
        }
        const close = e.target.closest('[data-mini-close]');
        if (close) {
            Mini.viewing[close.dataset.miniClose] = null;
            Mini.key = '';
            refreshMini({ force: true }).catch(() => {});
        }
    });

    // Rafraîchissement : rapide pendant une partie, plus calme sur les écrans de défi, lent ailleurs (bandeau)
    let tick = 0;
    setInterval(() => {
        if (document.visibilityState !== 'visible' || !miniOn() || Mini.busy) return;
        tick++;
        const here = App.current === 'p4' || App.current === 'geo';
        const live = here && Mini.data && Mini.data.enabled && Mini.data.games.some(g => g.kind === App.current && g.status === 'playing');
        const waiting = here && Mini.data && Mini.data.enabled && (Mini.data.invitesOut.length || Mini.data.invitesIn.length);
        const every = live ? 1 : waiting ? 2 : here ? 4 : 8;   // × 1,5 s
        if (tick % every === 0) refreshMini().catch(() => {});
    }, 1500);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && miniOn()) refreshMini().catch(() => {}); });
    if (miniOn()) refreshMini().catch(() => {});
});
