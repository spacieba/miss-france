/* ============================================================
   Miss Karaoké : le public note
   L'admin ouvre un passage (un chanteur en solo, deux en duel) ; chaque personne présente vote
   sur son téléphone, une note de 1 à 10 en solo, son préféré en duel ; l'admin clôture et le
   résultat s'affiche partout. La meilleure note de chacun fait le classement du karaoké.
   ============================================================ */

const Karaoke = { data: null, key: '', admin: null, adminKey: '', mode: 'solo', sending: false, lastRound: undefined, lastClosed: undefined };

const kEl = (id) => document.getElementById(id);
const kMark = (m) => (m === null || m === undefined ? '–' : String(m).replace('.', ','));
const kNames = (r) => r.singers.map(s => s.name).join(r.mode === 'duel' ? ' vs ' : '');

// ---------- Résultat d'un passage ----------

function karaokeResultHtml(r, { big = false, admin = false } = {}) {
    const res = r.result || { n: 0, marks: [], winner: -1 };
    const votes = `${res.n} vote${res.n > 1 ? 's' : ''}`;
    let body;
    if (r.mode === 'solo') {
        body = `
            <p class="kicker">Passage en solo${r.song ? ` · ${escapeHtml(r.song)}` : ''}</p>
            <h3 class="k-winner">${escapeHtml(r.singers[0].name)}</h3>
            <p class="k-mark">${kMark(res.marks[0])}<small> / 10</small></p>
            <p class="small">${res.n ? `Moyenne de ${votes}` : 'Personne n\'a voté'}</p>`;
    } else {
        const w = res.winner >= 0 ? r.singers[res.winner] : null;
        const bar = (i) => `
            <div class="k-side ${res.winner === i ? 'win' : ''}">
                <span class="k-side-name">${escapeHtml(r.singers[i].name)}</span>
                <span class="k-side-count">${res.counts ? res.counts[i] : 0} voix</span>
                <div class="duel-bar"><i style="width:${res.n ? Math.round(100 * res.counts[i] / res.n) : 0}%"></i></div>
            </div>`;
        body = `
            <p class="kicker">${w ? 'Le vainqueur du duel' : 'Duel'}${r.song ? ` · ${escapeHtml(r.song)}` : ''}</p>
            <h3 class="k-winner">${w ? escapeHtml(w.name) : res.n ? 'Égalité' : 'Pas de vote'}</h3>
            <div class="k-sides">${bar(0)}${bar(1)}</div>
            <p class="small">${votes}</p>`;
    }
    return `<div class="k-result ${big ? 'big' : ''}">${body}</div>
        ${admin ? `<button type="button" class="btn btn-ghost btn-sm" data-k-delete="${r.id}">Supprimer ce passage</button>` : ''}`;
}

// ---------- Écran de tout le monde ----------

function renderKaraoke() {
    const d = Karaoke.data;
    const box = kEl('karaoke-body');
    if (d.away) {
        kEl('karaoke-kicker').textContent = 'Sur place uniquement';
        box.innerHTML = `<div class="blind-wait"><h2 class="subhead">Miss Karaoké se joue <em>à ${escapeHtml(placeName())}</em></h2>
            <p class="hint">On chante et on vote dans le salon : impossible d'y participer à distance. Les pronostics, le quiz, la Culture G et le concours de costumes, eux, sont ouverts à tout le monde.</p></div>`;
        return;
    }
    const r = d.round;
    kEl('karaoke-kicker').textContent = r ? 'Vote en cours' : d.history.length ? `${d.history.length} passage${d.history.length > 1 ? 's' : ''}` : 'En attente';
    let top = '';
    if (r) {
        const title = r.mode === 'solo'
            ? `Quelle note pour <em>${escapeHtml(r.singers[0].name)}</em> ?`
            : `<em>${escapeHtml(r.singers[0].name)}</em> ou <em>${escapeHtml(r.singers[1].name)}</em> ?`;
        let vote;
        if (r.isSinger) vote = '<p class="banner">C\'est toi qui chantes : les autres votent. Fais-leur plaisir !</p>';
        else if (!r.canVote) vote = `<p class="hint">Le vote est réservé aux personnes présentes à ${escapeHtml(placeName())}. Le résultat s'affichera ici.</p>`;
        else if (r.mode === 'solo') {
            vote = `<div class="k-grid" role="group" aria-label="Note sur 10">${Array.from({ length: 10 }, (_, i) => i + 1).map(v =>
                `<button type="button" class="k-note ${r.myVote === v ? 'picked' : ''}" data-k-vote="${v}" aria-pressed="${r.myVote === v}">${v}</button>`).join('')}</div>`;
        } else {
            vote = `<div class="k-duel">${r.singers.map((s, i) =>
                `<button type="button" class="k-choice ${r.myVote === i ? 'picked' : ''}" data-k-vote="${i}" aria-pressed="${r.myVote === i}"><span class="serif">${escapeHtml(s.name)}</span></button>`).join('')}</div>`;
        }
        const status = r.isSinger || !r.canVote ? '' : r.myVote === null
            ? '<p class="hint k-status">Écoute, puis touche ton vote. Il reste secret jusqu\'à la clôture.</p>'
            : '<p class="hint k-status ok">Vote enregistré. Tu peux encore changer d\'avis jusqu\'à la clôture.</p>';
        top = `<div class="k-live">
            <p class="kicker blue">${r.mode === 'solo' ? 'Solo' : 'Duel'}${r.song ? ` · ${escapeHtml(r.song)}` : ''}</p>
            <h2 class="q-text k-question">${title}</h2>${vote}${status}</div>`;
    } else if (!d.history.length) {
        top = `<div class="blind-wait">
            <div class="blind-pulse" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
            <h2 class="subhead">Personne n'a encore <em>chanté</em></h2>
            <p class="hint">Dès qu'un chanteur prend le micro, le vote s'affiche ici tout seul.</p>
            <ul class="rules">
                <li><span>En solo : chacun donne une note</span><strong>1 à 10</strong></li>
                <li><span>En duel : chacun choisit son préféré</span><strong>1 voix</strong></li>
                <li><span>Les 3 meilleures notes, au classement général</span><strong>${(d.awards || []).join(' · ')}</strong></li>
            </ul></div>`;
    } else {
        top = `<p class="kicker">Le dernier passage</p>${karaokeResultHtml(d.history[0], { big: true })}`;
    }

    let rank = 0;
    const ranking = !d.ranking.length ? '' : `
        <h2 class="subhead">Le <em>classement</em> du karaoké</h2>
        <ol class="blind-rank-list">${d.ranking.map((x, i) => {
            if (i === 0 || x.best !== d.ranking[i - 1].best) rank = i + 1;
            return `<li class="${x.me ? 'me' : ''}"><span class="r">${rank}</span>
                <span class="n">${escapeHtml(x.name)}${x.me ? ' <small>(toi)</small>' : ''}${x.passes > 1 ? ` <small>· ${x.passes} passages</small>` : ''}</span>
                <span class="p">${kMark(x.best)}<small> / 10${x.awarded ? ` · +${x.awarded} pts` : ''}</small></span></li>`;
        }).join('')}</ol>
        <p class="hint" style="margin-top: 10px;">Chacun est classé sur sa meilleure note. En duel, la note vaut 10 × la part des voix obtenues. Les trois premiers gagnent ${(d.awards || []).join(', ')} points au classement général.</p>`;

    const past = d.history.slice(r ? 0 : 1);
    const history = !past.length ? '' : `
        <h2 class="subhead">Les <em>passages</em>${r ? '' : ' précédents'}</h2>
        ${past.map(h => `<details class="duel-past"><summary><span class="serif">${escapeHtml(kNames(h))}</span>
            <span class="small muted">${h.mode === 'solo' ? `${kMark(h.result.marks[0])} / 10` : h.result.winner >= 0 ? `${escapeHtml(h.singers[h.result.winner].name)} l'emporte` : 'Égalité'}${h.song ? ` · ${escapeHtml(h.song)}` : ''} · ${h.result.n} vote${h.result.n > 1 ? 's' : ''}</span></summary>
            ${karaokeResultHtml(h, { admin: App.user.isAdmin })}</details>`).join('')}`;

    const adminTools = App.user.isAdmin && d.history.length ? `
        <div class="admin-block" style="margin-top: 26px;">
            <h3>Le <em>nettoyage</em></h3>
            <p class="hint">Après tes essais, tu peux tout effacer d'un coup. Les points du karaoké sont recalculés.</p>
            ${!r && d.history.length ? `<button type="button" class="btn btn-ghost btn-sm" data-k-delete="${d.history[0].id}">Supprimer le dernier passage</button>` : ''}
            <button type="button" class="btn btn-danger btn-block" id="k-clear-all" style="margin-top: 10px;">Tout effacer (${d.history.length})</button>
        </div>` : '';

    box.innerHTML = top + ranking + history + adminTools;
}

async function refreshKaraoke({ force = false } = {}) {
    const d = await api('/api/karaoke');
    const key = JSON.stringify([d.round && [d.round.id, d.round.myVote], d.history.length, d.history[0] && d.history[0].id, d.ranking.map(x => [x.best, x.awarded])]);
    const roundId = d.round ? d.round.id : null;
    const closedId = d.history[0] ? d.history[0].id : null;
    Karaoke.data = d;
    if (App.current === 'karaoke' && (force || key !== Karaoke.key)) { Karaoke.key = key; renderKaraoke(); }
    // Sons : un nouveau vote s'ouvre, un résultat tombe
    if (Karaoke.lastRound !== undefined) {
        if (roundId && roundId !== Karaoke.lastRound) { MFX.ding(); if (App.current === 'karaoke') window.scrollTo({ top: 0, behavior: 'smooth' }); }
        if (closedId && closedId !== Karaoke.lastClosed && App.current === 'karaoke') { MFX.fanfare(); confetti(60); refreshScore().catch(() => {}); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    }
    Karaoke.lastRound = roundId; Karaoke.lastClosed = closedId;
    updateKaraokeBanner();
}

// Bandeau « vote en cours » sur les autres rubriques
function updateKaraokeBanner() {
    const banner = kEl('karaoke-banner');
    if (!banner) return;
    const r = Karaoke.data && Karaoke.data.round;
    banner.hidden = !r || App.current === 'karaoke' || (typeof isLocked === 'function' && isLocked('karaoke'));
    if (r) kEl('karaoke-banner-text').textContent = `Miss Karaoké : ${r.mode === 'solo' ? r.singers[0].name : `${r.singers[0].name} vs ${r.singers[1].name}`}`;
}

// ---------- Télécommande (admin) ----------

function singerPickerHtml(i, players) {
    return `
        <div class="k-pick">
            <select class="input" id="k-singer-${i}" aria-label="Chanteur ${i + 1}">
                <option value="">${players.length ? 'Choisir dans la liste' : 'Aucun joueur sur place'}</option>
                ${players.map(p => `<option value="${p.id}">${escapeHtml(p.pseudo)}</option>`).join('')}
            </select>
            <input type="text" class="input" id="k-name-${i}" maxlength="24" placeholder="ou taper un prénom" autocomplete="off" aria-label="Prénom du chanteur ${i + 1}">
        </div>`;
}

function renderKaraokeRemote() {
    const box = kEl('karaoke-remote');
    const a = Karaoke.admin;
    if (!box || !a) return;
    const r = a.round;
    if (r) {
        box.innerHTML = `
            ${statusTag('Vote en cours', 'wait')}
            <h3>La <em>télécommande</em></h3>
            <p class="blind-admin-song"><span class="serif">${escapeHtml(kNames(r))}</span><span>${r.mode === 'solo' ? 'Solo · note de 1 à 10' : 'Duel · chacun choisit son préféré'}${r.song ? ` · ${escapeHtml(r.song)}` : ''}</span></p>
            <p class="kicker admin-blind-count" id="k-count">${r.votes} vote${r.votes > 1 ? 's' : ''} sur ${r.voters} personne${r.voters > 1 ? 's' : ''}</p>
            <button type="button" class="btn btn-blue btn-block btn-between" data-k-act="close"><span>Clôturer et révéler</span>${ARROW}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-k-act="cancel" style="margin-top: 12px;">Annuler ce passage</button>`;
        return;
    }
    const duel = Karaoke.mode === 'duel';
    box.innerHTML = `
        ${statusTag('Prêt', 'ok')}
        <h3>La <em>télécommande</em></h3>
        <div class="duel-modes" role="group" aria-label="Formule">
            <button type="button" class="chip ${duel ? '' : 'active'}" data-k-mode="solo">Solo · note sur 10</button>
            <button type="button" class="chip ${duel ? 'active' : ''}" data-k-mode="duel">Duel · un vainqueur</button>
        </div>
        <p class="kicker">${duel ? 'Les deux chanteurs' : 'Le chanteur'}</p>
        ${singerPickerHtml(0, a.players)}${duel ? singerPickerHtml(1, a.players) : ''}
        <input type="text" class="input" id="k-song" maxlength="60" placeholder="Chanson (facultatif)" autocomplete="off" style="width: 100%; margin-top: 8px;">
        <button type="button" class="btn btn-blue btn-block btn-between" data-k-act="open" style="margin-top: 12px;"><span>Ouvrir les votes</span>${ARROW}</button>`;
}

async function refreshKaraokeAdmin({ force = false } = {}) {
    if (!App.user.isAdmin) return;
    const a = await api('/api/admin/karaoke');
    const key = JSON.stringify([a.round && a.round.id, Karaoke.mode, a.players.map(p => p.id)]);
    Karaoke.admin = a;
    // Pendant un vote, seul le compteur bouge : on ne redessine pas (pour ne pas perdre une saisie)
    if (force || key !== Karaoke.adminKey) { Karaoke.adminKey = key; renderKaraokeRemote(); return; }
    const count = kEl('k-count');
    if (count && a.round) count.textContent = `${a.round.votes} vote${a.round.votes > 1 ? 's' : ''} sur ${a.round.voters} personne${a.round.voters > 1 ? 's' : ''}`;
}

function loadKaraoke() {
    const admin = App.user.isAdmin;
    kEl('karaoke-remote').hidden = !admin;
    kEl('karaoke-players-view').hidden = !admin;
    if (admin) refreshKaraokeAdmin({ force: true }).catch(err => toast(err.message, 'error'));
    return refreshKaraoke({ force: true });
}
App.loaders.karaoke = loadKaraoke;

document.addEventListener('app:ready', () => {
    const section = kEl('karaoke');
    if (!section) return;
    section.addEventListener('click', async (e) => {
        // Vote
        const v = e.target.closest('[data-k-vote]');
        if (v) {
            const r = Karaoke.data && Karaoke.data.round;
            if (!r || Karaoke.sending) return;
            Karaoke.sending = true; MFX.tap();
            try { await api('/api/karaoke/vote', { method: 'POST', body: { roundId: r.id, value: Number(v.dataset.kVote) } }); }
            catch (err) { toast(err.message, 'error'); }
            Karaoke.sending = false;
            return refreshKaraoke({ force: true }).catch(() => {});
        }
        // Télécommande
        const mode = e.target.closest('[data-k-mode]');
        if (mode) { Karaoke.mode = mode.dataset.kMode; Karaoke.adminKey = ''; return renderKaraokeRemote(); }
        const act = e.target.closest('[data-k-act]');
        if (act && !act.disabled) {
            const action = act.dataset.kAct;
            let body;
            if (action === 'open') {
                const singers = (Karaoke.mode === 'duel' ? [0, 1] : [0]).map(i => {
                    const id = kEl(`k-singer-${i}`).value, name = kEl(`k-name-${i}`).value.trim();
                    return name ? { name } : id ? { id: Number(id) } : null;
                });
                if (singers.some(x => !x)) return toast(Karaoke.mode === 'duel' ? 'Choisis les deux chanteurs.' : 'Choisis le chanteur.', 'error');
                body = { mode: Karaoke.mode, singers, song: kEl('k-song').value };
            }
            if (action === 'cancel' && !confirm('Annuler ce passage ?\n\nLes votes déjà donnés sont jetés.')) return;
            act.disabled = true;
            try {
                Karaoke.admin = await api(`/api/admin/karaoke/${action}`, { method: 'POST', body: body || {} });
                Karaoke.adminKey = ''; renderKaraokeRemote();
                await refreshKaraoke({ force: true });
            } catch (err) { toast(err.message, 'error'); act.disabled = false; refreshKaraokeAdmin({ force: true }).catch(() => {}); }
            return;
        }
        // Nettoyage
        const del = e.target.closest('[data-k-delete]');
        if (del) {
            if (!confirm('Supprimer ce passage ?\n\nLes points du karaoké seront recalculés.')) return;
            try { const data = await api(`/api/admin/karaoke/${del.dataset.kDelete}`, { method: 'DELETE' }); toast(data.message, 'success'); await refreshKaraoke({ force: true }); refreshScore().catch(() => {}); }
            catch (err) { toast(err.message, 'error'); }
            return;
        }
        if (e.target.closest('#k-clear-all')) {
            if (!confirm(`Effacer les ${Karaoke.data.history.length} passages du karaoké ?\n\nLes points du karaoké seront remis à zéro.`)) return;
            try { const data = await api('/api/admin/karaoke', { method: 'DELETE' }); toast(data.message, 'success'); await refreshKaraoke({ force: true }); refreshScore().catch(() => {}); }
            catch (err) { toast(err.message, 'error'); }
        }
    });
    // Un prénom tapé remplace le choix dans la liste, et inversement
    section.addEventListener('input', (e) => { const m = /^k-name-(\d)$/.exec(e.target.id || ''); if (m && e.target.value) kEl(`k-singer-${m[1]}`).value = ''; });
    section.addEventListener('change', (e) => { const m = /^k-singer-(\d)$/.exec(e.target.id || ''); if (m && e.target.value) kEl(`k-name-${m[1]}`).value = ''; });

    // Rafraîchissement : rapide sur la rubrique, plus lent ailleurs (pour le bandeau)
    let tick = 0;
    setInterval(() => {
        if (document.visibilityState !== 'visible' || (typeof isLocked === 'function' && isLocked('karaoke')) || isAway()) return;
        tick++;
        if (App.current === 'karaoke') {
            refreshKaraoke().catch(() => {});
            if (App.user.isAdmin) refreshKaraokeAdmin().catch(() => {});
        } else if (tick % 4 === 0 && App.current !== 'admin') refreshKaraoke().catch(() => {});
    }, 2500);
    if (!(typeof isLocked === 'function' && isLocked('karaoke')) && !isAway()) refreshKaraoke().catch(() => {});
});
