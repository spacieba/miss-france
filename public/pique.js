/* ============================================================
   Ça pique : des piments de plus en plus forts, sans tirage au sort
   L'admin démarre la soirée ; ensuite l'appli lance une alerte toute seule, de temps en temps.
   Chaque alerte ouvre une manche de quelques minutes où tout le monde peut jouer : chacun tente son
   piment suivant (chacun grimpe sa propre échelle) et déclare lui-même s'il a tenu ; l'admin peut corriger.
   L'alerte est annoncée en plein écran dans l'appli ouverte, et par notification sur les téléphones
   qui les ont activées (même appli fermée).
   ============================================================ */

const Pique = { data: null, key: '', admin: null, adminKey: '', lastResolved: undefined, points: undefined, subscribed: false, busy: false };

const pEl = (id) => document.getElementById(id);
const pPts = (n) => `${n} pt${n > 1 ? 's' : ''}`;
const piqueOn = () => Boolean(App.edition.pique) && !isAway() && !isLocked('pique');
const pepperLine = (p) => `Piment n° ${p.level} · ${escapeHtml(p.name)}`;

// ---------- Notifications push ----------

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushNeedsInstall = () => !pushSupported() && isIOS() && !isStandalone();

function vapidKeyBytes(base64) {
    const padded = (base64 + '='.repeat((4 - base64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

// Abonne ce téléphone (en demandant la permission si `ask`) et l'enregistre sur le serveur
async function enablePush({ ask = true } = {}) {
    const key = App.edition.pushKey;
    if (!key || !pushSupported()) return false;
    if (Notification.permission === 'default') {
        if (!ask) return false;
        await Notification.requestPermission();
    }
    if (Notification.permission !== 'granted') return false;
    const reg = await navigator.serviceWorker.ready;
    const options = { userVisibleOnly: true, applicationServerKey: vapidKeyBytes(key) };
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
        try { sub = await reg.pushManager.subscribe(options); } catch (err) {
            // Ancien abonnement lié à une autre clé : on repart de zéro
            const old = await reg.pushManager.getSubscription();
            if (!old) throw err;
            await old.unsubscribe();
            sub = await reg.pushManager.subscribe(options);
        }
    }
    await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
    Pique.subscribed = true;
    return true;
}

// Carte « active les notifications » (rubrique et Une) : son contenu dépend de ce que le téléphone sait faire
function pushCardHtml() {
    if (!App.edition.pushKey) return '';
    const what = (App.edition.pique || App.edition.tortilla) && !isAway() ? 'Compte à rebours, annonces du comité, et les alertes de la soirée.' : 'Compte à rebours du matin et annonces du comité.';
    const card = (text, button) => `<div class="pq-notif"><p><strong>Les notifications du comité.</strong> ${what} ${text}</p>${button}</div>`;
    if (pushNeedsInstall()) {
        return card("Sur iPhone, les notifications ne marchent qu'une fois l'appli installée sur l'écran d'accueil.",
            '<button type="button" class="btn btn-sm" data-pq-install>Installer l\'appli</button>');
    }
    if (!pushSupported()) return '<p class="hint">Ce navigateur ne sait pas recevoir de notifications : garde l\'appli ouverte, les annonces s\'y affichent en grand.</p>';
    if (Notification.permission === 'denied') return '<p class="hint">Les notifications sont bloquées pour ce site dans les réglages du téléphone. Garde l\'appli ouverte : les annonces s\'y affichent en grand.</p>';
    if (Notification.permission === 'granted' && Pique.subscribed) return '<p class="hint k-status ok pq-notif-ok">Notifications activées sur ce téléphone.</p>';
    return card('Elles arrivent sur ton téléphone, même verrouillé.',
        '<button type="button" class="btn btn-sm" data-pq-notif>Activer les notifications</button>');
}

function renderUneNotif() {
    const box = pEl('une-notif');
    if (!box) return;
    // En haut de la Une : le bouton tant que ce n'est pas fait, puis une simple ligne de confirmation
    const show = Boolean(App.edition.pushKey)
        && (pushNeedsInstall() || (pushSupported() && Notification.permission !== 'denied'));
    box.hidden = !show;
    box.innerHTML = show ? pushCardHtml() : '';
}

async function onPushButton(button) {
    button.disabled = true;
    try {
        const ok = await enablePush();
        toast(ok ? 'Notifications activées !' : 'Notifications refusées : tu ne verras les annonces que dans l\'appli ouverte.', ok ? 'success' : '');
    } catch (err) { toast('Impossible d\'activer les notifications sur ce téléphone.', 'error'); }
    renderUneNotif();
    if (App.current === 'pique' && Pique.data) renderPique();
}

// ---------- Annonce plein écran d'une alerte ----------

const pqSeen = () => { try { return Number(localStorage.getItem('mf-pique-seen')) || 0; } catch { return 0; } };
const pqMarkSeen = (id) => { try { localStorage.setItem('mf-pique-seen', String(id)); } catch { /* ignoré */ } };

// Temps restant dans la manche (l'heure du serveur fait foi, pas celle du téléphone)
const pqLeftMin = (r) => Math.max(1, Math.ceil((r.closesAt - r.now) / 60000));
const pqLeftText = (r) => { const m = pqLeftMin(r); return m <= 1 ? 'moins d\'une minute' : `${m} minutes`; };
// Est-ce que je peux encore goûter un piment ?
const pqCanPlay = (d) => Boolean(d.me && !d.me.out && d.me.next);

function closePiqueAnnounce() {
    const el = document.querySelector('.pq-announce:not(.tt-announce)');
    if (!el) return;
    el.remove();
    if (!document.querySelector('.reveal, .modal')) document.body.style.overflow = '';
}

function announcePique(d) {
    closePiqueAnnounce();
    const r = d.round;
    const p = pqCanPlay(d) ? d.me.next : null;
    const el = document.createElement('div');
    el.className = 'reveal pq-announce';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Alerte Ça pique');
    el.innerHTML = `
        <div class="reveal-inner">
            <div class="reveal-flash">
                <span class="live">Ça pique</span>
                <button type="button" class="modal-close" data-close aria-label="Fermer">${CLOSE_ICON}</button>
            </div>
            <p class="kicker">Alerte · manche n° ${r.n}</p>
            <h1 class="reveal-title">Tout le monde <em>à table</em></h1>
            <div class="reveal-gain win">
                <span class="big">🌶️</span>
                <span class="txt">${p ? `<strong>${pepperLine(p)}</strong>${p.heat ? `<br>${escapeHtml(p.heat)}` : ''}<br>+${pPts(p.points)} si tu tiens le coup.` : '<strong>Chacun goûte son piment suivant</strong><br>Pas de tirage au sort : joue qui veut.'}</span>
            </div>
            <p class="hint">${App.user.isAdmin ? `À toi de servir les piments. Chacun déclare son résultat sur son téléphone pendant ${pqLeftText(r)} ; tu peux corriger depuis la télécommande.` : p ? `Pas de tirage au sort : tout le monde peut jouer pendant ${pqLeftText(r)}. Va chercher ton piment auprès de l'organisateur, puis dis ici si tu as tenu.` : 'Tu ne joues pas cette manche : encourage les autres (ou pas).'}</p>
            <button type="button" class="btn btn-block btn-between" data-open><span>${App.user.isAdmin ? 'Ouvrir la télécommande' : p ? 'Je joue' : 'Voir le jeu'}</span>${ARROW}</button>
        </div>`;
    el.querySelector('[data-close]').addEventListener('click', closePiqueAnnounce);
    el.querySelector('[data-open]').addEventListener('click', () => { closePiqueAnnounce(); go('pique'); });
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    el.querySelector('[data-open]').focus();
    if (p) MFX.fanfare(); else MFX.ding();
}

// ---------- Écran de tout le monde ----------

// « Léa et Tom ont tenu · Max a calé »
function pqRoundSummary(results) {
    const names = (status) => results.filter(x => x.status === status).map(x => `<strong>${escapeHtml(x.pseudo)}</strong>`);
    const list = (a) => a.length > 1 ? `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}` : a[0];
    const ok = names('success');
    const ko = names('fail');
    return [ok.length ? `${list(ok)} ${ok.length > 1 ? 'ont' : 'a'} tenu` : '', ko.length ? `${list(ko)} ${ko.length > 1 ? 'ont' : 'a'} calé` : ''].filter(Boolean).join(' · ');
}

function renderPique() {
    const d = Pique.data;
    const box = pEl('pique-body');
    if (!d || !d.enabled) { box.innerHTML = '<p class="empty">Pas de piments cette année.</p>'; return; }
    if (d.away) {
        pEl('pique-kicker').textContent = 'Sur place uniquement';
        box.innerHTML = `<div class="blind-wait"><h2 class="subhead">Ça pique se joue <em>à ${escapeHtml(placeName())}</em></h2>
            <p class="hint">Les piments se dégustent dans le salon : impossible d'y participer à distance. Les pronostics, la Culture G et le concours de costumes, eux, sont ouverts à tout le monde.</p></div>`;
        return;
    }
    const r = d.round;
    const me = d.me;
    const total = d.peppers.length;
    pEl('pique-kicker').textContent = r ? `Manche n° ${r.n}` : d.status === 'running' ? 'Soirée en cours' : d.status === 'paused' ? 'En pause' : 'En attente';
    pEl('pique-score').textContent = me ? pPts(me.points) : '–';

    let top;
    if (r) {
        // Mon piment de la manche : celui que j'ai déclaré, sinon mon prochain
        const p = r.pepper || (pqCanPlay(d) ? me.next : null);
        let action = '';
        if (r.mine) {
            action = `<p class="banner ${r.mine === 'success' ? 'success' : ''}"><span>${r.mine === 'success' ? `Tu as tenu le piment n° ${p.level} : <strong>+${pPts(p.points)}</strong>.` : `Tu as calé sur le piment n° ${p.level}. Tu le retenteras à la prochaine alerte.`}</span></p>
                <button type="button" class="btn-link" data-pq-play="none">Erreur ? Effacer ma réponse</button>`;
        } else if (p) {
            action = `<button type="button" class="btn btn-blue btn-block btn-between" data-pq-play="success"><span>Je l'ai mangé : +${pPts(p.points)}</span>${ARROW}</button>
                <div style="height: 10px;"></div>
                <button type="button" class="btn btn-ghost btn-block btn-between" data-pq-play="fail"><span>J'ai calé</span>${ARROW}</button>
                <p class="hint" style="margin-top: 10px;">${App.user.isAdmin ? 'L\'organisateur joue aussi : sers-toi, et réponds honnêtement.' : 'Va chercher ton piment auprès de l\'organisateur, puis réponds honnêtement : tout le monde te regarde.'} Tu ne joues pas cette manche ? Ne touche à rien.</p>`;
        } else if (me && me.out) {
            action = '<p class="hint">Tu t\'es retiré(e) du jeu : tu regardes les autres souffrir.</p>';
        } else if (me) {
            action = '<p class="hint">Tu as déjà tout goûté : il ne te reste qu\'à encourager les autres.</p>';
        }
        const others = r.results.length ? `<p class="banner"><span>Cette manche : ${pqRoundSummary(r.results)}.</span></p>` : '';
        top = `<div class="k-result big pq-current">
                <p class="kicker">Manche n° ${r.n} · tout le monde joue</p>
                <h3 class="k-winner">Ça pique !</h3>
                ${p ? `<p class="pq-pepper">${pepperLine(p)}</p>` : ''}
                <p class="small">${p ? `${p.heat ? `${escapeHtml(p.heat)} · ` : ''}+${pPts(p.points)} en jeu · ` : ''}encore ${pqLeftText(r)}</p>
            </div>
            ${action}${others}`;
    } else if (d.status === 'idle') {
        top = `<div class="blind-wait">
            <h2 class="subhead">La soirée n'a pas encore <em>démarré</em></h2>
            <p class="hint">Dès que l'organisateur lance la soirée, une alerte « Ça pique » tombe de temps en temps, sans prévenir. Pas de tirage au sort : à chaque alerte, tout le monde peut jouer et goûter son piment suivant. ${total} piments, du plus doux au plus fort.</p></div>`;
    } else {
        top = `<div class="blind-wait">
            ${d.status === 'running' ? '<div class="blind-pulse pq-pulse" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>' : ''}
            <h2 class="subhead">${d.status === 'running' ? 'La prochaine alerte peut tomber <em>à tout moment</em>' : 'Les alertes sont <em>en pause</em>'}</h2>
            <p class="hint">${d.status === 'running' ? 'Personne ne sait quand. À chaque alerte, tout le monde peut jouer.' : 'L\'organisateur les relancera.'} Quand ça tombe, ça s'affiche ici en grand${Pique.subscribed ? ' et ton téléphone sonne' : ''}.</p></div>`;
    }
    if (!r && d.previous) {
        top += `<p class="banner"><span>Manche n° ${d.previous.n} : ${d.previous.results.length ? pqRoundSummary(d.previous.results) : 'personne n\'a joué'}.</span></p>`;
    }

    const level = me ? me.level : 0;
    const ladder = `
        <h2 class="subhead">${me ? 'Mon <em>échelle</em>' : `Les <em>${total} piments</em>`}</h2>
        ${me ? `<p class="hint">${me.out ? 'Tu t\'es retiré(e) du jeu.' : level >= total ? 'Tu as tout goûté. Respect éternel du comité.' : `${level} piment${level > 1 ? 's' : ''} réussi${level > 1 ? 's' : ''} sur ${total}. À la prochaine alerte : le n° ${level + 1}.`}</p>` : ''}
        <ol class="pq-ladder">${d.peppers.map(p => {
            const done = me && p.level <= level;
            const next = me && !me.out && p.level === level + 1;
            return `<li class="${done ? 'done' : next ? 'next' : ''}"><span class="r">${p.level}</span>
                <span class="n">${escapeHtml(p.name)}${p.heat ? `<small>${escapeHtml(p.heat)}${next ? ' · ton prochain' : ''}</small>` : ''}</span>
                <span class="p">${done ? `✓ +${p.points}` : `+${pPts(p.points)}`}</span></li>`;
        }).join('')}</ol>
        ${me ? `<button type="button" class="btn-link" data-pq-out="${me.out ? '0' : '1'}" style="margin-top: 12px;">${me.out ? 'Finalement je joue : revenir dans la partie' : 'Je ne mange pas de piment : me retirer du jeu'}</button>` : ''}`;

    let rank = 0;
    const ranking = !d.ranking.length ? '' : `
        <h2 class="subhead">Le <em>classement</em> des piments</h2>
        <ol class="blind-rank-list">${d.ranking.map((x, i) => {
            if (i === 0 || x.points !== d.ranking[i - 1].points) rank = i + 1;
            return `<li class="${x.me ? 'me' : ''}"><span class="r">${rank}</span>
                <span class="n">${escapeHtml(x.pseudo)}${x.me ? ' <small>(toi)</small>' : ''} <small>· ${x.level}/${total}</small></span>
                <span class="p">${x.points}<small> pts</small></span></li>`;
        }).join('')}</ol>`;

    const history = !d.history.length ? '' : `
        <h2 class="subhead">Les <em>défis</em> de la soirée</h2>
        <ul class="rules">${d.history.map(h => `<li><span>${escapeHtml(h.pseudo)} · n° ${h.pepper.level} ${escapeHtml(h.pepper.name)}</span><strong>${h.status === 'success' ? `+${h.points}` : 'calé'}</strong></li>`).join('')}</ul>`;

    box.innerHTML = top + pushCardHtml() + ladder + ranking + history
        + '<p class="hint" style="margin-top: 16px;">Chaque piment réussi rapporte ses points au classement général. Un piment raté ou refusé ne coûte rien : on le retentera à la prochaine alerte.</p>';
}

async function refreshPique({ force = false } = {}) {
    const d = await api('/api/pique');
    Pique.data = d;
    if (!d.enabled || d.away) { if (App.current === 'pique') renderPique(); updatePiqueBanner(); return; }
    const r = d.round;
    const key = JSON.stringify([d.status, r && [r.n, r.mine, pqLeftMin(r), r.results.map(x => [x.id, x.status])], d.previous && [d.previous.n, d.previous.results.map(x => [x.id, x.status])], d.me, d.ranking.length, d.history.length, Pique.subscribed]);
    if (App.current === 'pique' && (force || key !== Pique.key)) { Pique.key = key; renderPique(); }

    // Nouvelle alerte : annonce plein écran (une seule fois par téléphone)
    if (r && r.openedAt !== pqSeen()) {
        pqMarkSeen(r.openedAt);
        announcePique(d);
    }
    if (!r) closePiqueAnnounce();
    // Les résultats des autres, au fil de la manche
    const shown = r ? r.results : d.previous ? d.previous.results : [];
    const marks = shown.map(x => `${x.id}:${x.status}`);
    if (Pique.lastResolved !== undefined) {
        shown.filter(x => !x.me && !Pique.lastResolved.includes(`${x.id}:${x.status}`)).forEach(x => {
            if (x.status === 'success') { toast(`${x.pseudo} a tenu le piment n° ${x.pepper.level} !`, 'success'); MFX.good(); }
            else toast(`${x.pseudo} a calé sur le piment n° ${x.pepper.level}.`);
        });
    }
    Pique.lastResolved = marks;
    // Mes points ont bougé (ma réponse, ou une correction de l'organisateur)
    const points = d.me ? d.me.points : 0;
    if (Pique.points !== undefined && points !== Pique.points) refreshScore().catch(() => {});
    Pique.points = points;
    updatePiqueBanner();
}

// Le joueur déclare son résultat pour la manche en cours
async function playPique(button) {
    if (Pique.busy) return;
    const result = button.dataset.pqPlay;
    const p = Pique.data && Pique.data.me && Pique.data.me.next;
    Pique.busy = true; button.disabled = true;
    try {
        await api('/api/pique/play', { method: 'POST', body: { result } });
        if (result === 'success') { toast(p ? `Piment n° ${p.level} réussi : +${pPts(p.points)} !` : 'Piment réussi !', 'success'); MFX.fanfare(); confetti(70); }
        else if (result === 'fail') { toast('Raté pour cette fois. Tu le retenteras à la prochaine alerte.'); MFX.bad(); }
    } catch (err) { toast(err.message, 'error'); }
    Pique.busy = false;
    await refreshPique({ force: true }).catch(() => {});
    if (App.user.isAdmin) refreshPiqueAdmin({ force: true }).catch(() => {});
}

// Bandeau « manche en cours » sur les autres rubriques (tant que je n'ai pas répondu)
function updatePiqueBanner() {
    const banner = pEl('pique-banner');
    if (!banner) return;
    const d = Pique.data;
    const r = d && d.round;
    const concerned = r && (App.user.isAdmin || (pqCanPlay(d) && !r.mine));
    banner.hidden = !concerned || App.current === 'pique' || !piqueOn();
    if (r) pEl('pique-banner-text').textContent = pqCanPlay(d) && !r.mine ? `Ça pique : à toi de jouer (piment n° ${d.me.next.level})` : `Ça pique : manche n° ${r.n} en cours`;
}

// ---------- Télécommande (admin) ----------

function piqueNextText(a) {
    if (a.status !== 'running' || a.round) return '';
    if (!a.nextAt) return 'Prochaine alerte : en attente';
    const left = a.nextAt - a.now;
    if (left <= 0) return 'Prochaine alerte : imminente';
    return left < 60000 ? 'Prochaine alerte dans moins d\'une minute' : `Prochaine alerte dans environ ${Math.round(left / 60000)} min (toi seul le vois)`;
}

// Les résultats d'une manche, joueur par joueur, avec de quoi les corriger
function piqueResultsList(a) {
    const rows = a.players.filter(p => p.result || (!p.out && p.pepper));
    if (!rows.length) return '<p class="hint">Aucun joueur sur place pour l\'instant.</p>';
    const chip = (p, result, label) => `<button type="button" class="chip ${result === 'success' ? 'ok' : ''} ${p.result === result ? 'active' : ''}" data-pq-act="set" data-pq-user="${p.id}" data-pq-round="${a.editable}" data-pq-result="${p.result === result ? 'none' : result}" aria-pressed="${p.result === result}">${label}</button>`;
    return `<ul class="rules pq-results">${rows.map(p => `<li><span>${escapeHtml(p.pseudo)} <small class="muted">· n° ${p.pepper.level} ${escapeHtml(p.pepper.name)}</small></span>
        <span class="pq-set">${chip(p, 'success', 'Tenu')}${chip(p, 'fail', 'Calé')}</span></li>`).join('')}</ul>`;
}

function renderPiqueRemote() {
    const box = pEl('pique-remote');
    const a = Pique.admin;
    if (!box || !a || !a.enabled) return;
    const btn = (action, label, cls = 'btn-blue', extra = '') => `<button type="button" class="btn ${cls} btn-block btn-between" data-pq-act="${action}" ${extra}><span>${label}</span>${ARROW}</button>`;
    const status = a.round ? statusTag('Manche en cours', 'wait') : a.status === 'running' ? statusTag('Soirée en cours', 'ok') : a.status === 'paused' ? statusTag('En pause', 'wait') : statusTag('Soirée pas démarrée', '');
    const playing = a.players.filter(p => !p.out && p.level < a.total).length;
    const answered = a.players.filter(p => p.result).length;
    let body;
    if (a.round) {
        body = `
            <p class="blind-admin-song"><span class="serif">Manche n° ${a.round.n}</span><span>Tout le monde joue · encore ${pqLeftText({ closesAt: a.round.closesAt, now: a.now })}</span><span class="small muted">${answered} réponse${answered > 1 ? 's' : ''} · chacun déclare son résultat, tu peux corriger ci-dessous</span></p>
            ${piqueResultsList(a)}
            <div style="height: 12px;"></div>
            ${btn('close', 'Clore la manche maintenant', 'btn-ghost', `data-pq-round="${a.round.n}"`)}`;
    } else if (a.status === 'idle') {
        body = `
            <p class="hint">Démarre quand tu veux, même avant l'émission. Ensuite l'appli lance une alerte toute seule, ${a.min} à ${a.max} minutes après chaque manche. Pas de tirage au sort : à chaque alerte, les ${playing} joueur${playing > 1 ? 's' : ''} sur place peuvent tous jouer pendant ${a.window} minute${a.window > 1 ? 's' : ''}, et chacun déclare son résultat sur son téléphone.</p>
            ${btn('start', 'Démarrer la soirée')}`;
    } else {
        body = `
            <p class="kicker admin-blind-count" id="pq-next">${piqueNextText(a)}</p>
            ${a.status === 'paused' ? `${btn('resume', 'Reprendre les alertes')}<div style="height: 10px;"></div>` : ''}
            ${btn('alert', 'Lancer une alerte maintenant', a.status === 'paused' ? 'btn-ghost' : 'btn-blue')}
            ${a.status === 'running' ? '<button type="button" class="btn btn-ghost btn-sm" data-pq-act="pause" style="margin-top: 12px;">Mettre les alertes en pause</button>' : ''}`;
    }
    const fix = !a.round && a.editable ? `
        <details class="duel-past pq-details"><summary><span class="serif">Corriger la manche n° ${a.editable}</span><span class="small muted">${answered} réponse${answered > 1 ? 's' : ''}</span></summary>${piqueResultsList(a)}</details>` : '';
    const push = a.push
        ? `<p class="hint" style="margin: 0 0 8px;">${a.phones} personne${a.phones > 1 ? 's ont' : ' a'} activé les notifications. Les autres voient l'alerte seulement si l'appli est ouverte.</p>
           <button type="button" class="btn btn-ghost btn-sm" data-pq-act="test">Envoyer une notification de test</button>`
        : '<p class="hint" style="margin: 0;">Notifications push non configurées : l\'alerte s\'affiche seulement dans l\'appli ouverte.</p>';
    box.innerHTML = `
        ${status}
        <h3>La <em>télécommande</em></h3>
        ${body}${fix}
        <details class="duel-past pq-details"><summary><span class="serif">Le rythme des alertes</span><span class="small muted">${a.min} à ${a.max} min après chaque manche · ${a.window} min pour jouer</span></summary>
            <div class="pq-rhythm">
                <label>Une alerte entre <input type="number" class="input" id="pq-min" min="1" max="180" inputmode="numeric" value="${a.min}"></label>
                <label>et <input type="number" class="input" id="pq-max" min="1" max="180" inputmode="numeric" value="${a.max}"> minutes</label>
                <label>Une manche dure <input type="number" class="input" id="pq-window" min="1" max="180" inputmode="numeric" value="${a.window}"> minutes</label>
                <button type="button" class="btn btn-sm" data-pq-act="interval">Enregistrer</button>
            </div>
        </details>
        <details class="duel-past pq-details"><summary><span class="serif">Les notifications</span><span class="small muted">${a.push ? `${a.phones} téléphone${a.phones > 1 ? 's' : ''} prévenu${a.phones > 1 ? 's' : ''}` : 'Non configurées'}</span></summary>${push}</details>
        <details class="duel-past pq-details"><summary><span class="serif">Les joueurs</span><span class="small muted">${playing} en jeu · ${a.players.length} sur place</span></summary>
            <ul class="rules">${a.players.map(p => `<li><span>${escapeHtml(p.pseudo)} <small class="muted">· ${p.level}/${a.total} · ${pPts(p.points)}${p.out ? ' · retiré' : ''}</small></span>
                <button type="button" class="btn-link" data-pq-act="out" data-pq-user="${p.id}" data-pq-out="${p.out ? '0' : '1'}">${p.out ? 'Remettre' : 'Retirer'}</button></li>`).join('') || '<li><span>Aucun joueur sur place pour l\'instant.</span></li>'}</ul>
            ${a.status !== 'idle' || a.editable ? '<button type="button" class="btn btn-ghost btn-sm" data-pq-act="reset" style="margin-top: 12px;">Remettre Ça pique à zéro</button>' : ''}
        </details>`;
}

async function refreshPiqueAdmin({ force = false } = {}) {
    if (!App.user.isAdmin) return;
    const a = await api('/api/admin/pique');
    Pique.admin = a;
    if (!a.enabled) return;
    const key = JSON.stringify([a.status, a.round && [a.round.n, pqLeftMin({ closesAt: a.round.closesAt, now: a.now })], a.editable, a.min, a.max, a.window, a.phones, a.players.map(p => [p.id, p.level, p.out, p.result])]);
    if (force || key !== Pique.adminKey) {
        // Les volets ouverts le restent quand la télécommande se redessine toute seule
        const section = pEl('pique');
        const open = [...section.querySelectorAll('.pq-details')].map(x => x.querySelector('.serif').textContent).filter((t, i) => section.querySelectorAll('.pq-details')[i].open);
        Pique.adminKey = key; renderPiqueRemote();
        section.querySelectorAll('.pq-details').forEach(x => { if (open.includes(x.querySelector('.serif').textContent)) x.open = true; });
        return;
    }
    const next = pEl('pq-next');
    if (next) next.textContent = piqueNextText(a);
}

// ---------- Message libre de l'organisateur (onglet Admin) ----------

const AdminPush = { audience: 'all', info: null };

function renderAdminPush() {
    const box = pEl('admin-push');
    const i = AdminPush.info;
    if (!box || !i) return;
    const n = AdminPush.audience === 'home' ? i.home : i.all;
    box.innerHTML = `
        ${statusTag(i.enabled ? `${i.all} personne${i.all > 1 ? 's' : ''} joignable${i.all > 1 ? 's' : ''}` : 'Non configurées', i.enabled ? 'ok' : '')}
        <h3>Les <em>notifications</em></h3>
        <p class="hint">Chaque matin à 9 h, un compte à rebours part tout seul vers ceux qui ont activé les notifications. Tu peux aussi leur écrire quand tu veux.</p>
        ${i.enabled ? `
        <div class="duel-modes" role="group" aria-label="Destinataires">
            <button type="button" class="chip ${AdminPush.audience === 'all' ? 'active' : ''}" data-push-audience="all">Tout le monde (${i.all})</button>
            <button type="button" class="chip ${AdminPush.audience === 'home' ? 'active' : ''}" data-push-audience="home">Sur place (${i.home})</button>
        </div>
        <input type="text" class="input" id="admin-push-text" maxlength="160" placeholder="Ton message (160 caractères max)" autocomplete="off" style="width: 100%;" value="${escapeHtml(pEl('admin-push-text')?.value || '')}">
        <button type="button" class="btn btn-blue btn-block btn-between" id="admin-push-send" style="margin-top: 12px;" ${n ? '' : 'disabled'}><span>Envoyer la notification</span>${ARROW}</button>` : ''}`;
}

async function refreshAdminPush() {
    AdminPush.info = await api('/api/admin/push');
    renderAdminPush();
}

function initAdminPush() {
    const box = pEl('admin-push');
    if (!box || !App.user.isAdmin) return;
    const previous = App.loaders.admin;
    App.loaders.admin = async () => { refreshAdminPush().catch(() => {}); if (previous) return previous(); };
    if (App.current === 'admin') refreshAdminPush().catch(() => {});
    box.addEventListener('click', async (e) => {
        const chip = e.target.closest('[data-push-audience]');
        if (chip) { AdminPush.audience = chip.dataset.pushAudience; return renderAdminPush(); }
        const send = e.target.closest('#admin-push-send');
        if (!send || send.disabled) return;
        const message = pEl('admin-push-text').value.trim();
        if (!message) return toast('Écris ton message.', 'error');
        const who = AdminPush.audience === 'home' ? `aux ${AdminPush.info.home} personne(s) sur place` : `aux ${AdminPush.info.all} personne(s) joignables`;
        if (!confirm(`Envoyer cette notification ${who} ?\n\n« ${message} »`)) return;
        send.disabled = true;
        try {
            const data = await api('/api/admin/push', { method: 'POST', body: { message, audience: AdminPush.audience } });
            toast(data.message, 'success');
            pEl('admin-push-text').value = '';
        } catch (err) { toast(err.message, 'error'); }
        refreshAdminPush().catch(() => {});
    });
}

function loadPique() {
    const admin = App.user.isAdmin;
    pEl('pique-remote').hidden = !admin;
    pEl('pique-players-view').hidden = !admin;
    if (admin) refreshPiqueAdmin({ force: true }).catch(err => toast(err.message, 'error'));
    return refreshPique({ force: true });
}
App.loaders.pique = loadPique;

const PIQUE_CONFIRM = {
    start: 'Démarrer la soirée ?\n\nÀ partir de maintenant, l\'appli lance une alerte « Ça pique » toute seule, de temps en temps. À chaque alerte, tout le monde peut jouer.',
    alert: 'Lancer une alerte maintenant ?\n\nTout le monde sur place est prévenu et peut jouer.',
    reset: 'Remettre Ça pique à zéro ?\n\nTous les défis et les points des piments sont effacés, et la soirée devra être redémarrée.'
};

document.addEventListener('app:ready', () => {
    const section = pEl('pique');
    if (!section) return;
    const adminBlock = pEl('admin-pique');
    if (adminBlock) adminBlock.hidden = !App.edition.pique;

    document.addEventListener('click', (e) => {
        const notif = e.target.closest('[data-pq-notif]');
        if (notif) return void onPushButton(notif);
        if (e.target.closest('[data-pq-install]')) openInstall();
    });

    section.addEventListener('click', async (e) => {
        const out = e.target.closest('[data-pq-out]:not([data-pq-act])');
        if (out) {
            const leaving = out.dataset.pqOut === '1';
            if (leaving && !confirm('Te retirer du jeu ?\n\nLes alertes ne te proposeront plus de piment. Tu pourras revenir quand tu veux.')) return;
            try { await api('/api/pique/out', { method: 'POST', body: { out: leaving } }); await refreshPique({ force: true }); }
            catch (err) { toast(err.message, 'error'); }
            return;
        }
        const play = e.target.closest('[data-pq-play]');
        if (play) return void playPique(play);
        const act = e.target.closest('[data-pq-act]');
        if (!act || act.disabled || Pique.busy) return;
        const action = act.dataset.pqAct;
        if (PIQUE_CONFIRM[action] && !confirm(PIQUE_CONFIRM[action])) return;
        const body = { action };
        if (act.dataset.pqRound) body.round = Number(act.dataset.pqRound);
        if (action === 'set') { body.userId = Number(act.dataset.pqUser); body.result = act.dataset.pqResult; }
        if (action === 'interval') { body.min = Number(pEl('pq-min').value); body.max = Number(pEl('pq-max').value); body.window = Number(pEl('pq-window').value); }
        if (action === 'out') { body.userId = Number(act.dataset.pqUser); body.out = act.dataset.pqOut === '1'; }
        Pique.busy = true; act.disabled = true;
        try {
            const a = await api('/api/admin/pique', { method: 'POST', body });
            Pique.admin = a;
            await refreshPiqueAdmin({ force: true });
            if (a.message) toast(a.message, 'success');
            await refreshPique({ force: true });
        } catch (err) {
            toast(err.message, 'error');
            refreshPiqueAdmin({ force: true }).catch(() => {});
        }
        Pique.busy = false; act.disabled = false;
    });

    // Une notification touchée ramène l'appli sur la rubrique
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', (e) => {
            if (e.data && e.data.type === 'mf-go') { go(e.data.section || 'une'); if (piqueOn()) refreshPique({ force: true }).catch(() => {}); if (typeof tortillaOn === 'function' && tortillaOn()) refreshTortilla({ force: true }).catch(() => {}); }
        });
    }
    // Téléphone déjà autorisé : on s'assure que son abonnement est bien connu du serveur
    if (App.edition.pushKey && pushSupported() && Notification.permission === 'granted') {
        enablePush({ ask: false }).then(() => { renderUneNotif(); if (App.current === 'pique' && Pique.data) renderPique(); }).catch(() => {});
    }
    renderUneNotif();
    initAdminPush();

    // Rafraîchissement : toutes les 5 s sur la rubrique, toutes les 10 s ailleurs (annonce et bandeau)
    let tick = 0;
    setInterval(() => {
        if (document.visibilityState !== 'visible' || !piqueOn()) return;
        tick++;
        if (App.current === 'pique') {
            refreshPique().catch(() => {});
            if (App.user.isAdmin) refreshPiqueAdmin().catch(() => {});
        } else if (tick % 2 === 0) refreshPique().catch(() => {});
    }, 5000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && piqueOn()) refreshPique().catch(() => {}); });
    if (piqueOn()) refreshPique().catch(() => {});
});
