/* ============================================================
   Miss France — Comité parallèle : cœur de l'appli
   (navigation, état partagé, La Une, outils communs)
   ============================================================ */

const $ = (id) => document.getElementById(id);

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"'`]/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;'
    }[c]));
}

const ARROW = '<svg class="arrow" viewBox="0 0 22 14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M0 7h20M14 1l6 6-6 6"/></svg>';
const ARROW_LEFT = '<svg class="arrow" viewBox="0 0 22 14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M22 7H2M8 1L2 7l6 6"/></svg>';
const CLOSE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const PLACEHOLDER = '/img/candidate-placeholder.svg';

// État partagé entre les écrans
const App = {
    user: null,
    score: null,
    edition: { year: 2027 },
    candidates: [],
    official: { current_step: 0, top15: [], top5: [], classement_final: [] },
    leaderboard: [],
    pronos: null,
    current: 'une',
    loaders: {}
};

// ---------- Appels serveur ----------

async function api(url, options = {}) {
    const opts = { ...options };
    if (opts.body && typeof opts.body !== 'string' && !(opts.body instanceof FormData)) {
        opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
        opts.body = JSON.stringify(opts.body);
    }
    const response = await fetch(url, opts);
    if (response.status === 401) {
        location.href = '/';
        throw new Error('Session expirée');
    }
    // `null` est une réponse valable (« pas encore de pronostics ») : on distingue donc la réponse illisible
    let unreadable = false;
    const data = await response.json().catch(() => { unreadable = true; return null; });
    if (!response.ok) throw new Error((data && data.error) || 'Le serveur ne répond pas. Réessaie dans un instant.');
    // Réponse « réussie » mais illisible (coupure réseau en cours de route) : une erreur claire plutôt qu'un plantage plus loin
    if (unreadable) throw new Error('Réponse illisible. Réessaie dans un instant.');
    return data;
}

// Message à afficher pour une erreur : jamais de jargon technique à l'écran
function errorText(err) {
    if (err instanceof TypeError || err instanceof ReferenceError || err instanceof RangeError) {
        console.error(err);
        return 'Petit souci de connexion. Réessaie dans un instant.';
    }
    return (err && err.message) || 'Une erreur est survenue';
}

// ---------- Toasts ----------

function toast(message, type = '') {
    const zone = $('toasts');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    zone.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 3200);
}

// ---------- Candidates ----------

const candByName = (name) => App.candidates.find(c => c.name === name);
const regionOf = (name) => String(name || '').replace(/^Miss /, '');
const photoOf = (name) => candByName(name)?.photo || PLACEHOLDER;
const personOf = (name) => candByName(name)?.person || '';

function fillCandidateSelect(select, names, placeholder) {
    const current = select.value;
    select.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` + names.map(name => {
        const person = personOf(name);
        return `<option value="${escapeHtml(name)}">${escapeHtml(regionOf(name))}${person ? ` — ${escapeHtml(person)}` : ''}</option>`;
    }).join('');
    if (names.includes(current)) select.value = current;
}

// ---------- Modales ----------

function openModal(html, { onClose, className = '' } = {}) {
    const modal = document.createElement('div');
    modal.className = `modal ${className}`;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `<div class="modal-inner">${html}</div>`;
    const previousFocus = document.activeElement;
    const close = () => {
        modal.remove();
        document.removeEventListener('keydown', onKey);
        document.body.style.overflow = '';
        if (previousFocus && previousFocus.focus) previousFocus.focus();
        if (onClose) onClose();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    modal.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    document.body.appendChild(modal);
    document.body.style.overflow = 'hidden';
    const first = modal.querySelector('[data-close], button');
    if (first) first.focus();
    return { el: modal, close };
}

const modalTop = (kicker) => `
    <div class="modal-top">
        <p class="kicker">${escapeHtml(kicker)}</p>
        <button type="button" class="modal-close" data-close aria-label="Fermer">${CLOSE_ICON}</button>
    </div>`;

// Galerie d'une candidate (photos en grand, flèches, balayage)
// options.action = { label(selected), isSelected(), toggle() } pour ajouter/retirer de sa sélection
function openCandidateGallery(name, options = {}) {
    const cand = candByName(name);
    if (!cand) return;
    const photos = cand.photos && cand.photos.length ? cand.photos : [cand.photo];
    let index = 0;
    const action = options.action;
    const bioHtml = candidateBioHtml(cand);
    const { el } = openModal(`
        ${modalTop(regionOf(name) === name ? 'Portfolio' : `Miss ${regionOf(name)}`)}
        <div class="gallery-stage"><img alt="${escapeHtml(name)}"></div>
        <div class="gallery-head">
            <span class="serif">${escapeHtml(cand.person || regionOf(name))}</span>
            <span class="gallery-counter"></span>
        </div>
        <div class="gallery-controls">
            <button type="button" class="square-btn" data-dir="-1" aria-label="Photo précédente">${ARROW_LEFT}</button>
            <button type="button" class="square-btn" data-dir="1" aria-label="Photo suivante">${ARROW}</button>
            ${action ? '<button type="button" class="btn btn-blue" data-action></button>' : ''}
        </div>
        ${bioHtml}
    `, { className: bioHtml ? 'has-bio' : '' });
    const img = el.querySelector('.gallery-stage img');
    const counter = el.querySelector('.gallery-counter');
    const pad = (n) => String(n).padStart(2, '0');
    const show = (i) => {
        index = (i + photos.length) % photos.length;
        img.src = photos[index];
        counter.innerHTML = `${pad(index + 1)}<small>/${pad(photos.length)}</small>`;
    };
    el.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => show(index + Number(b.dataset.dir))));
    if (photos.length < 2) el.querySelectorAll('[data-dir]').forEach(b => { b.hidden = true; });
    const actionBtn = el.querySelector('[data-action]');
    const refreshAction = () => { if (actionBtn) actionBtn.textContent = action.label(action.isSelected()); };
    if (actionBtn) {
        if (action.disabled) actionBtn.disabled = true;
        actionBtn.addEventListener('click', () => { action.toggle(); refreshAction(); });
        refreshAction();
    }
    let touchX = null;
    const stage = el.querySelector('.gallery-stage');
    stage.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
        if (touchX === null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 40) show(index + (dx < 0 ? 1 : -1));
        touchX = null;
    });
    el.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') show(index - 1);
        if (e.key === 'ArrowRight') show(index + 1);
    });
    show(0);
}

// ---------- Navigation ----------

// Avant l'ouverture par l'admin : les joueurs sont inscrits, voient le compte à rebours et les candidates,
// tout le reste est grisé.
const PREVIEW_SECTIONS = ['une', 'candidates', 'rules'];
const isPreview = () => Boolean(App.user) && !App.user.isAdmin && !App.edition.open;
// Les pronostics peuvent s'ouvrir à heure fixe avant le reste (edition.pronosOpenAt)
const pronosEarly = () => Boolean(App.edition.pronosOpenAt) && Date.now() >= App.edition.pronosOpenAt;
const isLocked = (section) => isPreview() && !PREVIEW_SECTIONS.includes(section) && !(section === 'pronostics' && pronosEarly());
// Quand une rubrique verrouillée ouvrira : les pronostics à leur heure, le reste à la fin du compte à rebours
function opensText(section) {
    if (section === 'pronostics' && App.edition.pronosOpenAt) {
        const d = new Date(App.edition.pronosOpenAt);
        const day = d.toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' });
        const time = d.toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ');
        return `Ouvre ${day} à ${time}`;
    }
    return 'Ouvre à la fin du compte à rebours';
}
// Pré-sélection sur photo : ouverte tant que l'heure de clôture n'est pas passée et que le Top n'est pas validé
const photoOpen = () => Boolean(App.edition.photoProno) && Date.now() < App.edition.photoProno.closesAt
    && !(App.official?.current_step >= 1) && !isLocked('pronostics');
// Rappel en haut de l'écran tant que le joueur n'a pas ses coups de cœur
function updatePhotoCta() {
    const el = $('photo-cta');
    if (!el) return;
    const cfg = App.edition.photoProno;
    const n = App.pronos?.photo_picks?.length || 0;
    const show = Boolean(App.user) && photoOpen() && App.pronosLoaded && n < cfg.picks && App.current === 'une';
    el.hidden = !show;
    if (!show) return;
    const d = new Date(cfg.closesAt);
    const day = d.toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'Europe/Paris' });
    const time = d.toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ');
    $('photo-cta-text').textContent = n
        ? `Coups de cœur : ${n}/${cfg.picks}, à compléter avant ${day} ${time}`
        : `Pré-sélection ouverte : ${cfg.picks} coups de cœur sur photo avant ${day} ${time}`;
}
function markLocked() {
    document.querySelectorAll('[data-go]').forEach(el => {
        const locked = isLocked(el.dataset.go);
        el.classList.toggle('locked', locked);
        if (locked) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
    });
}

function go(section, { push = true } = {}) {
    if (!$(section)) section = 'une';
    if ((section === 'admin' || section === 'stats') && !App.user?.isAdmin) section = 'une';
    if (offLimits(section)) section = 'une';
    if (isLocked(section)) {
        toast(section === 'pronostics' && App.edition.pronosOpenAt ? `Les pronostics ${opensText(section).replace('Ouvre', 'ouvrent')}. En attendant, découvre les candidates !` : 'Ça ouvre à la fin du compte à rebours. En attendant, découvre les candidates !');
        if (App.started) return;
        section = 'une';
    }
    App.current = section;
    document.body.classList.toggle('off-une', section !== 'une');
    document.querySelectorAll('.section').forEach(s => s.classList.toggle('active', s.id === section));
    document.querySelectorAll('.nav-btn').forEach(b => {
        const on = b.dataset.go === section;
        b.classList.toggle('active', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const bar = $('prono-bar');
    if (bar && section !== 'pronostics') bar.hidden = true;
    window.scrollTo({ top: 0 });
    if (push && location.hash !== `#${section}`) history.pushState({ section }, '', `#${section}`);
    if (typeof updateBlindBanner === 'function' && typeof Blind !== 'undefined') updateBlindBanner(Blind.data);
    if (typeof updateKaraokeBanner === 'function') updateKaraokeBanner();
    if (typeof updatePiqueBanner === 'function') updatePiqueBanner();
    if (typeof updateTortillaBanner === 'function') updateTortillaBanner();
    if (typeof updateMiniBanner === 'function') updateMiniBanner();
    updatePhotoCta();
    if (section !== 'geo' && typeof geoLeave === 'function') geoLeave();
    const loader = App.loaders[section];
    if (!loader) return;
    // Un raté passager (serveur lent, réseau qui saute) : on retente une fois sans rien dire
    const run = () => Promise.resolve().then(loader);
    run().catch(() => new Promise(r => setTimeout(r, 1500)).then(() => { if (App.current === section) return run(); }))
        .catch(err => toast(errorText(err), 'error'));
}

document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-go]');
    if (target) { e.preventDefault(); go(target.dataset.go); }
});
window.addEventListener('popstate', () => go((location.hash || '#une').slice(1), { push: false }));

// ---------- Score, rang, en-tête ----------

const plural = (n, word) => `${n} ${word}${Math.abs(n) > 1 ? 's' : ''}`;
const SEMI = () => Number(App.edition.semiFinalists) || 15;
const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);

async function refreshScore() {
    const [me, board] = await Promise.all([api('/api/me'), api('/api/leaderboard')]);
    if (!me.user || !Array.isArray(board)) throw new Error('Classement indisponible pour le moment.');
    App.user = me.user;
    App.score = me.score || {};
    App.leaderboard = board;
    const total = App.score.total_score || 0;
    const index = board.findIndex(p => p.user_id === App.user.id);
    const rank = index >= 0 ? index + 1 : null;
    $('header-score').textContent = `${total} pt${total > 1 ? 's' : ''}`;
    $('header-rank').textContent = rank ? `· ${ordinal(rank)}` : '';
    $('une-score').textContent = total;
    $('une-rank').textContent = rank ? ordinal(rank) : '–';
    return { total, rank };
}

async function refreshOfficial() {
    App.official = await api('/api/official-results');
    return App.official;
}

// ---------- La Une ----------

function electionDate() {
    const day = App.edition.electionDate || '2026-12-12';
    return new Date(`${day}T21:10:00+01:00`);
}

function renderCountdown() {
    const diff = electionDate() - Date.now();
    const v = $('une-countdown');
    const l = $('une-countdown-label');
    if (App.official.current_step >= 3) { v.textContent = '👑'; l.textContent = 'Couronnée'; return; }
    if (diff <= 0) { v.textContent = 'Live'; l.textContent = 'Ce soir'; return; }
    const days = Math.floor(diff / 86400000);
    if (days >= 1) { v.textContent = days; l.textContent = days > 1 ? 'Jours' : 'Jour'; return; }
    const hours = Math.floor(diff / 3600000);
    v.textContent = hours >= 1 ? `${hours}h` : `${Math.max(1, Math.floor(diff / 60000))}'`;
    l.textContent = 'Avant le show';
}

async function loadUne() {
    const preview = isPreview();
    renderPreview();
    // Avant l'ouverture, les jeux ne répondent pas encore : rien à charger, sauf les pronostics s'ils sont déjà ouverts
    const [pronos, cg, myPhoto] = preview
        ? [isLocked('pronostics') ? null : await api('/api/pronostics'), {}, {}]
        : await Promise.all([
            api('/api/pronostics'),
            api('/api/culture-g/progress'),
            api('/api/costume/my-photo')
        ]);
    App.pronos = pronos;
    App.pronosLoaded = Boolean(pronos) || !isLocked('pronostics');
    updatePhotoCta();
    await refreshScore().catch(() => {});
    const s = App.score || {};

    $('une-pseudo').textContent = App.user.pseudo;
    renderWhereLine();
    renderTeamCard();

    // Couverture : ma future Miss France, sinon une candidate au hasard (fixe pour la journée)
    const or = pronos?.prono_or;
    const featured = or ? candByName(or) : App.candidates[new Date().getDate() % Math.max(1, App.candidates.length)];
    if (featured) $('une-cover-photo').src = featured.photo;
    $('une-cover-line').textContent = or
        ? `Mon pronostic d'or : Miss ${regionOf(or)}`
        : `${App.candidates.length} candidates, une seule couronne`;
    const step = App.official.current_step;
    $('une-cover-tag').textContent = ['Le jeu du comité', `Top ${SEMI()} dévoilé`, 'Top 5 dévoilé', 'Miss France est élue'][step] || 'Le jeu du comité';
    if (step >= 3 && App.official.classement_final[0]) {
        const winner = candByName(App.official.classement_final[0]);
        if (winner) $('une-cover-photo').src = winner.photo;
        $('une-cover-line').textContent = `${App.official.classement_final[0]}, Miss France ${App.edition.year}`;
    }
    renderCountdown();
    $('replay-reveal').hidden = step === 0;

    const top15Count = pronos?.top15?.length || 0;
    const miniPts = (kind) => (typeof Mini !== 'undefined' && Mini.data && Mini.data.stats ? Mini.data.stats[kind].points : null);
    const items = [
        { go: 'candidates', title: 'Les candidates', sub: `${App.candidates.length} portraits : photos et biographies`, pts: null },
        { go: 'pronostics', title: 'Les pronostics', sub: step >= 1 ? 'Résultats en cours' : photoOpen() ? `Pré-sélection ouverte${pronos?.photo_picks?.length ? ` · ${pronos.photo_picks.length}/${App.edition.photoProno.picks} coups de cœur` : ''}` : (top15Count ? `Top ${SEMI()} : ${top15Count}/${SEMI()}${pronos.prono_or ? ' · prono d\'or choisi' : ''}` : 'Pas encore commencé'), pts: s.pronostics_score },
        { go: 'culture-g', title: 'La Culture G', sub: cg.totalAnswers ? `${cg.totalAnswers}/${cg.totalQuestions} réponses` : 'Le vrai test des candidates', pts: s.culture_g_score },
        ...(isAway() && !blindRoom() ? [] : [{ go: 'blind', title: 'Le blind test', sub: blindRoom() ? `En direct, avec ${blindRoom().name}${blindRoom().host ? ` · animé par ${blindRoom().host}` : ''}` : `En direct, à ${placeName()}`, pts: s.blind_points }]),
        ...(isAway() ? [] : [{ go: 'karaoke', title: 'Miss Karaoké', sub: `On chante, le public note · à ${placeName()}`, pts: s.karaoke_points }]),
        ...(isAway() || !App.edition.pique ? [] : [{ go: 'pique', title: App.edition.pique.name, sub: `${App.edition.pique.count} sauces de plus en plus fortes · tout le monde joue à chaque alerte`, pts: s.pique_points }]),
        ...(isAway() || !App.edition.tortilla ? [] : [{ go: 'tortilla', title: App.edition.tortilla.name, sub: `Duels tirés au sort · ${App.edition.tortilla.points} pts la victoire`, pts: s.tortilla_points }]),
        ...(!App.edition.mini ? [] : [
            { go: 'p4', title: 'Puissance 4', sub: `Défie qui tu veux, même à distance · classement à part, hors total`, pts: miniPts('p4') },
            { go: 'geo', title: 'Géo express', sub: 'Dix villes à situer · en solo ou en duel', pts: miniPts('geo') }
        ]),
        ...(!hasCostume() ? [] : [{ go: 'costume', title: 'Le meilleur costume', sub: myPhoto.photo ? (myPhoto.isPublic ? 'Mon look est en ligne' : 'Mon look est privé') : 'Poster mon look', pts: s.defis_score }]),
        { go: 'leaderboard', title: 'Le palmarès', sub: 'Le classement du comité', pts: null }
    ];
    $('une-toc').innerHTML = items.map((it, i) => {
        const locked = isLocked(it.go);
        return `
        <li><button type="button" class="toc-item" data-go="${it.go}">
            <span class="toc-num">${String(i + 1).padStart(2, '0')}</span>
            <span class="toc-body"><span class="toc-title">${escapeHtml(it.title)}</span><span class="toc-sub">${escapeHtml(locked ? opensText(it.go) : it.sub)}</span></span>
            <span class="toc-pts">${locked ? 'Bientôt' : it.pts === null || it.pts === undefined ? ARROW : `${it.pts} pts`}</span>
        </button></li>`;
    }).join('');
    markLocked();
}

// Grand compte à rebours de la Une, tant que l'admin n'a pas ouvert les jeux
function renderPreview() {
    const box = $('une-preview');
    const preview = isPreview();
    box.hidden = !preview;
    $('une-preview-hint').hidden = !preview;
    $('une-stats').hidden = preview;
    if (!preview) return;
    $('une-preview-what').textContent = isLocked('pronostics')
        ? (App.edition.pronosOpenAt ? `Les pronostics ${opensText('pronostics').replace('Ouvre', 'ouvrent')}. Les jeux s'ouvriront à la fin du compte à rebours.` : "Les pronostics et les jeux s'ouvriront à la fin du compte à rebours.")
        : "Les pronostics sont ouverts : commence par tes coups de cœur sur photo. Les jeux s'ouvriront à la fin du compte à rebours.";
    const diff = electionDate() - Date.now();
    const over = diff <= 0;
    box.classList.toggle('live', over);
    $('une-preview-caption').textContent = over ? "C'est l'heure : le comité ouvre d'un instant à l'autre" : "Avant l'ouverture des jeux";
    if (over) return;
    const pad = (n) => String(n).padStart(2, '0');
    const days = Math.floor(diff / 86400000);
    $('pv-d').textContent = days;
    $('pv-d-l').textContent = days > 1 ? 'Jours' : 'Jour';
    $('pv-h').textContent = pad(Math.floor(diff / 3600000) % 24);
    $('pv-m').textContent = pad(Math.floor(diff / 60000) % 60);
    $('pv-s').textContent = pad(Math.floor(diff / 1000) % 60);
}
App.loaders.une = loadUne;

// ---------- Inviter (QR code) ----------

function openInvite() {
    const url = `${location.origin}/`;
    const { el } = openModal(`
        ${modalTop('Inviter au comité')}
        <h2 class="headline">Rejoins le <em>jury</em></h2>
        <div class="qr-box">
            <img src="/api/invite-qr.svg" alt="QR code vers ${escapeHtml(url)}" width="300" height="300">
            <span class="qr-url">${escapeHtml(url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span>
            ${App.partyCode ? `<p class="qr-code-line">Mot de passe de la soirée : <strong>${escapeHtml(App.partyCode)}</strong></p>` : ''}
            <p class="hint">Fais scanner ce code avec l'appareil photo du téléphone, ou envoie le lien. Chacun entre son nom ou un pseudo, puis le mot de passe de la soirée.</p>
        </div>
        <button type="button" class="btn btn-blue btn-block btn-between" data-share><span>Envoyer le lien</span>${ARROW}</button>
    `);
    el.querySelector('[data-share]').addEventListener('click', async () => {
        const text = `Rejoins le comité parallèle Miss France ${App.edition.year} : pronostics, jeux et costumes !${App.partyCode ? ` Mot de passe : ${App.partyCode}` : ''}`;
        if (navigator.share) {
            try { await navigator.share({ title: 'Miss France — Comité parallèle', text, url }); } catch { /* annulé */ }
        } else {
            try { await navigator.clipboard.writeText(url); toast('Lien copié !', 'success'); } catch { toast(url); }
        }
    });
}

// ---------- Installer l'appli (PWA) ----------

let installPrompt = null;
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    $('open-install').hidden = false;
});
window.addEventListener('appinstalled', () => { $('open-install').hidden = true; toast('Appli installée !', 'success'); });

async function openInstall() {
    if (installPrompt) {
        installPrompt.prompt();
        const choice = await installPrompt.userChoice.catch(() => null);
        if (choice?.outcome === 'accepted') $('open-install').hidden = true;
        installPrompt = null;
        return;
    }
    openModal(`
        ${modalTop("Installer l'appli")}
        <h2 class="headline">Sur ton <em>écran d'accueil</em></h2>
        <ol class="rules">
            <li><span>1. Touche le bouton <strong>Partager</strong> de Safari (le carré avec une flèche)</span></li>
            <li><span>2. Choisis <strong>Sur l'écran d'accueil</strong></span></li>
            <li><span>3. Touche <strong>Ajouter</strong> : l'icône Miss France apparaît</span></li>
        </ol>
    `);
}

// ---------- Son & vibrations (réglage) ----------

function fxEnabled() {
    try { return localStorage.getItem('mf-fx') !== 'off'; } catch { return true; }
}
function renderFxToggle() {
    $('sound-toggle').textContent = `Son & vibrations : ${fxEnabled() ? 'activés' : 'coupés'}`;
}

// ---------- Démarrage ----------

async function loadEdition() {
    try { App.edition = await api('/api/edition'); } catch { /* valeurs par défaut */ }
    const e = App.edition;
    document.querySelectorAll('.edition-year').forEach(el => { el.textContent = e.year; });
    const semi = Number(e.semiFinalists) || 15;
    document.querySelectorAll('.semi-n').forEach(el => { el.textContent = semi; });
    document.querySelectorAll('.rules-max').forEach(el => { el.textContent = semi * 5 + 280 + (e.photoProno ? e.photoProno.maxPoints : 0) + (e.pique ? e.pique.maxPoints : 0) + 0; });
    if (e.photoProno) {
        $('rules-photo').hidden = false;
        $('rules-photo-n').textContent = e.photoProno.picks;
        $('rules-photo-pts').textContent = `${e.photoProno.points.semi} · ${e.photoProno.points.top5} · ${e.photoProno.points.miss}`;
    }
    if (e.mini) {
        $('rules-mini').hidden = false;
        $('rules-mini-pts').textContent = 'hors total';
    }
    if (e.pique) {
        document.querySelectorAll('.pique-count').forEach(el => { el.textContent = e.pique.count; });
        $('rules-pique').hidden = false;
        $('rules-pique-pts').textContent = `jusqu'à ${e.pique.maxPoints}`;
    }
    if (e.tortilla) {
        $('rules-tortilla').hidden = false;
        $('rules-tortilla-pts').textContent = `${e.tortilla.points} pts`;
        $('rules-max-label').textContent = 'Maximum possible, hors duels de tortilla';
    }
    document.querySelectorAll('.culture-g-label').forEach(el => { el.textContent = e.cultureGLabel; });
    if (e.electionDate) {
        const d = new Date(`${e.electionDate}T12:00:00`);
        $('une-date').textContent = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    document.title = `Miss France ${e.year} — Comité parallèle`;
    renderTheme(e.theme);
    if (e.place) document.querySelectorAll('.place-name').forEach(el => { el.textContent = e.place; });
}

// ---------- Sur place ou ailleurs ----------

const placeName = () => App.edition.place || 'la soirée';
const teamInfo = (key) => (App.edition.teams || []).find(t => t.key === key) || null;

// Carte « ton équipe » sur la Une, et annonce plein écran la première fois
function renderTeamCard() {
    const t = App.user.isAdmin ? null : teamInfo(App.user.team);
    const card = $('une-team');
    card.hidden = !t;
    if (!t) return;
    card.className = `team-card team-${t.key}`;
    $('une-team-name').textContent = t.name;
    $('une-team-motto').textContent = t.motto || '';
    let seen = null;
    try { seen = localStorage.getItem('mf-team-seen'); } catch { /* stockage indisponible */ }
    if (seen === `${App.user.id}:${t.key}`) return;
    try { localStorage.setItem('mf-team-seen', `${App.user.id}:${t.key}`); } catch { /* ignoré */ }
    openModal(`
        ${modalTop('Le tirage au sort')}
        <div class="team-reveal team-${t.key}">
            <p class="kicker">Tu rejoins</p>
            <h2 class="team-reveal-name">${escapeHtml(t.name)}</h2>
            <p class="team-reveal-motto">${escapeHtml(t.motto || '')}</p>
        </div>
        <p class="hint">Les équipes sont tirées au hasard, à effectifs égaux. Tes points comptent pour ton équipe, et des épreuves collectives viendront départager les deux camps pendant la soirée.</p>
        <button type="button" class="btn btn-block" data-close>C'est parti</button>`);
    if (window.MFX) window.MFX.fanfare();
}
const isAway = () => Boolean(App.user) && !App.user.isAdmin && App.user.location === 'away';

// Les jeux qui se jouent sur place n'existent pas pour un joueur à distance : ni rubrique, ni bandeau,
// ni onglet du palmarès, ni ligne du règlement (tout ce qui porte `data-onsite` est masqué par la feuille de style).
const ONSITE_SECTIONS = ['blind', 'karaoke', 'pique', 'tortilla'];
// Exception : une communauté à distance peut avoir sa salle de blind test (App.user.room, donné par le serveur)
const blindRoom = () => (App.user && App.user.room ? (App.edition.blindRooms || []).find(r => r.id === App.user.room) || null : null);
const offLimits = (section) => isAway() && ONSITE_SECTIONS.includes(section) && !(section === 'blind' && blindRoom());
function syncAway() {
    const away = isAway();
    document.body.classList.toggle('is-away', away);
    document.body.classList.toggle('has-room', Boolean(blindRoom()));
    const e = App.edition || {};
    const semi = Number(e.semiFinalists) || 15;
    // À distance : sans les deux blind tests (30), le karaoké (15) ni les sauces
    const max = semi * 5 + 280 + (e.photoProno ? e.photoProno.maxPoints : 0) + (e.pique ? e.pique.maxPoints : 0) + 0 - (away ? (blindRoom() ? 15 : 45) + (e.pique ? e.pique.maxPoints : 0) : 0);
    document.querySelectorAll('.rules-max').forEach(el => { el.textContent = max; });
    $('rules-max-label').textContent = e.tortilla && !away ? 'Maximum possible, hors duels de tortilla' : 'Maximum possible';
    if (offLimits(App.current)) go('une');
}

// Communautés de l'édition (editions/2027.js) et celle du joueur
const communityList = () => (App.edition && App.edition.communities) || [];
const communityName = (key) => (communityList().find(c => c.key === key) || {}).name || '';
// Le concours de costume est fermé aux communautés qui n'ont pas cette épreuve
const hasCostume = () => {
    if (!App.user || App.user.isAdmin) return true;
    const c = communityList().find(x => x.key === App.user.community);
    return !c || c.games.includes('costume');
};
function syncCostume() {
    const open = hasCostume();
    document.querySelectorAll('[data-go="costume"]').forEach(b => { b.hidden = !open; });
    if (!open && App.current === 'costume') go('une');
}

function renderWhereLine() {
    const line = $('une-where');
    if (App.user.isAdmin || (!App.user.location && !App.user.community)) { line.hidden = true; return; }
    $('une-where-text').textContent = App.user.community
        ? `Ta communauté : ${communityName(App.user.community)}.`
        : (App.user.location === 'home' ? `Tu regardes l'élection à ${placeName()}.` : `Tu regardes l'élection ailleurs qu'à ${placeName()}.`);
    line.hidden = false;
}

// Fenêtre de choix : obligatoire à la première visite, puis accessible depuis la Une
function askWhere({ required = false } = {}) {
    return new Promise((resolve) => {
        const { el, close } = openModal(`
            ${required ? '<div class="modal-top"><p class="kicker">Avant de commencer</p></div>' : modalTop('Mon lieu')}
            <h2 class="headline">À quelle <em>communauté</em> appartiens-tu ?</h2>
            <p class="hint">Chaque communauté a son propre classement. Les jeux en direct se jouent sur place, à Jarrie.</p>
            <div class="where-options where-options-3">
                ${communityList().map(c => `<button type="button" class="where-btn ${App.user.community === c.key ? 'active' : ''}" data-pick="${escapeHtml(c.key)}"><span class="serif">${escapeHtml(c.name)}</span><span class="small">${escapeHtml(c.blurb || '')}</span></button>`).join('')}
            </div>`, { onClose: () => resolve() });
        el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', async () => {
            try {
                const data = await api('/api/me/location', { method: 'POST', body: { community: b.dataset.pick } });
                App.user.location = data.location;
                App.user.community = data.community || null;
                App.user.team = data.team || null;
                try { localStorage.setItem('mf-community', data.community || ''); } catch { /* ignoré */ }
                close();
                renderWhereLine();
                renderTeamCard();
                syncAway();
                syncCostume();
                const loader = App.loaders[App.current];
                if (loader) Promise.resolve(loader()).catch(() => {});
            } catch (err) { toast(err.message, 'error'); }
        }));
    });
}

// Thème de la soirée : carte sur la Une, dress code au règlement, rappel dans les looks
function renderTheme(t) {
    if (!t) return;
    document.querySelectorAll('.theme-name').forEach(el => { el.textContent = t.name; });
    document.querySelectorAll('.theme-inline').forEach(el => { el.hidden = false; });
    $('une-theme-name').textContent = t.name;
    $('une-theme-tagline').textContent = t.tagline || '';
    $('une-theme').hidden = false;
    $('rules-theme-intro').textContent = t.intro || '';
    $('rules-theme-list').innerHTML = (t.rules || []).map((r, i) => `
        <li><span class="dress-num">${String(i + 1).padStart(2, '0')}</span>
            <span class="dress-body"><span class="dress-title">${escapeHtml(r.title)}</span><span class="dress-text">${escapeHtml(r.text)}</span></span></li>`).join('');
    $('rules-theme').hidden = false;
}

document.addEventListener('DOMContentLoaded', async () => {
    try {
        await loadEdition();
        const me = await api('/api/me');
        App.user = me.user;
        App.score = me.score;
        App.partyCode = me.partyCode;
        $('admin-btn').hidden = !App.user.isAdmin;
        $('stats-btn').hidden = !App.user.isAdmin;
        syncAway();
        syncCostume();
        [App.candidates] = await Promise.all([api('/api/candidates'), refreshOfficial()]);
    } catch (err) {
        if (err.message !== 'Session expirée') toast(err.message, 'error');
        return;
    }

    $('logout-btn').addEventListener('click', async () => {
        await fetch('/api/logout', { method: 'POST' }).catch(() => {});
        location.href = '/';
    });
    $('open-invite').addEventListener('click', openInvite);
    $('une-where-change').addEventListener('click', () => askWhere());
    $('replay-reveal').addEventListener('click', () => window.Live && window.Live.replay().catch(err => toast(err.message, 'error')));
    $('open-install').addEventListener('click', openInstall);
    $('open-cover').addEventListener('click', () => window.openCoverStudio && window.openCoverStudio());
    $('sound-toggle').addEventListener('click', () => {
        try { localStorage.setItem('mf-fx', fxEnabled() ? 'off' : 'on'); } catch { /* stockage indisponible */ }
        renderFxToggle();
        if (fxEnabled() && window.MFX) window.MFX.ding();
    });
    renderFxToggle();
    if (isIOS() && !isStandalone()) $('open-install').hidden = false;
    setInterval(renderCountdown, 30000);
    let pronosWereLocked = isLocked('pronostics');
    setInterval(() => {
        if (!isPreview()) return;
        if (App.current === 'une') renderPreview();
        // À l'heure d'ouverture des pronostics, la rubrique se déverrouille sans recharger la page
        if (pronosWereLocked && !isLocked('pronostics')) {
            pronosWereLocked = false;
            markLocked();
            if (App.current === 'une') loadUne().catch(() => {});
        }
    }, 1000);
    markLocked();

    refreshScore().catch(() => {});
    go((location.hash || '#une').slice(1), { push: false });
    App.started = true;
    document.dispatchEvent(new CustomEvent('app:ready'));
    // Page restée ouverte pendant une mise à jour : on propose de recharger (sans le faire d'office,
    // pour ne pas perdre une saisie ou un enregistrement en cours)
    $('update-banner').addEventListener('click', () => location.reload());
    // Même vérification pour l'ouverture (ou la fermeture) des jeux par l'admin : là, on recharge tout de suite
    const checkEdition = () => {
        if (document.visibilityState !== 'visible') return;
        fetch('/api/edition').then(r => (r.ok ? r.json() : null)).then(e => {
            if (!e) return;
            if (!App.user.isAdmin && Boolean(e.open) !== Boolean(App.edition.open)) return location.reload();
            if (e.build && App.edition.build && e.build !== App.edition.build) $('update-banner').hidden = false;
        }).catch(() => {});
    };
    setInterval(checkEdition, 20000);
    document.addEventListener('visibilitychange', checkEdition);
    // Compte créé avant l'ajout de la question : on la pose une fois
    if (!App.user.isAdmin && !App.user.community) askWhere({ required: true });

    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
});
