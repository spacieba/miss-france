/* ============================================================
   Admin : résultats officiels étape par étape, jeux, joueurs
   ============================================================ */

const Admin = { users: [] };

function adminCheckList(names, type, checked, disabled) {
    return `<ul class="admin-list">${names.map(name => `
        <li><label class="admin-check">
            <img src="${escapeHtml(photoOf(name))}" alt="" loading="lazy">
            <span class="serif">${escapeHtml(regionOf(name))}</span>
            <input type="checkbox" data-admin="${type}" value="${escapeHtml(name)}" ${checked.includes(name) ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
        </label></li>`).join('')}</ul>`;
}

const statusTag = (text, cls) => `<span class="status ${cls}">${escapeHtml(text)}</span>`;

function renderAdmin() {
    const o = App.official;
    const s = o.current_step || 0;
    $('admin-step-label').textContent = [`En attente du Top ${SEMI()}`, `Top ${SEMI()} publié`, 'Top 5 publié', 'Miss France élue'][s];
    document.querySelectorAll('#admin-steps li').forEach(li => {
        const n = Number(li.dataset.step);
        li.className = n <= s ? 'done' : n === s + 1 ? 'current' : '';
    });

    // Ouverture aux joueurs
    const open = Boolean(o.app_open);
    $('admin-open').innerHTML = `
        ${statusTag(open ? 'Jeux ouverts' : 'Jeux fermés : candidates seules', open ? 'ok' : 'wait')}
        <h3>L'<em>ouverture</em></h3>
        <p class="hint">${open
            ? 'Tous les jeux sont accessibles aux joueurs.'
            : "Les invités peuvent déjà s'inscrire et découvrir les candidates. Le reste est grisé, avec le compte à rebours. Ouvre quand tu veux lancer les jeux : leurs écrans se mettent à jour tout seuls en moins de 20 secondes."}</p>
        <button type="button" class="btn ${open ? 'btn-ghost' : 'btn-blue'} btn-block" id="admin-toggle-open">${open ? 'Refermer les jeux' : 'Lancer les jeux'}</button>`;
    $('admin-toggle-open').addEventListener('click', async () => {
        if (!confirm(open ? "Refermer les jeux ?\n\nLes joueurs ne verront plus que les candidates tant que tu ne rouvres pas. Rien n'est effacé." : "Lancer les jeux ?\n\nPronostics et jeux deviennent accessibles à tous les inscrits.")) return;
        try {
            const data = await api('/api/admin/app-open', { method: 'POST', body: { open: !open } });
            toast(data.message, 'success');
            await refreshOfficial();
            renderAdmin();
        } catch (err) { toast(err.message, 'error'); }
    });

    renderAdminBlind().catch(() => {});
    renderAdminTeams().catch(() => {});

    const all = App.candidates.map(c => c.name);

    // Étape 1 : Top 15
    $('admin-step1').innerHTML = `
        ${statusTag(s >= 1 ? 'Publié' : 'À publier', s >= 1 ? 'ok' : 'wait')}
        <h3>Le <em>Top ${SEMI()}</em></h3>
        <p class="hint">Coche les ${SEMI()} qualifiées, puis publie : tous les téléphones affichent la révélation. Bonus automatique de 10 pts pour « la recalée ».</p>
        <p class="kicker" id="count-top15"></p>
        ${adminCheckList(all, 'top15', o.top15 || [], s >= 1)}
        <div class="admin-actions">
            ${s >= 1 ? '' : `<button type="button" class="btn btn-blue btn-block btn-between" data-act="top15"><span>Publier le Top ${SEMI()}</span>${ARROW}</button>`}
            ${s >= 1 ? `<button type="button" class="btn btn-ghost btn-block" data-reset="0">Annuler le Top ${SEMI()}</button>` : ''}
        </div>`;

    // Étape 2 : Top 5
    const pool5 = s >= 1 ? o.top15 : [];
    $('admin-step2').innerHTML = `
        ${statusTag(s >= 2 ? 'Publié' : s >= 1 ? 'À publier' : 'Bloqué', s >= 2 ? 'ok' : s >= 1 ? 'wait' : '')}
        <h3>Le <em>Top 5</em></h3>
        ${s < 1 ? `<p class="hint">Publie d'abord le Top ${SEMI()}.</p>` : `
            <p class="hint">Coche les 5 finalistes parmi les qualifiées. Bonus automatique de 20 pts pour « la déception ».</p>
            <p class="kicker" id="count-top5"></p>
            ${adminCheckList(pool5, 'top5', o.top5 || [], s >= 2)}
            <div class="admin-actions">
                ${s >= 2 ? '<button type="button" class="btn btn-ghost btn-block" data-reset="1">Annuler le Top 5</button>'
                    : `<button type="button" class="btn btn-blue btn-block btn-between" data-act="top5"><span>Publier le Top 5</span>${ARROW}</button>`}
            </div>`}`;

    // Étape 3 : podium
    const labels = [`Miss France ${App.edition.year}`, '1re dauphine', '2e dauphine', '3e dauphine', '4e dauphine'];
    $('admin-step3').innerHTML = `
        ${statusTag(s >= 3 ? 'Publié' : s >= 2 ? 'À publier' : 'Bloqué', s >= 3 ? 'ok' : s >= 2 ? 'wait' : '')}
        <h3>Le <em>podium</em></h3>
        ${s < 2 ? '<p class="hint">Publie d\'abord le Top 5.</p>' : `
            <p class="hint">Saisis le classement final : le Prono d'or (80 pts) est calculé à la publication.</p>
            <ol class="rank-list">${labels.map((label, i) => `
                <li class="rank-row"><span class="n">${i + 1}</span>
                    <div class="grow"><span class="lbl">${escapeHtml(label)}</span>
                    <select class="select" data-admin-rank="${i}" ${s >= 3 ? 'disabled' : ''}></select></div>
                </li>`).join('')}</ol>
            <div class="admin-actions" style="margin-top: 14px;">
                ${s >= 3 ? '<button type="button" class="btn btn-ghost btn-block" data-reset="2">Annuler le podium</button>'
                    : `<button type="button" class="btn btn-blue btn-block btn-between" data-act="final"><span>Couronner Miss France</span>${ARROW}</button>`}
            </div>`}`;
    $('admin-step3').querySelectorAll('select[data-admin-rank]').forEach(sel => {
        const i = Number(sel.dataset.adminRank);
        fillCandidateSelect(sel, o.top5 || [], 'Choisir');
        if (o.classement_final?.[i]) sel.value = o.classement_final[i];
    });
    updateAdminCounts();
}

function updateAdminCounts() {
    const c15 = document.querySelectorAll('input[data-admin="top15"]:checked').length;
    const c5 = document.querySelectorAll('input[data-admin="top5"]:checked').length;
    if ($('count-top15')) $('count-top15').textContent = `${c15} / ${SEMI()} cochées`;
    if ($('count-top5')) $('count-top5').textContent = `${c5} / 5 cochées`;
}

async function renderAdminGames() {
    const [cg, costume] = await Promise.all([api('/api/admin/culture-g-ranking'), api('/api/costume/results')]);
    const top = (rows, val, unit) => rows.slice(0, 3).map((r, i) => `<li><span>${i + 1}. ${escapeHtml(r.pseudo)}</span><strong>${val(r)} ${unit}</strong></li>`).join('')
        || '<li><span class="muted">Personne pour l\'instant</span></li>';
    $('admin-games').innerHTML = `
        <h3>Les <em>jeux</em></h3>
        <p class="hint">Les points de la Culture G et du costume sont recalculés automatiquement à chaque réponse ou vote.</p>
        <p class="kicker">Culture G (bonnes réponses)</p>
        <ul class="rules">${top(cg.rankings, r => r.culture_g_correct || 0, '✓')}</ul>
        <p class="kicker" style="margin-top: 14px;">Costume (${costume.totalVotes} votes)</p>
        <ul class="rules">${top(costume.results.filter(r => Number(r.votes) > 0), r => r.votes, 'votes')}</ul>
        <button type="button" class="btn btn-ghost btn-block" style="margin-top: 14px;" id="admin-recompute">Recalculer les points des jeux</button>`;
}

async function loadAdmin() {
    if (!App.user?.isAdmin) return;
    await refreshOfficial();
    renderAdmin();
    const [stats] = await Promise.all([api('/api/admin/stats'), renderAdminGames()]);
    $('admin-users').textContent = stats.totalUsers;
    $('admin-pronos').textContent = stats.totalPronostics;
    // La liste des joueurs (renommer, supprimer…) s'affiche d'elle-même, sans bouton à trouver
    loadAdminUsers().catch(() => {});
}
App.loaders.admin = loadAdmin;

async function afterAdminChange() {
    await loadAdmin();
    refreshScore().catch(() => {});
    if (window.Live) window.Live.check(true);
}

async function adminAct(act) {
    try {
        if (act === 'top15') {
            const top15 = [...document.querySelectorAll('input[data-admin="top15"]:checked')].map(i => i.value);
            if (top15.length !== SEMI()) return toast(`Coche exactement ${SEMI()} candidates (${top15.length} pour l'instant).`, 'error');
            if (!confirm(`Publier le Top ${SEMI()} ?\n\n${top15.map(regionOf).join(', ')}\n\nLes scores de tous les joueurs seront mis à jour et la révélation s'affichera sur leurs téléphones.`)) return;
            const data = await api('/api/admin/validate-top15', { method: 'POST', body: { top15 } });
            toast(data.message, 'success');
        } else if (act === 'top5') {
            const top5 = [...document.querySelectorAll('input[data-admin="top5"]:checked')].map(i => i.value);
            if (top5.length !== 5) return toast(`Coche exactement 5 candidates (${top5.length} pour l'instant).`, 'error');
            if (!confirm(`Publier le Top 5 ?\n\n${top5.map(regionOf).join(', ')}`)) return;
            const data = await api('/api/admin/validate-top5', { method: 'POST', body: { top5 } });
            toast(data.message, 'success');
        } else if (act === 'final') {
            const classementFinal = [...document.querySelectorAll('select[data-admin-rank]')].map(s => s.value);
            if (classementFinal.some(v => !v) || new Set(classementFinal).size !== 5) return toast('Remplis les 5 places avec 5 finalistes différentes.', 'error');
            if (!confirm(`Couronner ${classementFinal[0]} Miss France ${App.edition.year} ?\n\n2. ${classementFinal[1]}\n3. ${classementFinal[2]}\n4. ${classementFinal[3]}\n5. ${classementFinal[4]}`)) return;
            const data = await api('/api/admin/validate-final', { method: 'POST', body: { classementFinal } });
            toast(data.message, 'success');
        }
        await afterAdminChange();
    } catch (err) { toast(err.message, 'error'); }
}

async function adminReset(targetStep) {
    const what = [`le Top ${SEMI()} (retour au début)`, 'le Top 5', 'le podium'][targetStep];
    if (!confirm(`Annuler ${what} ? Les scores de tous les joueurs seront recalculés.`)) return;
    try {
        const data = await api('/api/admin/reset-step', { method: 'POST', body: { targetStep } });
        toast(data.message, 'success');
        await afterAdminChange();
    } catch (err) { toast(err.message, 'error'); }
}

async function loadAdminUsers() {
    Admin.users = await api('/api/admin/users');
    const box = $('admin-users-list');
    if (!Admin.users.length) { box.innerHTML = '<p class="empty">Aucun joueur.</p>'; return; }
    box.innerHTML = Admin.users.map(u => `
        <div class="user-row" data-user="${u.id}">
            ${u.costume_photo ? `<img src="${escapeHtml(u.costume_photo)}" alt="">` : ''}
            <span class="serif" data-name>${escapeHtml(u.pseudo)}${u.is_admin ? ' <span class="small muted">(admin)</span>' : ` <span class="small muted">· ${u.community ? `communauté ${(App.edition.communities || []).find(c => c.key === u.community)?.name || u.community}` : (u.location === 'home' ? 'sur place' : u.location === 'away' ? 'à distance · communauté à choisir' : 'communauté non indiquée')}${u.location === 'home' && teamInfo(u.team) ? ` · ${teamInfo(u.team).short}` : ''}</span>`}</span>
            <span class="small">${u.total_score || 0} pts</span>
            <button type="button" class="icon-btn" data-user-act="reset">Remettre à zéro</button>
            ${u.is_admin ? '' : `
                <button type="button" class="icon-btn" data-user-act="rename">Renommer</button>
                ${(App.edition.communities || []).filter(c => c.key !== u.community).map(c => `<button type="button" class="icon-btn" data-user-act="community" data-community="${escapeHtml(c.key)}">→ ${escapeHtml(c.name)}</button>`).join('')}
                ${u.location === 'home' && (App.edition.teams || []).length > 1 ? '<button type="button" class="icon-btn" data-user-act="team">Changer d\'équipe</button>' : ''}
                ${u.costume_photo ? '<button type="button" class="icon-btn" data-user-act="photo">Photo ✕</button>' : ''}
                <button type="button" class="icon-btn danger" data-user-act="delete">Supprimer</button>`}
        </div>`).join('') + `<p class="hint" style="margin-top: 10px;">${Admin.users.length} compte(s).</p>`;
}

async function adminUserAct(id, act, communityKey) {
    const user = Admin.users.find(u => u.id === id);
    if (!user) return;
    try {
        if (act === 'rename') {
            const pseudo = prompt(`Nouveau pseudo pour ${user.pseudo} :`, user.pseudo);
            if (!pseudo || pseudo.trim() === user.pseudo) return;
            const data = await api(`/api/admin/users/${id}`, { method: 'PUT', body: { pseudo: pseudo.trim() } });
            toast(data.message, 'success');
        } else if (act === 'team') {
            const teams = App.edition.teams || [];
            const other = teams[(teams.findIndex(t => t.key === user.team) + 1) % teams.length];
            const data = await api(`/api/admin/users/${id}/team`, { method: 'PUT', body: { team: other.key } });
            toast(data.message, 'success');
            renderAdminTeams().catch(() => {});
        } else if (act === 'community') {
            const data = await api(`/api/admin/users/${id}/community`, { method: 'PUT', body: { community: communityKey } });
            toast(data.message, 'success');
        } else if (act === 'where') {
            const data = await api(`/api/admin/users/${id}/location`, { method: 'PUT', body: { location: user.location === 'home' ? 'away' : 'home' } });
            toast(data.message, 'success');
        } else if (act === 'photo') {
            if (!confirm(`Supprimer la photo de costume de ${user.pseudo} ?`)) return;
            const data = await api(`/api/admin/users/${id}/photo`, { method: 'DELETE' });
            toast(data.message, 'success');
        } else if (act === 'reset') {
            if (!confirm(`Remettre ${user.pseudo} à zéro ?\n\nSes pronostics, ses réponses, ses votes, ses sauces piquantes et ses duels sont effacés, ainsi que les votes reçus pour son costume. Son compte et sa photo restent. Impossible de revenir en arrière.`)) return;
            const data = await api(`/api/admin/users/${id}/reset`, { method: 'POST' });
            toast(data.message, 'success');
        } else if (act === 'delete') {
            if (!confirm(`Supprimer définitivement ${user.pseudo} et toutes ses données (scores, pronostics, votes, photo) ?`)) return;
            const data = await api(`/api/admin/users/${id}`, { method: 'DELETE' });
            toast(data.message, 'success');
        }
        await loadAdmin();
    } catch (err) { toast(err.message, 'error'); }
}

async function adminResetAll() {
    if (!confirm('Tout réinitialiser ?\n\nTous les joueurs (sauf les admins), scores, pronostics, réponses, photos et résultats officiels seront supprimés. Impossible de revenir en arrière.')) return;
    if (!confirm('Dernière confirmation : tout supprimer maintenant ?')) return;
    try {
        const data = await api('/api/admin/reset-all-data', { method: 'POST' });
        toast(data.message, 'success');
        $('admin-users-list').innerHTML = '';
        await afterAdminChange();
    } catch (err) { toast(err.message, 'error'); }
}

// Remise à zéro d'une épreuve (ou de toutes), sans toucher aux comptes
const RESET_GAMES = () => [
    ['pronostics', 'Les pronostics'], ['culture', 'La Culture G'], ['blind', 'Le blind test'],
    ...(App.edition.pique ? [['pique', App.edition.pique.name]] : []),
    ...(App.edition.tortilla ? [['tortilla', App.edition.tortilla.name]] : []),
    ...(App.edition.mini ? [['mini', 'Les mini-jeux (Puissance 4, Géo express)']] : []),
    ['costume', 'Les votes du costume (les photos restent)']
];
async function adminResetGame(game) {
    const label = game === 'all' ? 'toutes les épreuves' : (RESET_GAMES().find(g => g[0] === game) || [])[1];
    if (!label) return toast('Choisis une épreuve.', 'error');
    const what = game === 'all'
        ? 'Tous les pronostics, réponses, votes, sauces piquantes et duels sont effacés, pour tout le monde. Les joueurs restent inscrits, avec leur photo.'
        : game === 'pronostics' ? 'Les pronostics de tous les joueurs sont effacés : chacun devra les refaire.'
            : 'Les réponses et les points de cette épreuve sont effacés pour tout le monde.';
    if (!confirm(`Remettre à zéro : ${label} ?\n\n${what}\n\nImpossible de revenir en arrière.`)) return;
    if (game === 'all' && !confirm('Dernière confirmation : remettre toutes les épreuves à zéro ?')) return;
    try {
        const data = await api('/api/admin/reset-game', { method: 'POST', body: { game } });
        toast(data.message, 'success');
        if ($('admin-users-list').innerHTML) loadAdminUsers().catch(() => {});
        await afterAdminChange();
    } catch (err) { toast(errorText(err), 'error'); }
}

document.addEventListener('app:ready', () => {
    if (!App.user?.isAdmin) return;
    const section = $('admin');
    $('admin-reset-game').innerHTML = '<option value="">Choisir une épreuve…</option>' + RESET_GAMES().map(g => `<option value="${g[0]}">${escapeHtml(g[1])}</option>`).join('');
    $('admin-reset-game-go').addEventListener('click', () => adminResetGame($('admin-reset-game').value));
    $('admin-reset-scores').addEventListener('click', () => adminResetGame('all'));
    section.addEventListener('change', (e) => {
        const box = e.target.closest('input[data-admin]');
        if (!box) return;
        const max = box.dataset.admin === 'top15' ? SEMI() : 5;
        const checked = document.querySelectorAll(`input[data-admin="${box.dataset.admin}"]:checked`).length;
        if (checked > max) { box.checked = false; toast(`Maximum ${max} candidates.`, 'error'); }
        updateAdminCounts();
    });
    section.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]');
        if (act) return adminAct(act.dataset.act);
        const reset = e.target.closest('[data-reset]');
        if (reset) return adminReset(Number(reset.dataset.reset));
        const userBtn = e.target.closest('[data-user-act]');
        if (userBtn) return adminUserAct(Number(userBtn.closest('[data-user]').dataset.user), userBtn.dataset.userAct, userBtn.dataset.community);
        if (e.target.closest('#admin-recompute')) {
            Promise.all([
                api('/api/admin/validate-culture-g', { method: 'POST' }).catch(() => null),
                api('/api/admin/costume-awards', { method: 'POST' }).catch(() => null)
            ]).then(() => { toast('Points des jeux recalculés.', 'success'); afterAdminChange(); });
        }
    });
    $('admin-reset-all').addEventListener('click', adminResetAll);
});


// ---------- Télécommande du blind test ----------

const BLIND_ASK_ADMIN = { title: 'on demande le titre', artist: 'on demande l\'artiste' };

// La télécommande parle à la salle principale (admin) ou à la salle de sa communauté (hôte)
const blindRemoteUrl = () => (App.user.isAdmin ? '/api/admin/blind' : '/api/blind/host');
async function renderAdminBlind(data) {
    const boxes = [...document.querySelectorAll('[data-blind-remote]')];
    if (!boxes.length) return;
    const d = data || await api(blindRemoteUrl());
    Admin.blind = d;
    if (!d.enabled) { boxes.forEach(b => { b.innerHTML = ''; }); return; }
    const song = (x) => (x ? `<p class="blind-admin-song"><span class="serif">${escapeHtml(x.title)}</span><span>${escapeHtml(x.artist)} · ${BLIND_ASK_ADMIN[x.ask] || ''}${x.points > 1 ? ` · ${x.points} points` : ''}</span><span class="small muted">Passage : ${escapeHtml(x.cue || '')}</span>${x.phrase ? `<span class="small muted">Bonus phrase : ${escapeHtml(x.phrase)}</span>` : ''}</p>` : '');
    const count = `<p class="kicker admin-blind-count">${d.answered} réponse${d.answered > 1 ? 's' : ''} sur ${d.players} joueur${d.players > 1 ? 's' : ''}</p>`;
    const btn = (action, label, cls = 'btn-blue') => `<button type="button" class="btn ${cls} btn-block btn-between" data-blind-act="${action}"><span>${label}</span>${ARROW}</button>`;
    // Plusieurs blind tests : on choisit lequel jouer entre deux manches
    const many = (d.tests || []).length > 1;
    const picker = many && (d.phase === 'idle' || d.phase === 'done') ? `<div class="duel-modes" role="group" aria-label="Blind test">${d.tests.map((t, i) =>
        `<button type="button" class="chip ${i === d.test ? 'active' : ''}" data-blind-act="select" data-blind-test="${i}">${escapeHtml(t.name)}${t.done ? ' ✓' : ''}</button>`).join('')}</div>` : '';
    let status, body;
    if (d.phase === 'idle') {
        status = statusTag(many ? `${d.name} · pas commencé` : 'Pas commencé', 'wait');
        body = `${d.announce ? `<p class="hint"><strong>Thème à annoncer avant de commencer :</strong> ${escapeHtml(d.announce)}</p>` : ''}<p class="hint">Lance la première chanson sur ton enceinte, puis ouvre les réponses : les propositions s'affichent sur tous les téléphones.</p>
            <p class="kicker">À lancer en premier</p>${song(d.next)}${btn('next', 'Ouvrir les réponses · chanson 1')}`;
    } else if (d.phase === 'open') {
        status = statusTag(`${many ? `${d.name} · ` : ''}Chanson ${d.index + 1}/${d.total} · réponses ouvertes`, 'wait');
        body = `<p class="kicker">En cours</p>${song(d.current)}${count}${btn('reveal', 'Révéler la réponse')}`;
    } else if (d.phase === 'revealed') {
        status = statusTag(`${many ? `${d.name} · ` : ''}Chanson ${d.index + 1}/${d.total} · révélée`, 'ok');
        body = d.next
            ? `<p class="hint">Lance la chanson suivante sur ton enceinte, puis ouvre les réponses.</p><p class="kicker">À lancer maintenant</p>${song(d.next)}${btn('next', `Ouvrir les réponses · chanson ${d.index + 2}`)}`
            : d.theme ? `<p class="hint">Toutes les chansons sont passées. Dernière étape : chacun tente de deviner le thème caché (réponse attendue : « ${escapeHtml(d.theme.answer)} »).</p>${btn('next', 'Poser la question du thème')}`
            : `<p class="hint">Toutes les chansons sont passées.</p>${btn('next', 'Afficher le podium')}`;
    } else if (d.phase === 'theme') {
        status = statusTag('Question finale : le thème', 'wait');
        body = `<p class="hint">« ${escapeHtml(d.theme.question)} » Réponse attendue : « ${escapeHtml(d.theme.answer)} ».</p>${count}${btn('reveal', 'Révéler le thème et le podium')}`;
    } else {
        status = statusTag(many ? `${d.name} · terminé` : 'Terminé · points attribués', 'ok');
        const nextTest = many ? d.tests.findIndex((t, i) => i !== d.test && !t.done) : -1;
        body = '<p class="hint">Le podium est affiché sur les téléphones et les points sont ajoutés au classement général.</p>'
            + (nextTest >= 0 ? `<button type="button" class="btn btn-blue btn-block btn-between" data-blind-act="select" data-blind-test="${nextTest}"><span>Passer au ${escapeHtml(d.tests[nextTest].name.toLowerCase())}</span>${ARROW}</button>` : '');
    }
    body = picker + body;
    const reset = d.phase === 'idle' ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-blind-act="reset" style="margin-top: 12px;">Recommencer ce blind test à zéro</button>';
    boxes.forEach(box => {
        const inRubric = box.id === 'blind-remote';
        box.innerHTML = `${status}<h3>${inRubric ? 'La <em>télécommande</em>' : 'Le <em>blind test</em>'}${d.room ? ` · ${escapeHtml(d.room.name)}` : ''}</h3>${body}
            ${inRubric ? '' : '<button type="button" class="btn-link" data-go="blind" style="margin-top: 12px; display: block;">Piloter depuis la rubrique, avec l\'écran des joueurs</button>'}
            ${reset}`;
    });
}

document.addEventListener('app:ready', () => {
    if (!document.querySelector('[data-blind-remote]')) return;
    document.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-blind-remote] [data-blind-act]');
        if (!b || b.disabled) return;
        const action = b.dataset.blindAct;
        if (action === 'reset' && !confirm('Recommencer ce blind test à zéro ?\n\nSes réponses et ses points seront effacés. Les autres blind tests ne sont pas touchés.')) return;
        b.disabled = true;
        try {
            await renderAdminBlind(await api(blindRemoteUrl(), { method: 'POST', body: { action, test: b.dataset.blindTest === undefined ? undefined : Number(b.dataset.blindTest) } }));
            // Dans la rubrique, l'écran des joueurs affiché juste en dessous suit tout de suite
            if (App.current === 'blind' && typeof refreshBlind === 'function') refreshBlind({ force: true }).catch(() => {});
        } catch (err) {
            toast(err.message, 'error');
            renderAdminBlind().catch(() => {});
        }
    });
    // Compteur de réponses en direct pendant qu'une question est ouverte
    setInterval(() => {
        if (!(App.user.isAdmin || App.user.blindHost) || (App.current !== 'admin' && App.current !== 'blind') || document.visibilityState !== 'visible' || !Admin.blind) return;
        if (Admin.blind.phase !== 'open' && Admin.blind.phase !== 'theme') return;
        api(blindRemoteUrl()).then(d => {
            if (d.phase !== Admin.blind.phase || d.index !== Admin.blind.index || d.test !== Admin.blind.test) return renderAdminBlind(d);
            Admin.blind = d;
            document.querySelectorAll('.admin-blind-count').forEach(el => { el.textContent = `${d.answered} réponse${d.answered > 1 ? 's' : ''} sur ${d.players} joueur${d.players > 1 ? 's' : ''}`; });
        }).catch(() => {});
    }, 3000);
});


// ---------- Équipes : effectifs et épreuves collectives ----------

async function renderAdminTeams(data) {
    const box = $('admin-teams');
    if (!box) return;
    const teams = (data || await api('/api/teams')).teams || [];
    if (!teams.length) { box.innerHTML = ''; return; }
    const events = teams.flatMap(t => t.events.map(e => ({ ...e, team: t }))).sort((a, b) => a.id - b.id);
    box.innerHTML = `
        <h3>Les <em>équipes</em></h3>
        <p class="hint">Les joueurs sur place sont répartis au hasard, à effectifs égaux. Score d'équipe = moyenne des points des joueurs + épreuves ci-dessous.</p>
        <ul class="rules">${teams.map(t => `<li><span>${escapeHtml(t.name)} · ${t.size} joueur${t.size > 1 ? 's' : ''}</span><strong>${t.total} pts</strong></li>`).join('')}</ul>
        <p class="kicker" style="margin-top: 14px;">Ajouter une épreuve d'équipe</p>
        <form id="admin-team-form" class="team-form">
            <input type="text" class="input" id="team-event-label" maxlength="60" placeholder="Nom de l'épreuve (ex. Quiz)" autocomplete="off">
            <div class="team-form-row">
                <select class="input" id="team-event-team" aria-label="Équipe gagnante">${teams.map(t => `<option value="${escapeHtml(t.key)}">${escapeHtml(t.short || t.name)}</option>`).join('')}</select>
                <input type="number" class="input" id="team-event-points" value="10" step="1" aria-label="Points">
                <button type="submit" class="btn btn-blue">Ajouter</button>
            </div>
        </form>
        ${events.length ? `<ul class="rules" style="margin-top: 12px;">${events.map(e => `
            <li><span>${escapeHtml(e.label)} · ${escapeHtml(e.team.short || e.team.name)} · ${e.points > 0 ? '+' : ''}${e.points}</span><button type="button" class="icon-btn danger" data-team-event="${e.id}">Supprimer</button></li>`).join('')}</ul>` : ''}`;
}

document.addEventListener('app:ready', () => {
    const box = $('admin-teams');
    if (!box) return;
    box.addEventListener('submit', async (e) => {
        if (e.target.id !== 'admin-team-form') return;
        e.preventDefault();
        try {
            const data = await api('/api/admin/team-events', { method: 'POST', body: {
                label: $('team-event-label').value, team: $('team-event-team').value, points: Number($('team-event-points').value)
            } });
            toast(data.message, 'success');
            renderAdminTeams(data);
        } catch (err) { toast(err.message, 'error'); }
    });
    box.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-team-event]');
        if (!b || !confirm('Supprimer cette épreuve et ses points ?')) return;
        try {
            const data = await api(`/api/admin/team-events/${b.dataset.teamEvent}`, { method: 'DELETE' });
            toast(data.message, 'success');
            renderAdminTeams(data);
        } catch (err) { toast(err.message, 'error'); }
    });
});

/* ============================================================
   Statistiques avancées : qui a voté quoi, voix par candidate à chaque étape, en direct
   ============================================================ */

const AdvStats = { data: null, community: 'all', open: new Set(['points', 'keys']), timer: null, loading: false };

function advTally(lists, officialList) {
    // lists : [{ pseudo, picks: [noms] }] -> [{ name, votes, voters, ok }]
    const by = new Map();
    for (const l of lists) for (const name of l.picks) {
        if (!name) continue;
        const row = by.get(name) || { name, votes: 0, voters: [] };
        row.votes += 1; row.voters.push(l.pseudo);
        by.set(name, row);
    }
    return [...by.values()].map(r => ({ ...r, ok: officialList ? officialList.includes(r.name) : null }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
}

function advRows(rows, voters, { unit = 'voix' } = {}) {
    if (!rows.length) return '<p class="empty">Aucun vote pour l\'instant.</p>';
    const max = Math.max(...rows.map(r => r.votes));
    return `<ol class="adv-list">${rows.map(r => `
        <li class="adv-row ${r.ok === true ? 'ok' : r.ok === false ? 'ko' : ''}">
            <div class="adv-head"><span class="serif">${escapeHtml(regionOf(r.name))}${r.ok === true ? ' <span class="adv-mark">✓</span>' : ''}</span><strong>${r.votes} ${unit}${voters ? ` · ${Math.round((r.votes / voters) * 100)} %` : ''}</strong></div>
            <div class="adv-bar"><span style="width: ${Math.round((r.votes / max) * 100)}%"></span></div>
            <div class="adv-voters">${r.voters.map(escapeHtml).join(', ')}</div>
        </li>`).join('')}</ol>`;
}

const advSection = (key, title, count, body) => `
    <details class="adv-section" data-adv="${key}" ${AdvStats.open.has(key) ? 'open' : ''}>
        <summary><span class="serif">${title}</span><span class="small muted">${count}</span></summary>
        ${body}
    </details>`;

// Détail des points de chaque joueur : pronostics ligne par ligne, puis chaque épreuve, puis le total
function advPoints(players, d) {
    const rows = players.filter(p => p.points).sort((a, b) => b.points.total - a.points.total || a.pseudo.localeCompare(b.pseudo));
    if (!rows.length) return '<p class="empty">Aucun joueur.</p>';
    const ln = (label, detail, pts, cls = '') => `<div class="adv-pt ${cls}"><span>${label}${detail ? ` <span class="small muted">${detail}</span>` : ''}</span><strong>${pts}</strong></div>`;
    let rank = 0;
    const note = d.step < 3 ? `<p class="hint">Étape ${d.step}/3 validée : le classement final et le Prono d'Or (80 pts) ne sont pas encore comptés.</p>` : '';
    return note + rows.map((p, i) => {
        if (i === 0 || p.points.total !== rows[i - 1].points.total) rank = i + 1;
        const tie = rows.filter(r => r.points.total === p.points.total).length > 1;
        const x = p.points;
        return `<details class="adv-player"><summary><span class="serif">${rank}. ${escapeHtml(p.pseudo)}${tie ? ' <span class="small muted">ex æquo</span>' : ''}</span><strong>${x.total} pts</strong></summary>
            ${ln('Pronostics', '', x.pronos, 'head')}
            ${x.pronoLines.map(l => ln(escapeHtml(l.label), `${l.count} × ${l.each}`, l.pts, 'sub')).join('') || ln('Aucune étape validée', '', 0, 'sub')}
            ${ln('Culture G', `${x.culture.correct} bonnes réponses · podium 15/10/5`, x.culture.pts, 'head')}
            ${ln('Costume', `${x.costume.votes} vote${x.costume.votes > 1 ? 's' : ''} · podium 30/20/10`, x.costume.pts, 'head')}
            ${ln('Blind test', `${x.blind.raw} pts de jeu · podium 15/10/5`, x.blind.pts, 'head')}
            ${ln('Karaoké', '', x.karaoke, 'head')}
            ${ln('Ça pique', '', x.pique, 'head')}
            ${ln('Tortilla', '', x.tortilla, 'head')}
            ${ln('Total', '', x.total, 'total')}
            ${ln('Mini-jeux', 'hors total', x.mini, 'off')}
        </details>`;
    }).join('');
}

function renderAdvStats() {
    const box = $('admin-adv-body');
    const d = AdvStats.data;
    if (!box || !d) return;
    const comms = App.edition.communities || [];
    const cName = (k) => (comms.find(c => c.key === k) || {}).name || 'Sans communauté';
    const players = d.players.filter(p => AdvStats.community === 'all' || p.community === AdvStats.community);
    const names = new Set(players.map(p => p.pseudo));
    const of = (field) => players.filter(p => (Array.isArray(p[field]) ? p[field].length : p[field]));
    const lists = (field) => of(field).map(p => ({ pseudo: p.pseudo, picks: Array.isArray(p[field]) ? p[field] : [p[field]] }));
    const o = d.official;
    const top15Off = d.step >= 1 ? o.top15 : null;
    const top5Off = d.step >= 2 ? o.top5 : null;
    const winner = d.step >= 3 ? [o.classement_final[0]] : null;
    const nb = (field) => `${of(field).length} joueur${of(field).length > 1 ? 's' : ''}`;

    // Classement final : voix par place, et score « podium » (5 pts la 1re place … 1 pt la 5e)
    const finals = of('classement_final');
    const places = [0, 1, 2, 3, 4].map(i => advTally(finals.map(p => ({ pseudo: p.pseudo, picks: [p.classement_final[i]] })), d.step >= 3 ? [o.classement_final[i]] : null));
    const placeNames = ['Miss France', '1re dauphine', '2e dauphine', '3e dauphine', '4e dauphine'];

    // Bonus Top 15 : gagné si la candidate N'EST PAS dans le Top officiel ; bonus Top 5 : dans le Top 15 mais pas le Top 5
    const bonus15 = advTally(lists('bonus_top15'), null).map(r => ({ ...r, ok: top15Off ? !top15Off.includes(r.name) : null }));
    const bonus5 = advTally(lists('bonus_top5'), null).map(r => ({ ...r, ok: top5Off ? (o.top15.includes(r.name) && !top5Off.includes(r.name)) : null }));

    // Costume : voix reçues et détail des votants
    const votes = d.costumeVotes.filter(v => AdvStats.community === 'all' || names.has(v.voter));
    const costume = advTally(votes.map(v => ({ pseudo: v.voter, picks: [v.voted_for] })), null);
    const costumeVoters = new Set(votes.map(v => v.voter)).size;

    const region = (n) => escapeHtml(regionOf(n));
    const mark = (n, list) => (list ? (list.includes(n) ? ' ✓' : ' ✗') : '');
    const line = (label, value) => (value ? `<p class="adv-line"><span class="small muted">${label}</span> ${value}</p>` : '');
    const perPlayer = players.map(p => {
        const any = p.top15.length || p.prono_or || p.top5.length || p.classement_final.length || p.photo_picks.length;
        return `<details class="adv-player"><summary><span class="serif">${escapeHtml(p.pseudo)}</span><span class="small muted">${escapeHtml(cName(p.community))} · ${p.score} pts${any ? '' : ' · rien pour l\'instant'}</span></summary>
            ${line('Prono d\'Or', p.prono_or ? region(p.prono_or) + mark(p.prono_or, winner) : '')}
            ${line(`Top ${d.semi} (${p.top15.length})`, p.top15.map(n => region(n) + mark(n, top15Off)).join(', '))}
            ${line(`Bonus Top ${d.semi}`, p.bonus_top15 ? region(p.bonus_top15) : '')}
            ${line(`Top 5 (${p.top5.length})`, p.top5.map(n => region(n) + mark(n, top5Off)).join(', '))}
            ${line('Bonus Top 5', p.bonus_top5 ? region(p.bonus_top5) : '')}
            ${line('Classement final', p.classement_final.map((n, i) => `${i + 1}. ${region(n)}${d.step >= 3 ? (o.classement_final[i] === n ? ' ✓' : ' ✗') : ''}`).join(' · '))}
            ${line('Coups de cœur photo', p.photo_picks.map(region).join(', '))}
            ${line('Votes costume', d.costumeVotes.filter(v => v.voter === p.pseudo).map(v => escapeHtml(v.voted_for)).join(', '))}
        </details>`;
    }).join('');

    // ----- En un coup d'œil
    const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : '–');
    const orTally = advTally(lists('prono_or'), winner);
    const semiTally = advTally(lists('top15'), top15Off);
    const cited = new Set(semiTally.map(r => r.name));
    const ignored = App.candidates.map(c => c.name).filter(n => !cited.has(n));
    const gamers = players.filter(p => !p.isAdmin);
    const key = (l, v, s = '') => `<div class="adv-key"><span class="l">${l}</span><span class="v">${v}</span><span class="s">${s}</span></div>`;
    const unanimous = semiTally.filter(r => of('top15').length > 1 && r.votes === of('top15').length);
    // Prono d'Or encore en course après chaque étape validée
    const alive = top5Off ? of('prono_or').filter(p => top5Off.includes(p.prono_or)) : top15Off ? of('prono_or').filter(p => top15Off.includes(p.prono_or)) : null;
    const keys = `<div class="adv-keys">
        ${key('Favorite du comité', orTally[0] ? region(orTally[0].name) : '–', orTally[0] ? `${orTally[0].votes} Prono d'Or sur ${of('prono_or').length}` : 'aucun Prono d\'Or')}
        ${key(`La plus citée au Top ${d.semi}`, semiTally[0] ? region(semiTally[0].name) : '–', semiTally[0] ? `${semiTally[0].votes} joueurs sur ${of('top15').length}` : '')}
        ${key('Miss différentes au Prono d\'Or', orTally.length, orTally.length ? orTally.slice(0, 4).map(r => region(r.name)).join(', ') + (orTally.length > 4 ? '…' : '') : '')}
        ${key(`Oubliées du Top ${d.semi}`, of('top15').length ? ignored.length : '–', of('top15').length ? (ignored.length ? ignored.map(region).join(', ') : 'toutes ont au moins une voix') : '')}
        ${key('Citées par tout le monde', of('top15').length > 1 ? unanimous.length : '–', unanimous.map(r => region(r.name)).join(', '))}
        ${alive ? key('Prono d\'Or encore en course', `${alive.length} / ${of('prono_or').length}`, alive.map(p => escapeHtml(p.pseudo)).join(', ') || 'plus personne') : key('Prono d\'Or encore en course', '–', `après le Top ${d.semi}`)}
    </div>`;

    // ----- Qui n'a pas encore joué
    const missing = (label, field) => { const m = gamers.filter(p => !(Array.isArray(p[field]) ? p[field].length : p[field])); return `<p class="adv-line"><span class="small muted">${label} · ${gamers.length - m.length}/${gamers.length}</span> ${m.length ? 'Il manque : ' + m.map(p => escapeHtml(p.pseudo)).join(', ') : 'tout le monde a joué ✓'}</p>`; };
    const costumeDone = new Set(d.costumeVotes.map(v => v.voter));
    const costumeMissing = gamers.filter(p => !costumeDone.has(p.pseudo));
    const todo = (d.photo ? missing('Coups de cœur photo', 'photo_picks') : '') + missing(`Top ${d.semi}`, 'top15') + missing('Prono d\'Or', 'prono_or') + missing('Top 5', 'top5') + missing('Classement final', 'classement_final')
        + `<p class="adv-line"><span class="small muted">Vote costume · ${gamers.length - costumeMissing.length}/${gamers.length}</span> ${costumeMissing.length ? 'Il manque : ' + costumeMissing.map(p => escapeHtml(p.pseudo)).join(', ') : 'tout le monde a voté ✓'}</p>`;

    // ----- Les meilleurs pronostiqueurs, étape par étape (une fois l'étape validée)
    const hits = gamers.map(p => ({
        pseudo: p.pseudo, score: p.score,
        photo: top15Off && p.photo_picks.length ? p.photo_picks.filter(n => top15Off.includes(n)).length : null,
        semi: top15Off && p.top15.length ? p.top15.filter(n => top15Off.includes(n)).length : null,
        five: top5Off && p.top5.length ? p.top5.filter(n => top5Off.includes(n)).length : null,
        exact: d.step >= 3 && p.classement_final.length ? p.classement_final.filter((n, i) => o.classement_final[i] === n).length : null,
        or: winner && p.prono_or ? p.prono_or === winner[0] : null
    })).sort((a, b) => b.score - a.score || a.pseudo.localeCompare(b.pseudo));
    const cell = (v, max) => (v === null ? '–' : `${v}/${max}`);
    const best = d.step >= 1 ? `<table class="adv-table"><thead><tr><th>Joueur</th>${d.photo ? '<th>Photo</th>' : ''}<th>Top ${d.semi}</th><th>Top 5</th><th>Places</th><th>Or</th><th>Pts</th></tr></thead><tbody>
        ${hits.map(h => `<tr><td>${escapeHtml(h.pseudo)}</td>${d.photo ? `<td>${cell(h.photo, 5)}</td>` : ''}<td>${cell(h.semi, d.semi)}</td><td>${cell(h.five, 5)}</td><td>${cell(h.exact, 5)}</td><td>${h.or === null ? '–' : h.or ? '✓' : '✗'}</td><td><strong>${h.score}</strong></td></tr>`).join('')}
        </tbody></table><p class="hint">Bonnes candidates trouvées à chaque étape validée. « Places » : places exactes du classement final.</p>`
        : `<p class="empty">Ce tableau se remplit dès que tu publies le Top ${d.semi}.</p>`;

    // ----- Qui pense comme qui (Top 12 en commun)
    const withSemi = of('top15');
    const pairs = [];
    for (let i = 0; i < withSemi.length; i++) for (let j = i + 1; j < withSemi.length; j++) {
        pairs.push({ a: withSemi[i].pseudo, b: withSemi[j].pseudo, n: withSemi[i].top15.filter(x => withSemi[j].top15.includes(x)).length });
    }
    pairs.sort((x, y) => y.n - x.n);
    const avg = withSemi.map(p => { const mine = pairs.filter(q => q.a === p.pseudo || q.b === p.pseudo); return { pseudo: p.pseudo, avg: mine.length ? mine.reduce((t, q) => t + q.n, 0) / mine.length : 0 }; }).sort((x, y) => x.avg - y.avg);
    const pairLine = (q) => `<li class="adv-row"><div class="adv-head"><span class="serif">${escapeHtml(q.a)} &amp; ${escapeHtml(q.b)}</span><strong>${q.n} en commun</strong></div></li>`;
    const alike = pairs.length ? `<h4 class="adv-sub">Les plus proches</h4><ol class="adv-list">${pairs.slice(0, 5).map(pairLine).join('')}</ol>
        <h4 class="adv-sub">Les plus opposés</h4><ol class="adv-list">${pairs.slice(-3).reverse().map(pairLine).join('')}</ol>
        <h4 class="adv-sub">Du plus original au plus consensuel</h4><ol class="adv-list">${avg.map(a => `<li class="adv-row"><div class="adv-head"><span class="serif">${escapeHtml(a.pseudo)}</span><strong>${a.avg.toFixed(1)} en commun en moyenne</strong></div></li>`).join('')}</ol>`
        : '<p class="empty">Il faut au moins deux Top ' + d.semi + ' enregistrés.</p>';

    // ----- Culture G et blind tests : réussite question par question (tous joueurs, quelle que soit la communauté choisie)
    const rate = (r) => (r.answered ? r.correct / r.answered : -1);
    const qRow = (label, r, extra = '') => `<li class="adv-row"><div class="adv-head"><span>${label}</span><strong>${r.answered ? `${pct(r.correct, r.answered)} · ${r.correct}/${r.answered}` : 'pas de réponse'}</strong></div>${r.answered ? `<div class="adv-bar"><span style="width: ${Math.round(rate(r) * 100)}%"></span></div>` : ''}${extra}</li>`;
    const cultureDone = (d.culture || []).filter(q => q.answered);
    const cultureAll = cultureDone.reduce((t, q) => ({ a: t.a + q.answered, c: t.c + q.correct }), { a: 0, c: 0 });
    const cultureHtml = cultureDone.length
        ? `<p class="adv-line"><span class="small muted">Réussite globale</span> ${pct(cultureAll.c, cultureAll.a)} sur ${cultureAll.a} réponses · ${cultureDone.length}/${d.culture.length} questions jouées</p>
           <h4 class="adv-sub">De la plus ratée à la mieux réussie</h4><ol class="adv-list">${[...cultureDone].sort((x, y) => rate(x) - rate(y)).map(q => qRow(escapeHtml(q.question), q, `<div class="adv-voters">${escapeHtml(q.category)}</div>`)).join('')}</ol>`
        : '<p class="empty">Aucune réponse de Culture G pour l\'instant.</p>';
    const blindHtml = (d.blind || []).map(t => { const played = t.songs.filter(x => x.answered);
        return `<h4 class="adv-sub">${escapeHtml(t.name)} · ${played.length}/${t.songs.length} chansons jouées</h4>` + (played.length
            ? `<ol class="adv-list">${played.map(x => qRow(`${x.n}. ${escapeHtml(x.title)} <span class="small muted">${escapeHtml(x.artist)}${x.points > 1 ? ` · ${x.points} pts` : ''}</span>`, x, x.phrase && x.phrase.answered ? `<div class="adv-voters">Phrase bonus trouvée : ${x.phrase.correct}/${x.phrase.answered}</div>` : '')).join('')}</ol>`
            : '<p class="empty">Pas encore joué.</p>'); }).join('');

    box.innerHTML = `
        <div class="lb-where" role="group" aria-label="Communauté">
            ${[{ key: 'all', name: 'Tous' }, ...comms].map(c => `<button type="button" class="chip ${AdvStats.community === c.key ? 'active' : ''}" data-adv-community="${escapeHtml(c.key)}">${escapeHtml(c.name)}</button>`).join('')}
        </div>
        <div class="adv-part">
            <span><strong>${players.length}</strong> joueurs</span>
            <span><strong>${of('prono_or').length}</strong> prono d'or</span>
            <span><strong>${of('top15').length}</strong> Top ${d.semi}</span>
            <span><strong>${of('top5').length}</strong> Top 5</span>
            <span><strong>${finals.length}</strong> final</span>
            <span><strong>${costumeVoters}</strong> votants costume</span>
        </div>
        ${advSection('points', 'Le détail des <em>points</em>', `${players.length} joueurs`, advPoints(players, d))}
        ${advSection('keys', 'En un <em>coup d\'œil</em>', '', keys)}
        ${advSection('todo', 'Qui n\'a pas encore <em>joué</em>', `${gamers.length} joueurs`, todo)}
        ${advSection('best', 'Les meilleurs <em>pronostiqueurs</em>', d.step >= 1 ? `étape ${d.step}/3` : 'en attente', best)}
        ${advSection('or', 'Prono d\'<em>Or</em> : qui sera Miss France', nb('prono_or'), advRows(advTally(lists('prono_or'), winner), of('prono_or').length))}
        ${advSection('top15', `Top ${d.semi}`, nb('top15'), advRows(advTally(lists('top15'), top15Off), of('top15').length))}
        ${advSection('bonus15', `Bonus Top ${d.semi} <span class="small muted">(pariée éliminée)</span>`, nb('bonus_top15'), advRows(bonus15, of('bonus_top15').length))}
        ${advSection('top5', 'Top 5', nb('top5'), advRows(advTally(lists('top5'), top5Off), of('top5').length))}
        ${advSection('bonus5', 'Bonus Top 5', nb('bonus_top5'), advRows(bonus5, of('bonus_top5').length))}
        ${advSection('final', 'Classement <em>final</em>, place par place', `${finals.length} joueur${finals.length > 1 ? 's' : ''}`,
            places.map((rows, i) => `<h4 class="adv-sub">${placeNames[i]}</h4>${advRows(rows, finals.length)}`).join(''))}
        ${d.photo ? advSection('photo', 'Coups de cœur sur photo', nb('photo_picks'), advRows(advTally(lists('photo_picks'), top15Off), of('photo_picks').length)) : ''}
        ${advSection('costume', 'Costume : qui a voté pour qui', `${votes.length} vote${votes.length > 1 ? 's' : ''}`, advRows(costume, 0))}
        ${advSection('alike', 'Qui pense comme <em>qui</em>', `Top ${d.semi}`, alike)}
        ${advSection('culture', 'Culture G, question par question', `${cultureDone.length} jouées`, cultureHtml)}
        ${advSection('blind', 'Blind tests, chanson par chanson', 'toutes salles', blindHtml)}
        ${advSection('players', 'Joueur par <em>joueur</em>', `${players.length}`, perPlayer || '<p class="empty">Aucun joueur.</p>')}
        <p class="hint" style="margin-top: 12px;">Mis à jour à ${new Date(d.at).toLocaleTimeString('fr-FR')} · rafraîchi toutes les 5 secondes. ✓ = bon pronostic une fois l'étape validée.</p>`;
}

async function loadAdvStats() {
    if (AdvStats.loading || !App.user?.isAdmin) return;
    AdvStats.loading = true;
    try {
        // On mémorise les fiches joueur ouvertes pour les rouvrir après le rafraîchissement
        const openPlayers = new Set([...document.querySelectorAll('#admin-adv-body .adv-player[open] summary .serif')].map(el => el.textContent));
        AdvStats.data = await api('/api/admin/advanced-stats');
        renderAdvStats();
        document.querySelectorAll('#admin-adv-body .adv-player').forEach(el => { if (openPlayers.has(el.querySelector('summary .serif').textContent)) el.open = true; });
    } finally { AdvStats.loading = false; }
}

document.addEventListener('app:ready', () => {
    const block = $('admin-adv');
    if (!block) return;
    block.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-adv-community]');
        if (chip) { AdvStats.community = chip.dataset.advCommunity; renderAdvStats(); }
    });
    block.addEventListener('toggle', (e) => {
        const s = e.target.closest && e.target.closest('[data-adv]');
        if (s && e.target === s) { if (s.open) AdvStats.open.add(s.dataset.adv); else AdvStats.open.delete(s.dataset.adv); }
    }, true);
    App.loaders.stats = () => loadAdvStats();
    // En direct : tant que le panneau est affiché et l'onglet admin visible
    AdvStats.timer = setInterval(() => {
        if (App.current !== 'stats' || document.hidden) return;
        // Pas de rafraîchissement pendant qu'on fait défiler une liste au doigt : on attend le prochain tour
        loadAdvStats().catch(() => {});
    }, 5000);
});
