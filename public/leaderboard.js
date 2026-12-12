/* ============================================================
   Le palmarès : classement général et par jeu
   ============================================================ */

// Trois classements (tout le monde, sur place, équipes), chacun en « toutes les épreuves » ou « pronostics seuls »
const Board = { group: null, tab: 'total', cultureMax: null };
const awayTag = (r) => {
    if (r.location === 'away') return ' <span class="away-tag">à distance</span>';
    const t = typeof teamInfo === 'function' ? teamInfo(r.team) : null;
    return t ? ` <span class="away-tag team-tag team-${t.key}">${escapeHtml(t.short || t.name)}</span>` : '';
};

// Duel des équipes. Toutes les épreuves : moyenne des joueurs + épreuves collectives.
// Pronostics seuls : moyenne des points de pronostics des joueurs.
function renderTeams(data, mode) {
    const pronos = mode === 'pronos';
    const teams = (data.teams || []).map(t => ({ ...t, score: pronos ? t.averagePronos : t.total }));
    if (!teams.length) return '<p class="empty">Pas d\'équipes cette année.</p>';
    const best = Math.max(...teams.map(t => t.score));
    const tied = teams.filter(t => t.score === best).length > 1;
    const lead = (t) => !tied && t.score === best && best > 0;
    const events = pronos ? [] : teams.flatMap(t => t.events.map(e => ({ ...e, team: t }))).sort((x, y) => x.id - y.id);
    return `
        <div class="team-duel">${teams.map(t => `
            <div class="team-col team-${t.key} ${lead(t) ? 'lead' : ''}">
                <span class="kicker">${lead(t) ? 'En tête' : data.myTeam === t.key ? 'Ton équipe' : '&nbsp;'}</span>
                <span class="team-name">${escapeHtml(t.short || t.name)}</span>
                <span class="team-total">${t.score}<small> pts</small></span>
                <span class="small">${pronos ? 'Moyenne des pronostics' : `Moyenne ${t.average} · Épreuves ${t.bonus > 0 ? '+' : ''}${t.bonus}`}</span>
                <span class="small muted">${t.size} joueur${t.size > 1 ? 's' : ''}${lead(t) && data.myTeam === t.key ? ' · ton équipe' : ''}</span>
            </div>`).join('')}
        </div>
        ${events.length ? `<h2 class="subhead">Les <em>épreuves</em></h2><ul class="rules">${events.map(e => `
            <li><span>${escapeHtml(e.label)} <span class="away-tag team-tag team-${e.team.key}">${escapeHtml(e.team.short || e.team.name)}</span></span><strong>${e.points > 0 ? '+' : ''}${e.points}</strong></li>`).join('')}</ul>` : ''}
        ${teams.map(t => {
            const members = [...t.members].sort((x, y) => (pronos ? y.pronos - x.pronos : y.points - x.points) || x.pseudo.localeCompare(y.pseudo));
            return `
            <h2 class="subhead">${escapeHtml(t.name)}</h2>
            ${members.length ? `<ol class="board">${members.map((m, i) => `
                <li class="board-row ${m.id === App.user.id ? 'me' : ''}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="name">${escapeHtml(m.pseudo)}</span><span class="pts">${pronos ? m.pronos : m.points} pts</span></li>`).join('')}</ol>` : '<p class="empty">Personne pour l\'instant.</p>'}`;
        }).join('')}
        <p class="hint" style="margin-top: 14px;">${pronos
            ? 'Score d\'équipe = moyenne des points de pronostics de ses joueurs.'
            : 'Score d\'équipe = moyenne des points de ses joueurs + points des épreuves collectives.'} Les équipes ne concernent que les joueurs sur place.</p>`;
}

// Rangs partagés pour les ex-æquo (1, 2, 2, 4…)
function withRanks(rows, value) {
    let rank = 0;
    return rows.map((r, i) => {
        if (i === 0 || value(r) !== value(rows[i - 1])) rank = i + 1;
        return { ...r, rank };
    });
}

function renderBoard(rows, { value, unit = 'pts', detail, isMe }) {
    if (!rows.length) return '<p class="empty">Personne au classement pour l\'instant.</p>';
    const ranked = withRanks(rows, value);
    const [first, ...rest] = ranked;
    const fmt = (v) => `${v}<small> ${unit}</small>`;
    return `
        <div class="leader">
            <span class="n">${String(first.rank).padStart(2, '0')}</span>
            <span class="who"><span class="kicker">En tête</span><span class="serif">${escapeHtml(first.pseudo)}${awayTag(first)}</span></span>
            <span class="pts">${fmt(value(first))}</span>
        </div>
        <ol class="board">
            ${rest.map(r => `
                <li class="board-row ${isMe(r) ? 'me' : ''}">
                    <span class="n">${String(r.rank).padStart(2, '0')}</span>
                    <span class="name">${escapeHtml(r.pseudo)}${awayTag(r)}${detail ? `<span class="detail">${escapeHtml(detail(r))}</span>` : ''}</span>
                    <span class="pts">${value(r)} ${unit}</span>
                </li>`).join('')}
        </ol>
        ${isMe(first) ? '<p class="hint" style="margin-top: 12px;">C\'est toi qui mènes la danse.</p>' : ''}`;
}

// Les quatre grands onglets : une communauté chacune, plus le classement « Général » de tout le monde mélangé
const GAME_LABEL = { total: 'Général', pronostics: 'Pronostics', culture: 'Culture G', costume: 'Costume', blind: 'Blind test', karaoke: 'Karaoké', pique: 'Ça pique', tortilla: 'Tortilla', mini: 'Mini-jeux' };
const ONSITE_GAMES = ['blind', 'karaoke', 'pique', 'tortilla'];
const GAME_ORDER = ['pronostics', 'culture', 'costume', 'blind', 'karaoke', 'pique', 'tortilla', 'mini'];

function boardGroups() {
    const list = (App.edition.communities || []).map(c => ({ key: c.key, name: c.name, games: c.games }));
    const all = GAME_ORDER.filter(g => list.some(c => c.games.includes(g)));
    return [...list, { key: 'general', name: 'Général', games: all }];
}

function boardTabs(group) {
    const away = typeof isAway === 'function' && isAway();
    const games = group.games.filter(g => !(away && ONSITE_GAMES.includes(g) && !(g === 'blind' && typeof blindRoom === 'function' && blindRoom())) && !(g === 'pique' && !App.edition.pique) && !(g === 'tortilla' && !App.edition.tortilla) && !(g === 'mini' && !App.edition.mini));
    return ['total', ...games];
}

function renderGroupTabs() {
    const groups = boardGroups();
    $('lb-groups').innerHTML = groups.map(g => `<button type="button" class="lb-tab ${g.key === Board.group ? 'active' : ''}" data-lb-group="${escapeHtml(g.key)}">${escapeHtml(g.name)}</button>`).join('');
    const group = groups.find(g => g.key === Board.group) || groups[groups.length - 1];
    const tabs = boardTabs(group);
    if (!tabs.includes(Board.tab)) Board.tab = 'total';
    $('lb-subtabs').innerHTML = tabs.map(t => `<button type="button" class="lb-tab lb-subtab ${t === Board.tab ? 'active' : ''}" data-lb="${t}" data-lb-sub="${t}">${GAME_LABEL[t]}</button>`).join('');
}

const fmtDetail = (m, games) => [
    games.includes('pronostics') ? `Pronos ${m.pronos}` : '',
    m.culture ? `Culture G ${m.culture.pts}` : '',
    m.costume ? `Costume ${m.costume.pts}` : '',
    games.includes('blind') ? `Blind test ${m.blind}` : '',
    games.includes('karaoke') ? `Karaoké ${m.karaoke}` : '',
    games.includes('pique') && App.edition.pique ? `Sauces ${m.pique}` : '',
    games.includes('tortilla') && App.edition.tortilla ? `Tortilla ${m.tortilla}` : '',
    ''
].filter(Boolean).join(' · ');

async function renderTab() {
    renderGroupTabs();
    const me = (id) => id === App.user.id;
    const box = $('lb-content');
    const t = Board.tab;
    const groups = boardGroups();
    const group = groups.find(g => g.key === Board.group) || groups[groups.length - 1];
    const isGeneral = group.key === 'general';
    const data = await api('/api/communities');
    const members = isGeneral ? data.general : ((data.communities.find(c => c.key === group.key) || {}).members || []);
    const names = new Set(members.map(m => m.pseudo));
    const inGroup = (r) => isGeneral || names.has(r.pseudo);
    const scope = isGeneral ? 'Tous les joueurs, toutes communautés mélangées.' : `Uniquement la communauté ${group.name}.`;
    const mine = members.findIndex(m => me(m.id));
    if (t === 'total') $('lb-kicker').textContent = mine >= 0 ? `Tu es ${ordinal(withRanks(members, m => m.total)[mine].rank)} sur ${members.length}` : 'Le classement';

    const local = (value, extra = {}) => renderBoard(
        [...members].sort((a, b) => value(b) - value(a) || a.pseudo.localeCompare(b.pseudo)),
        { value, isMe: r => me(r.id), ...extra });

    if (t === 'total') {
        box.innerHTML = local(m => m.total, { detail: m => fmtDetail(m, group.games) })
            + `<p class="hint" style="margin-top: 12px;">${scope} Toutes les épreuves de ${isGeneral ? 'chacun' : 'la communauté'} comptent.</p>`;
    } else if (t === 'pronostics') {
        box.innerHTML = local(m => m.pronos) + `<p class="hint" style="margin-top: 12px;">${scope} Points des pronostics uniquement.</p>`;
    } else if (t === 'culture') {
        const rows = members.filter(m => m.culture);
        if (Board.cultureMax == null) { const cg = await api('/api/culture-g/leaderboard').catch(() => []); Board.cultureMax = (cg[0] && cg[0].max_score) || ''; }
        box.innerHTML = renderBoard([...rows].sort((a, b) => b.culture.raw - a.culture.raw || a.pseudo.localeCompare(b.pseudo)), {
            value: r => r.culture.raw,
            unit: Board.cultureMax ? `/ ${Board.cultureMax}` : 'bonnes réponses',
            isMe: r => me(r.id),
            detail: r => (r.culture.pts ? `+${r.culture.pts} pts au classement` : '')
        }) + `<p class="hint" style="margin-top: 12px;">${scope} Score brut du questionnaire : les 3 premiers gagnent 15, 10 et 5 points.</p>`;
    } else if (t === 'costume') {
        const rows = members.filter(m => m.costume);
        box.innerHTML = renderBoard([...rows].sort((a, b) => b.costume.votes - a.costume.votes || a.pseudo.localeCompare(b.pseudo)), {
            value: r => r.costume.votes,
            unit: 'votes',
            isMe: r => me(r.id),
            detail: r => (r.costume.pts ? `+${r.costume.pts} pts au classement` : '')
        }) + `<p class="hint" style="margin-top: 12px;">${scope} Les 3 premiers gagnent 30, 20 et 10 points.</p>`;
    } else if (t === 'karaoke') {
        const d = await api('/api/karaoke');
        const rows = (d.ranking || []).map(x => ({ ...x, pseudo: x.name })).filter(inGroup);
        box.innerHTML = (rows.length ? renderBoard(rows, {
            value: r => r.best, unit: '/ 10', isMe: r => r.me,
            detail: r => [r.passes > 1 ? `${r.passes} passages` : '', r.awarded ? `+${r.awarded} pts au général` : ''].filter(Boolean).join(' · ')
        }) : '<p class="empty">Le classement du karaoké s\'affiche après le premier passage.</p>')
            + '<p class="hint" style="margin-top: 12px;">Chacun est classé sur sa meilleure note du public. Les 3 premiers gagnent 15, 10 et 5 points.</p>';
    } else if (t === 'pique') {
        const d = await api('/api/pique');
        const rows = (d.ranking || []).filter(inGroup);
        box.innerHTML = (rows.length ? renderBoard(rows, {
            value: r => r.points, isMe: r => r.me,
            detail: r => (r.level ? `${r.level} sauce${r.level > 1 ? 's' : ''} sur ${(d.peppers || []).length}` : 'Pas encore de sauce réussie')
        }) : '<p class="empty">Le classement des sauces s\'affiche après la première alerte.</p>')
            + '<p class="hint" style="margin-top: 12px;">Chaque sauce réussie rapporte ses points, directement au classement.</p>';
    } else if (t === 'mini') {
        const d = await api('/api/mini');
        const byName = new Map();
        for (const kind of ['p4', 'geo']) {
            for (const x of ((d.ranking || {})[kind] || [])) {
                const row = byName.get(x.pseudo) || { pseudo: x.pseudo, me: x.me, points: 0, p4: 0, geo: 0 };
                row.points += x.points; row[kind] = x.wins;
                byName.set(x.pseudo, row);
            }
        }
        const rows = [...byName.values()].filter(inGroup).sort((a, b) => b.points - a.points || (b.p4 + b.geo) - (a.p4 + a.geo) || a.pseudo.localeCompare(b.pseudo));
        box.innerHTML = (rows.length ? renderBoard(rows, {
            value: r => r.points, isMe: r => r.me,
            detail: r => `Puissance 4 : ${r.p4} victoire${r.p4 > 1 ? 's' : ''} · Géo express : ${r.geo} victoire${r.geo > 1 ? 's' : ''}`
        }) : '<p class="empty">Le classement des mini-jeux s\'affiche après le premier duel.</p>')
            + `<p class="hint" style="margin-top: 12px;">Classement à part : les mini-jeux ne comptent ni dans le classement des communautés ni dans le général.</p>`;
    } else if (t === 'tortilla') {
        const d = await api('/api/tortilla');
        const rows = (d.ranking || []).filter(inGroup);
        box.innerHTML = (rows.length ? renderBoard(rows, {
            value: r => r.points, isMe: r => r.me,
            detail: r => `${r.wins} duel${r.wins > 1 ? 's' : ''} gagné${r.wins > 1 ? 's' : ''} sur ${r.duels}`
        }) : '<p class="empty">Le classement des duels s\'affiche après le premier tirage au sort.</p>')
            + `<p class="hint" style="margin-top: 12px;">Chaque duel gagné rapporte ${d.points || 7} points, directement au classement.</p>`;
    } else if (t === 'blind') {
        const d = await api('/api/blind');
        const rows = (d.ranking || []).filter(inGroup);
        box.innerHTML = (rows.length ? renderBoard(rows, {
            value: r => r.points, isMe: r => r.me,
            detail: r => (r.awarded ? `+${r.awarded} pts au classement` : '')
        }) : '<p class="empty">Le classement du blind test s\'affiche après chaque chanson révélée.</p>')
            + '<p class="hint" style="margin-top: 12px;">1 point par bonne réponse, plus les bonus. Les 3 premiers gagnent 15, 10 et 5 points. L\'organisateur ne joue pas.</p>';
    }
}

async function loadLeaderboard() {
    const groups = boardGroups();
    if (!Board.group || !groups.some(g => g.key === Board.group)) Board.group = groups.some(g => g.key === App.user.community) ? App.user.community : 'general';
    await refreshScore();
    await renderTab();
}
App.loaders.leaderboard = loadLeaderboard;

document.addEventListener('app:ready', () => {
    $('lb-mode').hidden = true;
    const rerender = () => renderTab().catch(err => toast(errorText(err), 'error'));
    $('lb-groups').addEventListener('click', (e) => {
        const b = e.target.closest('[data-lb-group]');
        if (!b) return;
        Board.group = b.dataset.lbGroup;
        Board.tab = 'total';
        rerender();
    });
    $('lb-subtabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-lb-sub]');
        if (!b) return;
        Board.tab = b.dataset.lbSub;
        rerender();
    });
});
