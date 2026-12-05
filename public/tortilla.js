/* ============================================================
   Tortilla challenge : des duels tirés au sort (même mécanique que Ça pique)
   Deux personnes sur place sont tirées au sort. De l'eau plein la bouche, un chifoumi :
   le gagnant met une claque de tortilla à l'autre, qui ne doit pas rire. Celui qui rit
   (et recrache son eau) a perdu. L'admin désigne le vainqueur, qui marque les points.
   ============================================================ */

const Tortilla = { data: null, key: '', admin: null, adminKey: '', lastResolved: undefined, busy: false };

const tEl = (id) => document.getElementById(id);
const tortillaOn = () => Boolean(App.edition.tortilla) && !isAway() && !isLocked('tortilla');
const tPts = (n) => `${n} pt${n > 1 ? 's' : ''}`;
const tVersus = (d) => `${escapeHtml(d.a.pseudo)} <small>contre</small> ${escapeHtml(d.b.pseudo)}`;
const tOpponent = (d) => (d.a.me ? d.b.pseudo : d.a.pseudo);
const tWinner = (d) => (d.winner ? d[d.winner] : null);
const TORTILLA_RULES = [
    ['De l\'eau plein la bouche', 'Les deux duellistes prennent une grande gorgée, et la gardent.'],
    ['Chifoumi', 'Pierre, feuille, ciseaux. On rejoue en cas d\'égalité.'],
    ['La claque de tortilla', 'Le gagnant du chifoumi en met une à l\'autre, avec la tortilla.'],
    ['Interdit de rire', 'Le premier qui rit recrache son eau : il a perdu le duel. Sinon, on refait un chifoumi.']
];

// ---------- Annonce plein écran d'un duel ----------

const tSeen = () => { try { return Number(localStorage.getItem('mf-tortilla-seen')) || 0; } catch { return 0; } };
const tMarkSeen = (id) => { try { localStorage.setItem('mf-tortilla-seen', String(id)); } catch { /* ignoré */ } };

function closeTortillaAnnounce() {
    const el = document.querySelector('.tt-announce');
    if (!el) return;
    el.remove();
    if (!document.querySelector('.reveal, .modal')) document.body.style.overflow = '';
}

function announceTortilla(c) {
    closeTortillaAnnounce();
    const pts = Tortilla.data.points;
    const el = document.createElement('div');
    el.className = 'reveal pq-announce tt-announce';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Duel de tortilla');
    el.innerHTML = `
        <div class="reveal-inner">
            <div class="reveal-flash">
                <span class="live">Tortilla challenge</span>
                <button type="button" class="modal-close" data-close aria-label="Fermer">${CLOSE_ICON}</button>
            </div>
            <p class="kicker">Le tirage au sort a parlé</p>
            <h1 class="reveal-title">${c.me ? `Toi contre<br><em>${escapeHtml(tOpponent(c))}</em>` : `<em>${escapeHtml(c.a.pseudo)}</em><br>contre <em>${escapeHtml(c.b.pseudo)}</em>`}</h1>
            <div class="reveal-gain win">
                <span class="big">🫓</span>
                <span class="txt"><strong>De l'eau plein la bouche, chifoumi, claque de tortilla.</strong><br>Le premier qui rit a perdu.<br>+${tPts(pts)} pour le vainqueur.</span>
            </div>
            <p class="hint">${c.me ? 'Rejoins le salon : ton adversaire t\'attend.' : App.user.isAdmin ? 'À toi d\'arbitrer, puis de désigner le vainqueur sur la télécommande.' : 'Tous au salon : ça va éclabousser.'}</p>
            <button type="button" class="btn btn-block btn-between" data-open><span>${App.user.isAdmin ? 'Ouvrir la télécommande' : 'Voir le duel'}</span>${ARROW}</button>
        </div>`;
    el.querySelector('[data-close]').addEventListener('click', closeTortillaAnnounce);
    el.querySelector('[data-open]').addEventListener('click', () => { closeTortillaAnnounce(); go('tortilla'); });
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    el.querySelector('[data-open]').focus();
    if (c.me) MFX.fanfare(); else MFX.ding();
}

// ---------- Écran de tout le monde ----------

const tResultText = (h) => {
    const w = tWinner(h);
    return w ? `${escapeHtml(w.pseudo)} a gagné` : 'match nul';
};

function renderTortilla() {
    const d = Tortilla.data;
    const box = tEl('tortilla-body');
    if (!d || !d.enabled) { box.innerHTML = '<p class="empty">Pas de Tortilla challenge cette année.</p>'; return; }
    if (d.away) {
        tEl('tortilla-kicker').textContent = 'Sur place uniquement';
        box.innerHTML = `<div class="blind-wait"><h2 class="subhead">Le Tortilla challenge se joue <em>à ${escapeHtml(placeName())}</em></h2>
            <p class="hint">Les claques de tortilla se donnent dans le salon : impossible d'y participer à distance. Les pronostics, la Culture G et le concours de costumes, eux, sont ouverts à tout le monde.</p></div>`;
        return;
    }
    const c = d.current;
    const me = d.me;
    tEl('tortilla-kicker').textContent = c ? 'Duel en cours' : d.status === 'running' ? 'Soirée en cours' : d.status === 'paused' ? 'En pause' : 'En attente';
    tEl('tortilla-score').textContent = me ? tPts(me.points) : '–';

    let top;
    if (c) {
        top = `<div class="k-result big pq-current tt-current">
                <p class="kicker">${c.me ? 'C\'est ton tour' : 'Tirés au sort'}</p>
                <h3 class="k-winner">${tVersus(c)}</h3>
                <p class="small">+${tPts(d.points)} pour le vainqueur</p>
            </div>
            ${c.me ? `<p class="banner"><span>Rejoins le salon : tu affrontes <strong>${escapeHtml(tOpponent(c))}</strong>. Et surtout, ne ris pas.</span></p>` : ''}`;
    } else if (d.status === 'idle') {
        top = `<div class="blind-wait">
            <h2 class="subhead">Les duels n'ont pas encore <em>commencé</em></h2>
            <p class="hint">Dès que l'organisateur lance le jeu, l'appli tire deux personnes au sort de temps en temps, sans prévenir.</p></div>`;
    } else {
        top = `<div class="blind-wait">
            ${d.status === 'running' ? '<div class="blind-pulse pq-pulse tt-pulse" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>' : ''}
            <h2 class="subhead">${d.status === 'running' ? 'Le prochain duel peut tomber <em>à tout moment</em>' : 'Les duels sont <em>en pause</em>'}</h2>
            <p class="hint">${d.status === 'running' ? 'Personne ne sait quand, ni sur qui.' : 'L\'organisateur les relancera.'} Quand ça tombe, ça s'affiche ici en grand.</p></div>`;
    }
    if (!c && d.last) {
        const l = d.last;
        const w = tWinner(l);
        top += `<p class="banner ${w ? 'success' : ''}"><span>Dernier duel : ${w
            ? `<strong>${escapeHtml(w.pseudo)}</strong> a fait rire ${escapeHtml(l.winner === 'a' ? l.b.pseudo : l.a.pseudo)} : +${tPts(l.points)}`
            : `<strong>${escapeHtml(l.a.pseudo)}</strong> et <strong>${escapeHtml(l.b.pseudo)}</strong> se quittent sur un match nul`}.</span></p>`;
    }

    const rules = `
        <h2 class="subhead">La <em>règle</em> du jeu</h2>
        <ol class="pq-ladder">${TORTILLA_RULES.map((r, i) => `<li><span class="r">${i + 1}</span><span class="n">${escapeHtml(r[0])}<small>${escapeHtml(r[1])}</small></span></li>`).join('')}</ol>
        ${me ? `<p class="hint" style="margin-top: 12px;">${me.out ? 'Tu t\'es retiré(e) du tirage au sort.' : me.duels ? `${me.duels} duel${me.duels > 1 ? 's' : ''} joué${me.duels > 1 ? 's' : ''}, ${me.wins} gagné${me.wins > 1 ? 's' : ''}.` : 'Tu n\'as pas encore été tiré(e) au sort.'}</p>
        <button type="button" class="btn-link" data-tt-out="${me.out ? '0' : '1'}">${me.out ? 'Finalement je joue : me remettre dans le tirage au sort' : 'Je passe mon tour : me retirer du tirage au sort'}</button>` : ''}`;

    let rank = 0;
    const ranking = !d.ranking.length ? '' : `
        <h2 class="subhead">Le <em>classement</em> des duels</h2>
        <ol class="blind-rank-list">${d.ranking.map((x, i) => {
            if (i === 0 || x.points !== d.ranking[i - 1].points) rank = i + 1;
            return `<li class="${x.me ? 'me' : ''}"><span class="r">${rank}</span>
                <span class="n">${escapeHtml(x.pseudo)}${x.me ? ' <small>(toi)</small>' : ''} <small>· ${x.wins}/${x.duels} duel${x.duels > 1 ? 's' : ''}</small></span>
                <span class="p">${x.points}<small> pts</small></span></li>`;
        }).join('')}</ol>`;

    const history = !d.history.length ? '' : `
        <h2 class="subhead">Les <em>duels</em> de la soirée</h2>
        <ul class="rules">${d.history.map(h => `<li><span>${escapeHtml(h.a.pseudo)} contre ${escapeHtml(h.b.pseudo)}</span><strong>${tResultText(h)}</strong></li>`).join('')}</ul>`;

    box.innerHTML = top + rules + ranking + history
        + `<p class="hint" style="margin-top: 16px;">Chaque duel gagné rapporte ${tPts(d.points)} au classement général. Perdre ne coûte rien, à part un tee-shirt sec.</p>`;
}

async function refreshTortilla({ force = false } = {}) {
    const d = await api('/api/tortilla');
    Tortilla.data = d;
    if (!d.enabled || d.away) { if (App.current === 'tortilla') renderTortilla(); updateTortillaBanner(); return; }
    const key = JSON.stringify([d.status, d.current && d.current.id, d.last && [d.last.id, d.last.status, d.last.winner], d.me, d.ranking.length, d.history.length]);
    if (App.current === 'tortilla' && (force || key !== Tortilla.key)) { Tortilla.key = key; renderTortilla(); }

    // Nouveau duel : annonce plein écran (une seule fois par téléphone)
    if (d.current && d.current.id !== tSeen()) {
        tMarkSeen(d.current.id);
        announceTortilla(d.current);
    }
    if (!d.current) closeTortillaAnnounce();
    // Un duel vient d'être arbitré
    const resolved = d.last ? `${d.last.id}:${d.last.status}:${d.last.winner}` : null;
    if (Tortilla.lastResolved !== undefined && resolved && resolved !== Tortilla.lastResolved) {
        const l = d.last;
        const w = tWinner(l);
        if (!w) toast(`${l.a.pseudo} contre ${l.b.pseudo} : match nul.`);
        else if (w.me) { toast(`Duel gagné : +${tPts(l.points)} !`, 'success'); MFX.fanfare(); confetti(70); }
        else if (l.me) { toast(`Tu as ri : ${w.pseudo} gagne le duel.`); MFX.bad(); }
        else { toast(`${w.pseudo} gagne le duel de tortilla !`, 'success'); MFX.good(); }
        refreshScore().catch(() => {});
    }
    Tortilla.lastResolved = resolved;
    updateTortillaBanner();
}

// Bandeau « duel en cours » sur les autres rubriques
function updateTortillaBanner() {
    const banner = tEl('tortilla-banner');
    if (!banner) return;
    const c = Tortilla.data && Tortilla.data.current;
    banner.hidden = !c || App.current === 'tortilla' || !tortillaOn();
    if (c) tEl('tortilla-banner-text').textContent = c.me ? `Tortilla : c'est ton tour, contre ${tOpponent(c)}` : `Tortilla : ${c.a.pseudo} contre ${c.b.pseudo}`;
}

// ---------- Télécommande (admin) ----------

function tortillaNextText(a) {
    if (a.status !== 'running' || a.pending) return '';
    if (!a.nextAt) return 'Prochain duel : en attente';
    const left = a.nextAt - a.now;
    if (left <= 0) return 'Prochain duel : imminent';
    return left < 60000 ? 'Prochain duel dans moins d\'une minute' : `Prochain duel dans environ ${Math.round(left / 60000)} min (toi seul le vois)`;
}

function renderTortillaRemote() {
    const box = tEl('tortilla-remote');
    const a = Tortilla.admin;
    if (!box || !a || !a.enabled) return;
    const btn = (action, label, cls = 'btn-blue', extra = '') => `<button type="button" class="btn ${cls} btn-block btn-between" data-tt-act="${action}" ${extra}><span>${label}</span>${ARROW}</button>`;
    const status = a.pending ? statusTag('Duel en cours', 'wait') : a.status === 'running' ? statusTag('Duels en cours', 'ok') : a.status === 'paused' ? statusTag('En pause', 'wait') : statusTag('Pas démarré', '');
    const playing = a.players.filter(p => !p.out).length;
    let body;
    if (a.pending) {
        const p = a.pending;
        body = `
            <p class="blind-admin-song"><span class="serif">${escapeHtml(p.a)} contre ${escapeHtml(p.b)}</span><span class="small muted">Qui a gagné le duel ? Celui qui n'a pas ri marque ${tPts(a.points)}.</span></p>
            ${btn('win', `${escapeHtml(p.a)} a gagné`, 'btn-blue', `data-tt-id="${p.id}" data-tt-winner="a"`)}
            <div style="height: 10px;"></div>
            ${btn('win', `${escapeHtml(p.b)} a gagné`, 'btn-blue', `data-tt-id="${p.id}" data-tt-winner="b"`)}
            <div style="height: 10px;"></div>
            ${btn('tie', 'Match nul : personne ne marque', 'btn-ghost', `data-tt-id="${p.id}"`)}
            <button type="button" class="btn-link" data-tt-act="skip" data-tt-id="${p.id}" style="margin-top: 12px; display: block;">Quelqu'un n'est pas là : tirer un autre duel</button>`;
    } else if (a.status === 'idle') {
        body = `
            <p class="hint">Démarre quand tu veux. Ensuite l'appli tire deux personnes au sort toute seule, toutes les ${a.min} à ${a.max} minutes après chaque duel, parmi les ${playing} joueur${playing > 1 ? 's' : ''} sur place. Les deux duellistes et tous les autres sont prévenus.</p>
            ${btn('start', 'Démarrer les duels')}`;
    } else {
        body = `
            <p class="kicker admin-blind-count" id="tt-next">${tortillaNextText(a)}</p>
            ${a.status === 'paused' ? `${btn('resume', 'Reprendre les duels')}<div style="height: 10px;"></div>` : ''}
            ${btn('draw', 'Tirer un duel maintenant', a.status === 'paused' ? 'btn-ghost' : 'btn-blue')}
            ${a.status === 'running' ? '<button type="button" class="btn btn-ghost btn-sm" data-tt-act="pause" style="margin-top: 12px;">Mettre les duels en pause</button>' : ''}`;
    }
    const undo = !a.pending && a.last ? `<button type="button" class="btn-link" data-tt-act="undo" style="margin-top: 12px; display: block;">Erreur ? Annuler le dernier résultat (${escapeHtml(a.last.a)} contre ${escapeHtml(a.last.b)} : ${a.last.winner ? `${escapeHtml(a.last.winner)} gagne` : 'match nul'})</button>` : '';
    box.innerHTML = `
        ${status}
        <h3>La <em>télécommande</em></h3>
        ${body}${undo}
        <details class="duel-past pq-details"><summary><span class="serif">Le rythme des duels</span><span class="small muted">Un duel ${a.min} à ${a.max} min après le précédent</span></summary>
            <div class="pq-rhythm">
                <label>Entre <input type="number" class="input" id="tt-min" min="1" max="180" inputmode="numeric" value="${a.min}"></label>
                <label>et <input type="number" class="input" id="tt-max" min="1" max="180" inputmode="numeric" value="${a.max}"> minutes</label>
                <button type="button" class="btn btn-sm" data-tt-act="interval">Enregistrer</button>
            </div>
        </details>
        <details class="duel-past pq-details"><summary><span class="serif">Les joueurs</span><span class="small muted">${playing} dans le tirage · ${a.players.length} sur place</span></summary>
            <ul class="rules">${a.players.map(p => `<li><span>${escapeHtml(p.pseudo)} <small class="muted">· ${p.wins}/${p.duels} duel${p.duels > 1 ? 's' : ''} · ${tPts(p.points)}${p.out ? ' · retiré' : ''}</small></span>
                <button type="button" class="btn-link" data-tt-act="out" data-tt-user="${p.id}" data-tt-out="${p.out ? '0' : '1'}">${p.out ? 'Remettre' : 'Retirer'}</button></li>`).join('') || '<li><span>Aucun joueur sur place pour l\'instant.</span></li>'}</ul>
            ${a.status !== 'idle' || a.last ? '<button type="button" class="btn btn-ghost btn-sm" data-tt-act="reset" style="margin-top: 12px;">Remettre le Tortilla challenge à zéro</button>' : ''}
        </details>`;
}

async function refreshTortillaAdmin({ force = false } = {}) {
    if (!App.user.isAdmin) return;
    const a = await api('/api/admin/tortilla');
    Tortilla.admin = a;
    if (!a.enabled) return;
    const key = JSON.stringify([a.status, a.pending && a.pending.id, a.last && [a.last.id, a.last.status, a.last.winner], a.min, a.max, a.players.map(p => [p.id, p.duels, p.wins, p.out])]);
    if (force || key !== Tortilla.adminKey) { Tortilla.adminKey = key; renderTortillaRemote(); return; }
    const next = tEl('tt-next');
    if (next) next.textContent = tortillaNextText(a);
}

function loadTortilla() {
    const admin = App.user.isAdmin;
    tEl('tortilla-remote').hidden = !admin;
    tEl('tortilla-players-view').hidden = !admin;
    if (admin) refreshTortillaAdmin({ force: true }).catch(err => toast(errorText(err), 'error'));
    return refreshTortilla({ force: true });
}
App.loaders.tortilla = loadTortilla;

const TORTILLA_CONFIRM = {
    start: 'Démarrer les duels ?\n\nÀ partir de maintenant, l\'appli tire deux personnes au sort toute seule, de temps en temps.',
    skip: 'Annuler ce duel et en tirer un autre ?',
    reset: 'Remettre le Tortilla challenge à zéro ?\n\nTous les duels et leurs points sont effacés, et le jeu devra être redémarré.'
};

document.addEventListener('app:ready', () => {
    const section = tEl('tortilla');
    if (!section) return;
    const adminBlock = tEl('admin-tortilla');
    if (adminBlock) adminBlock.hidden = !App.edition.tortilla;

    section.addEventListener('click', async (e) => {
        const out = e.target.closest('[data-tt-out]:not([data-tt-act])');
        if (out) {
            const leaving = out.dataset.ttOut === '1';
            if (leaving && !confirm('Te retirer du tirage au sort ?\n\nTu ne seras plus tiré(e) pour un duel de tortilla. Tu pourras revenir quand tu veux.')) return;
            try { await api('/api/tortilla/out', { method: 'POST', body: { out: leaving } }); await refreshTortilla({ force: true }); }
            catch (err) { toast(errorText(err), 'error'); }
            return;
        }
        const act = e.target.closest('[data-tt-act]');
        if (!act || act.disabled || Tortilla.busy) return;
        const action = act.dataset.ttAct;
        if (TORTILLA_CONFIRM[action] && !confirm(TORTILLA_CONFIRM[action])) return;
        const body = { action };
        if (act.dataset.ttId) body.id = Number(act.dataset.ttId);
        if (act.dataset.ttWinner) body.winner = act.dataset.ttWinner;
        if (action === 'interval') { body.min = Number(tEl('tt-min').value); body.max = Number(tEl('tt-max').value); }
        if (action === 'out') { body.userId = Number(act.dataset.ttUser); body.out = act.dataset.ttOut === '1'; }
        Tortilla.busy = true; act.disabled = true;
        try {
            const a = await api('/api/admin/tortilla', { method: 'POST', body });
            const openDetails = [...section.querySelectorAll('.pq-details')].map(x => x.open);
            Tortilla.adminKey = ''; await refreshTortillaAdmin({ force: true });
            if (action === 'interval' || action === 'out') section.querySelectorAll('.pq-details').forEach((x, i) => { x.open = Boolean(openDetails[i]); });
            if (a.message) toast(a.message, 'success');
            await refreshTortilla({ force: true });
        } catch (err) {
            toast(errorText(err), 'error');
            refreshTortillaAdmin({ force: true }).catch(() => {});
        }
        Tortilla.busy = false; act.disabled = false;
    });

    // Rafraîchissement : toutes les 5 s sur la rubrique, toutes les 10 s ailleurs (annonce et bandeau)
    let tick = 0;
    setInterval(() => {
        if (document.visibilityState !== 'visible' || !tortillaOn()) return;
        tick++;
        if (App.current === 'tortilla') {
            refreshTortilla().catch(() => {});
            if (App.user.isAdmin) refreshTortillaAdmin().catch(() => {});
        } else if (tick % 2 === 1) refreshTortilla().catch(() => {});
    }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && tortillaOn()) refreshTortilla().catch(() => {}); });
    if (tortillaOn()) refreshTortilla().catch(() => {});
});
