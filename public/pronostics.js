/* ============================================================
   Pronostics : coups de cœur sur photo (avant l'émission), Top 15, Top 5, podium — enregistrement automatique
   ============================================================ */

const Prono = {
    panel: 'p-top15',
    photo: [],
    top15: [], bonus15: '', or: '',
    top5: [], bonus5: '',
    final: ['', '', '', '', ''],
    timers: {},
    status: {}
};

const ZOOM_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="6" width="14" height="14"/><path d="M7 3h14v14"/></svg>';
const RANK_LABELS = () => [`Miss France ${App.edition.year}`, '1re dauphine', '2e dauphine', '3e dauphine', '4e dauphine'];

const step = () => App.official.current_step || 0;
// Coups de cœur sur photo : clos à heure fixe (30 minutes avant l'émission), ou dès que le premier tour est validé
const photoCfg = () => App.edition.photoProno || null;
const photoClosed = () => !photoCfg() || Date.now() >= photoCfg().closesAt || step() >= 1;
// Pré-sélection en cours : seule l'étape « Photos » est accessible, le Top et le podium ouvrent à sa clôture
const photoPhase = () => Boolean(photoCfg()) && !photoClosed();
// Récapitulatif : les coups de cœur sont complets et enregistrés, on ne montre qu'eux (avec un bouton Modifier)
const photoRecap = () => photoPhase() && !Prono.photoEdit && Prono.photo.length === photoCfg().picks;
const lockedPanel = (panel) => ({ 'p-photo': photoClosed(), 'p-top15': step() >= 1, 'p-top5': step() >= 2, 'p-final': step() >= 3 }[panel]);
const closingText = () => {
    const d = new Date(photoCfg().closesAt);
    const day = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
    const time = d.toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ');
    return `${day} à ${time}`;
};
// Points d'un coup de cœur, selon les tours déjà validés
function photoPoints(name) {
    const p = photoCfg().points;
    let pts = 0;
    if (step() >= 1 && App.official.top15.includes(name)) pts += p.semi;
    if (step() >= 2 && App.official.top5.includes(name)) pts += p.top5;
    if (step() >= 3 && App.official.classement_final[0] === name) pts += p.miss;
    return pts;
}

function candidatesForTop5() {
    return step() >= 1 && App.official.top15.length ? App.official.top15 : App.candidates.map(c => c.name);
}
function candidatesForFinal() {
    return step() >= 2 && App.official.top5.length ? App.official.top5 : App.candidates.map(c => c.name);
}

// ---------- Cartes ----------

function candCard(name, { selected, order, locked, verdict, verdictClass }) {
    const c = candByName(name) || { name, photo: PLACEHOLDER, photos: [] };
    const nPhotos = (c.photos || []).length;
    const classes = ['cand-card'];
    if (selected) classes.push('selected');
    if (locked) classes.push('locked');
    if (verdictClass) classes.push(verdictClass);
    return `
        <div class="${classes.join(' ')}" data-name="${escapeHtml(name)}">
            <img class="cand-photo" src="${escapeHtml(c.photo)}" alt="" loading="lazy">
            <button type="button" class="cand-hit" aria-pressed="${selected ? 'true' : 'false'}" ${locked ? 'disabled' : ''}
                aria-label="${escapeHtml(name)}${c.person ? `, ${escapeHtml(c.person)}` : ''}${selected ? ' (sélectionnée)' : ''}"></button>
            ${nPhotos > 1 ? `<button type="button" class="cand-zoom" data-zoom="${escapeHtml(name)}" aria-label="Voir les ${nPhotos} photos de ${escapeHtml(name)}">${ZOOM_ICON}${nPhotos}</button>` : ''}
            ${verdict ? `<span class="verdict">${escapeHtml(verdict)}</span>` : `<span class="cand-num" aria-hidden="true">${order || ''}</span>`}
            <span class="cand-cap"><span class="cand-region">${escapeHtml(regionOf(name))}</span><span class="cand-person">${escapeHtml(c.person || '')}</span></span>
        </div>`;
}

function renderGrid(gridId, names, list, officialList, isLocked) {
    $(gridId).innerHTML = names.map(name => {
        const selected = list.includes(name);
        let verdict = '', verdictClass = '';
        if (isLocked) {
            const qualified = officialList.includes(name);
            if (selected && qualified) { verdict = '✓ Bien vu'; verdictClass = 'result-ok'; }
            else if (selected) { verdict = 'Raté'; verdictClass = 'result-ko'; }
            else if (qualified) { verdictClass = 'official'; }
        }
        return candCard(name, { selected, order: list.indexOf(name) + 1, locked: isLocked, verdict, verdictClass });
    }).join('');
}

function syncSelectPhoto(selectId, imgId) {
    const v = $(selectId).value;
    $(imgId).src = v ? photoOf(v) : PLACEHOLDER;
}

// ---------- Rendu des panneaux ----------

function renderPhoto() {
    const cfg = photoCfg();
    $('seg-photo').hidden = !cfg;
    if (!cfg) return;
    const closed = photoClosed();
    const judged = step() >= 1;
    const recap = photoRecap();
    // Pendant la pré-sélection, les autres étapes ne sont pas proposées
    document.querySelectorAll('#pronostics .seg-btn').forEach(b => { if (b.id !== 'seg-photo') b.hidden = photoPhase(); });
    $('photo-hint').hidden = recap;
    $('photo-grid').innerHTML = recap ? Prono.photo.map((name, i) => candCard(name, { selected: true, order: i + 1, locked: true })).join('') : App.candidates.map(c => {
        const selected = Prono.photo.includes(c.name);
        let verdict = '', verdictClass = '';
        if (judged && selected) {
            const pts = photoPoints(c.name);
            verdict = pts ? `+${pts} pts` : 'Raté';
            verdictClass = pts ? 'result-ok' : 'result-ko';
        }
        return candCard(c.name, { selected, order: Prono.photo.indexOf(c.name) + 1, locked: closed, verdict, verdictClass });
    }).join('');
    const p = cfg.points;
    $('photo-hint').textContent = `Avant l'émission, sur photo uniquement : choisis tes ${cfg.picks} coups de cœur. Chacun rapporte ${p.semi} points s'il entre dans le Top ${SEMI()}, ${p.top5} de plus s'il atteint le Top 5, et ${p.miss} points bonus si Miss France est parmi eux.`;
    let banner;
    if (recap) {
        banner = `<div class="banner success"><span>Tes <strong>${cfg.picks} coups de cœur</strong> sont enregistrés. Tu peux les modifier jusqu'à ${escapeHtml(closingText())}. Le Top ${SEMI()}, le Top 5 et le podium ouvriront ensuite.</span></div>
            <button type="button" class="btn btn-ghost btn-block" id="photo-edit">Modifier mes coups de cœur</button>`;
    } else if (judged) {
        const total = Prono.photo.reduce((n, name) => n + photoPoints(name), 0);
        banner = `<div class="banner success"><span>Tes coups de cœur sur photo t'ont rapporté <strong>${total}</strong> point${total > 1 ? 's' : ''} pour l'instant.</span></div>`;
    } else if (closed) {
        banner = `<div class="banner blue"><span>Les coups de cœur sont clos${Prono.photo.length ? '' : ' (tu n\'en avais pas choisi)'}. Verdict pendant l'émission.</span></div>`;
    } else {
        banner = `<div class="banner blue"><span>Clôture <strong>${escapeHtml(closingText())}</strong>, 30 minutes avant le début de l'émission.</span></div>`;
    }
    $('photo-banner').innerHTML = banner;
}

function renderTop15() {
    const locked = lockedPanel('p-top15');
    renderGrid('top15-grid', App.candidates.map(c => c.name), Prono.top15, App.official.top15, locked);
    $('top15-banner').innerHTML = locked
        ? `<div class="banner success"><span>Le Top ${SEMI()} officiel est tombé : tu en avais trouvé <strong>${Prono.top15.filter(n => App.official.top15.includes(n)).length}</strong> sur ${Prono.top15.length || SEMI()}. Les qualifiées sont en couleur.</span></div>`
        : '';
    const all = App.candidates.map(c => c.name);
    fillCandidateSelect($('prono-or'), all, 'Choisir ma future Miss France');
    fillCandidateSelect($('bonus-top15'), all, 'Choisir une candidate');
    $('prono-or').value = Prono.or;
    $('bonus-top15').value = Prono.bonus15;
    $('prono-or').disabled = locked;
    $('bonus-top15').disabled = locked;
    syncSelectPhoto('prono-or', 'or-photo');
    syncSelectPhoto('bonus-top15', 'bonus15-photo');
}

function renderTop5() {
    const locked = lockedPanel('p-top5');
    const names = candidatesForTop5();
    Prono.top5 = Prono.top5.filter(n => names.includes(n));
    // Une « déception » éliminée dès le premier tour n'est plus un choix possible : on la retire,
    // sinon le serveur refuserait tout l'enregistrement du Top 5
    if (!names.includes(Prono.bonus5)) Prono.bonus5 = '';
    renderGrid('top5-grid', names, Prono.top5, App.official.top5, locked);
    let banner = '';
    if (locked) {
        banner = `<div class="banner success"><span>Le Top 5 officiel est tombé : <strong>${Prono.top5.filter(n => App.official.top5.includes(n)).length}</strong> finaliste(s) trouvée(s).</span></div>`;
    } else if (step() >= 1) {
        banner = `<div class="banner blue"><span>Le Top ${SEMI()} est connu : choisis tes 5 finalistes parmi les qualifiées.</span></div>`;
    }
    $('top5-banner').innerHTML = banner;
    fillCandidateSelect($('bonus-top5'), names, 'Choisir une candidate');
    $('bonus-top5').value = names.includes(Prono.bonus5) ? Prono.bonus5 : '';
    $('bonus-top5').disabled = locked;
    syncSelectPhoto('bonus-top5', 'bonus5-photo');
}

function renderFinal() {
    const locked = lockedPanel('p-final');
    const names = candidatesForFinal();
    // Une candidate éliminée entre-temps libère sa place (sinon le compteur et l'enregistrement seraient faux)
    Prono.final = Prono.final.map(n => (names.includes(n) ? n : ''));
    const labels = RANK_LABELS();
    $('final-list').innerHTML = labels.map((label, i) => {
        const pick = names.includes(Prono.final[i]) ? Prono.final[i] : '';
        let verdict = '';
        if (locked) verdict = pick && App.official.classement_final[i] === pick ? ' ✓' : (pick ? ' ✗' : '');
        return `
            <li class="rank-row">
                <span class="n">${i + 1}</span>
                ${pick ? `<img src="${escapeHtml(photoOf(pick))}" alt="">` : '<span class="pick-empty"></span>'}
                <div class="grow">
                    <span class="lbl">${escapeHtml(label)}${verdict}</span>
                    <select class="select" data-rank="${i}" aria-label="${escapeHtml(label)}" ${locked ? 'disabled' : ''}></select>
                </div>
            </li>`;
    }).join('');
    $('final-list').querySelectorAll('select').forEach(sel => {
        const i = Number(sel.dataset.rank);
        fillCandidateSelect(sel, names, 'Choisir');
        sel.value = names.includes(Prono.final[i]) ? Prono.final[i] : '';
    });
    let banner = '';
    if (locked) {
        const ok = Prono.final.filter((n, i) => n && App.official.classement_final[i] === n).length;
        banner = `<div class="banner success"><span>Le classement officiel est connu : <strong>${ok}</strong> place(s) exacte(s).</span></div>`;
    } else if (step() >= 2) {
        banner = '<div class="banner blue"><span>Le Top 5 est connu : classe les 5 finalistes.</span></div>';
    }
    $('final-banner').innerHTML = banner;
}

// ---------- En-tête et barre du bas ----------

function updateHeader() {
    const panel = Prono.panel;
    const titles = { 'p-top15': String(SEMI()), 'p-top5': '5', 'p-final': '' };
    $('pronos-title').innerHTML = panel === 'p-photo' ? 'Coups de <em>cœur</em>' : panel === 'p-final' ? 'Le <em>podium</em>' : `Top <em>${titles[panel]}</em>`;
    let n, max;
    if (panel === 'p-photo') { n = Prono.photo.length; max = photoCfg() ? photoCfg().picks : 5; }
    else if (panel === 'p-top15') { n = Prono.top15.length; max = SEMI(); }
    else if (panel === 'p-top5') { n = Prono.top5.length; max = 5; }
    else { n = Prono.final.filter(Boolean).length; max = 5; }
    $('prono-count').innerHTML = `${String(n).padStart(2, '0')}<small>sur ${max}</small>`;
    $('done-photo').textContent = photoCfg() && Prono.photo.length === photoCfg().picks ? '✓' : '';
    $('done-top15').textContent = Prono.top15.length === SEMI() ? '✓' : '';
    $('done-top5').textContent = Prono.top5.length === 5 ? '✓' : '';
    $('done-final').textContent = Prono.final.every(Boolean) ? '✓' : '';

    const bar = $('prono-bar');
    const locked = lockedPanel(panel);
    bar.hidden = App.current !== 'pronostics' || locked || (panel === 'p-photo' && photoRecap());
    $('bar-count').innerHTML = `${n}<small>/${max}</small>`;
    const st = Prono.status[panel];
    const label = st === 'saving' ? 'Enregistrement…'
        : st === 'saved' ? (n === max ? 'Enregistré ✓' : `Enregistré · encore ${max - n}`)
        : st === 'error' ? 'Réessayer'
        : (n === max ? 'Enregistrer' : `Encore ${max - n} à choisir`);
    $('bar-label').textContent = label;
}

// ---------- Enregistrement (automatique, avec délai) ----------

async function savePanel(panel) {
    if (lockedPanel(panel)) return;
    Prono.status[panel] = 'saving';
    updateHeader();
    try {
        if (panel === 'p-photo') {
            await api('/api/pronostics/photo', { method: 'POST', body: { picks: Prono.photo } });
            App.pronos = { ...(App.pronos || {}), photo_picks: [...Prono.photo] };
            App.pronosLoaded = true;
            // Sélection complète et enregistrée : on passe au récapitulatif
            if (Prono.photo.length === photoCfg().picks) {
                Prono.photoEdit = false;
                Prono.status[panel] = 'saved';
                renderPhoto();
                if (App.current === 'pronostics') window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        } else if (panel === 'p-top15') {
            await api('/api/pronostics/top15', { method: 'POST', body: { top15: Prono.top15, bonusTop15: Prono.bonus15 || null, pronoOr: Prono.or || null } });
        } else if (panel === 'p-top5') {
            await api('/api/pronostics/top5', { method: 'POST', body: { top5: Prono.top5, bonusTop5: Prono.bonus5 || null } });
        } else {
            const filled = Prono.final.filter(Boolean);
            if (filled.length < 5 || new Set(filled).size < 5) {
                Prono.status[panel] = '';
                updateHeader();
                if (filled.length === 5) toast('Chaque finaliste ne peut apparaître qu\'une fois.', 'error');
                return;
            }
            await api('/api/pronostics/final', { method: 'POST', body: { classementFinal: Prono.final } });
        }
        Prono.status[panel] = 'saved';
    } catch (err) {
        Prono.status[panel] = 'error';
        toast(err.message, 'error');
        if (/verrouill|validé|clos/i.test(err.message)) loadPronostics();
    }
    updateHeader();
}

function scheduleSave(panel, delay = 700) {
    clearTimeout(Prono.timers[panel]);
    Prono.status[panel] = '';
    updateHeader();
    Prono.timers[panel] = setTimeout(() => savePanel(panel), delay);
}

// ---------- Interactions ----------

function toggleIn(listKey, name, max, panel) {
    const list = Prono[listKey];
    const i = list.indexOf(name);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= max) { toast(`Tu as déjà ${max} candidates : retires-en une d'abord.`); return false; }
    else list.push(name);
    if (window.MFX) window.MFX.tap();
    scheduleSave(panel);
    return true;
}

function refreshCard(gridId, listKey, name) {
    const list = Prono[listKey];
    const grid = $(gridId);
    grid.querySelectorAll('.cand-card').forEach(card => {
        const n = card.dataset.name;
        const selected = list.includes(n);
        card.classList.toggle('selected', selected);
        const hit = card.querySelector('.cand-hit');
        hit.setAttribute('aria-pressed', String(selected));
        const num = card.querySelector('.cand-num');
        if (num) num.textContent = selected ? list.indexOf(n) + 1 : '';
    });
    updateHeader();
}

function bindGrid(gridId, listKey, max, panel) {
    $(gridId).addEventListener('click', (e) => {
        const zoom = e.target.closest('[data-zoom]');
        if (zoom) {
            const name = zoom.dataset.zoom;
            const locked = lockedPanel(panel);
            openCandidateGallery(name, {
                action: {
                    disabled: locked,
                    isSelected: () => Prono[listKey].includes(name),
                    label: (sel) => {
                        const what = panel === 'p-photo' ? 'mes coups de cœur' : `mon ${panel === 'p-top15' ? `Top ${SEMI()}` : 'Top 5'}`;
                        return locked ? (sel ? 'Dans ma sélection' : 'Sélection verrouillée') : (sel ? `Retirer de ${what}` : `Ajouter à ${what}`);
                    },
                    toggle: () => { if (toggleIn(listKey, name, max, panel)) refreshCard(gridId, listKey, name); }
                }
            });
            return;
        }
        const hit = e.target.closest('.cand-hit');
        if (!hit || hit.disabled) return;
        const name = hit.closest('.cand-card').dataset.name;
        if (toggleIn(listKey, name, max, panel)) refreshCard(gridId, listKey, name);
    });
}

function showPanel(panel) {
    if (photoPhase()) panel = 'p-photo';
    Prono.panel = panel;
    document.querySelectorAll('#pronostics .seg-btn').forEach(b => {
        const on = b.dataset.panel === panel;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('#pronostics .panel').forEach(p => p.classList.toggle('active', p.id === panel));
    updateHeader();
}

// ---------- Chargement ----------

async function loadPronostics() {
    const [pronos] = await Promise.all([api('/api/pronostics'), refreshOfficial()]);
    App.pronos = pronos;
    Prono.photo = [...(pronos?.photo_picks || [])];
    Prono.top15 = [...(pronos?.top15 || [])];
    Prono.bonus15 = pronos?.bonus_top15 || '';
    Prono.or = pronos?.prono_or || '';
    Prono.top5 = [...(pronos?.top5 || [])];
    Prono.bonus5 = pronos?.bonus_top5 || '';
    const f = pronos?.classement_final || [];
    Prono.final = [0, 1, 2, 3, 4].map(i => f[i] || '');
    Prono.status = {};
    Prono.photoEdit = false;
    renderPhoto();
    renderTop15();
    renderTop5();
    renderFinal();
    // Ouvre directement l'étape en cours
    const s = step();
    if (!Prono.opened) {
        Prono.opened = true;
        // Tant que les coups de cœur sur photo sont ouverts et incomplets, c'est par eux qu'on commence
        const photoFirst = photoCfg() && !photoClosed() && Prono.photo.length < photoCfg().picks;
        showPanel(s >= 2 ? 'p-final' : s >= 1 ? 'p-top5' : photoFirst ? 'p-photo' : 'p-top15');
    } else {
        showPanel(Prono.panel);
    }
}
App.loaders.pronostics = loadPronostics;

document.addEventListener('app:ready', () => {
    if (photoCfg()) bindGrid('photo-grid', 'photo', photoCfg().picks, 'p-photo');
    $('photo-banner').addEventListener('click', (e) => {
        if (!e.target.closest('#photo-edit')) return;
        Prono.photoEdit = true;
        renderPhoto();
        updateHeader();
    });
    // À l'heure de clôture, les autres étapes s'ouvrent sans recharger la page
    let wasPhase = photoPhase();
    setInterval(() => {
        if (wasPhase && !photoPhase()) { wasPhase = false; if (App.current === 'pronostics') loadPronostics().catch(() => {}); }
    }, 5000);
    bindGrid('top15-grid', 'top15', SEMI(), 'p-top15');
    bindGrid('top5-grid', 'top5', 5, 'p-top5');
    document.querySelectorAll('#pronostics .seg-btn').forEach(b => b.addEventListener('click', () => { showPanel(b.dataset.panel); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
    $('prono-or').addEventListener('change', (e) => {
        Prono.or = e.target.value; syncSelectPhoto('prono-or', 'or-photo'); scheduleSave('p-top15', 200);
    });
    $('bonus-top15').addEventListener('change', (e) => {
        Prono.bonus15 = e.target.value; syncSelectPhoto('bonus-top15', 'bonus15-photo'); scheduleSave('p-top15', 200);
    });
    $('bonus-top5').addEventListener('change', (e) => {
        Prono.bonus5 = e.target.value; syncSelectPhoto('bonus-top5', 'bonus5-photo'); scheduleSave('p-top5', 200);
    });
    $('final-list').addEventListener('change', (e) => {
        const sel = e.target.closest('select[data-rank]');
        if (!sel) return;
        Prono.final[Number(sel.dataset.rank)] = sel.value;
        renderFinal();
        updateHeader();
        scheduleSave('p-final', 300);
    });
    $('bar-save').addEventListener('click', () => {
        clearTimeout(Prono.timers[Prono.panel]);
        savePanel(Prono.panel);
    });
});
