/* ============================================================
   Le blind test en direct
   L'admin lance la chanson et ouvre les réponses ; chacun répond sur son téléphone ;
   l'admin révèle. À la fin, tout le monde tente de deviner le thème caché.
   ============================================================ */

const Blind = { data: null, key: '', timer: null, sending: false, lastPhaseKey: '' };

const BLIND_ASK = { title: 'Quel est le <em>titre</em> ?', artist: 'Qui <em>chante</em> ?' };
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function blindRankingHtml(ranking, { limit = 5, final = false } = {}) {
    if (!ranking || !ranking.length) return '';
    let rank = 0;
    const rows = ranking.map((r, i) => {
        if (i === 0 || r.points !== ranking[i - 1].points) rank = i + 1;
        return { ...r, rank };
    });
    const shown = rows.filter((r, i) => i < limit || r.me);
    return `
        <div class="blind-ranking">
            <p class="kicker">${final ? 'Le podium du blind test' : 'Le classement du blind test'}</p>
            <ol class="blind-rank-list">${shown.map(r => `
                <li class="${r.me ? 'me' : ''}">
                    <span class="r">${r.rank}</span>
                    <span class="n">${escapeHtml(r.pseudo)}${r.me ? ' <small>(toi)</small>' : ''}</span>
                    <span class="p">${r.points} pt${r.points > 1 ? 's' : ''}${final && r.awarded ? `<small> · +${r.awarded} au général</small>` : ''}</span>
                </li>`).join('')}</ol>
        </div>`;
}

function renderBlind() {
    const d = Blind.data;
    const box = $('blind-body');
    if (!d || !d.enabled) { box.innerHTML = '<p class="empty">Pas de blind test cette année.</p>'; return; }
    if (d.away) {
        $('blind-kicker').textContent = 'Sur place uniquement';
        box.innerHTML = `<div class="blind-wait"><h2 class="subhead">Le blind test se joue <em>à ${escapeHtml(placeName())}</em></h2>
            <p class="hint">Il est lancé en direct pendant la soirée, avec la musique dans le salon : impossible d'y jouer à distance. Les pronostics, la Culture G et le concours de tenues, eux, comptent pour tout le monde.</p></div>`;
        return;
    }

    const manche = (d.room ? `${d.room.name} · ` : '') + (d.tests > 1 ? `${d.name} · ` : '');
    $('blind-kicker').textContent = manche + (d.phase === 'idle' ? 'En attente' : d.phase === 'theme' ? 'La question finale' : d.phase === 'done' ? 'Terminé' : `Chanson ${d.index + 1} / ${d.total}`);
    $('blind-score').textContent = `${d.myPoints || 0} pt${d.myPoints > 1 ? 's' : ''}`;

    if (d.phase === 'idle') {
        box.innerHTML = `
            <div class="blind-wait">
                <div class="blind-pulse" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
                <h2 class="subhead">${d.tests > 1 ? escapeHtml(d.name) : 'Le blind test'} n'a pas <em>commencé</em></h2>
                ${d.announce ? `<div class="banner blue"><span><strong>Le thème :</strong> ${escapeHtml(d.announce)}</span></div>` : ''}
                <p class="hint">Garde cet écran ouvert : dès que la première chanson démarre, les propositions s'affichent ici toutes seules.</p>
                <ul class="rules">
                    <li><span>Par bonne réponse</span><strong>${d.pointsPerSong || 1} pt</strong></li>
                    ${d.hardPoints > (d.pointsPerSong || 1) ? `<li><span>Les chansons difficiles (signalées)</span><strong>${d.hardPoints} pts</strong></li>` : ''}
                    ${(d.fastest || []).map((b, i) => `<li><span>${i === 0 ? 'La bonne réponse la plus rapide' : `La ${i + 1}e plus rapide`}</span><strong>+${b} pt${b > 1 ? 's' : ''}</strong></li>`).join('')}
                    ${d.themeBonus ? `<li><span>Deviner le thème caché, à la fin</span><strong>+${d.themeBonus} pts</strong></li>` : ''}
                    ${d.phraseBonus ? `<li><span>Retrouver la phrase de la chanson (quand elle est demandée)</span><strong>+${d.phraseBonus} pt</strong></li>` : ''}
                    <li><span>Les 3 premiers, au classement général</span><strong>${(d.awards || []).join(' · ')}</strong></li>
                </ul>
            </div>`;
        return;
    }

    if (d.phase === 'open' || d.phase === 'revealed') {
        const q = d.question;
        const revealed = d.phase === 'revealed';
        const answers = q.options.map((opt, i) => {
            const cls = ['answer'];
            if (revealed) {
                if (i === d.reveal.correct) cls.push('correct');
                else if (i === d.myAnswer) cls.push('wrong');
            } else if (i === d.myAnswer) cls.push('picked');
            return `<button type="button" class="${cls.join(' ')}" data-blind-answer="${i}" ${revealed ? 'disabled' : ''} aria-pressed="${i === d.myAnswer}">
                <span class="letter">${LETTERS[i]}</span><span>${escapeHtml(opt)}</span></button>`;
        }).join('');
        let footer;
        // Bonus : la phrase de la chanson, en réponse libre
        const phrase = q.phraseId && !revealed ? `
            <form id="blind-phrase-form" class="blind-theme-form">
                <p class="kicker">Bonus · +${d.phraseBonus} pt</p>
                <p class="hint">${escapeHtml(d.phraseLabel || 'Retrouve la phrase de la chanson qui colle au thème.')}</p>
                <input type="text" class="input" id="blind-phrase-input" maxlength="160" placeholder="La phrase, à peu près" autocomplete="off" value="${escapeHtml(d.myPhrase || '')}">
                <button type="submit" class="btn btn-ghost btn-block">${d.myPhrase ? 'Modifier ma phrase' : 'Envoyer ma phrase'}</button>
                ${d.myPhrase ? '<p class="hint blind-status ok">Phrase enregistrée. Verdict à la révélation.</p>' : ''}
            </form>` : '';
        if (!revealed) {
            footer = d.myAnswer === null
                ? `<p class="hint blind-status">Écoute… et touche ta réponse.${d.fastest ? ' Les plus rapides gagnent des points en plus.' : ''}</p>`
                : `<p class="hint blind-status ok">Réponse enregistrée. Tu peux encore changer d'avis jusqu'à la révélation${d.fastest ? ' (mais c\'est l\'heure de ta dernière réponse qui compte)' : ''}.</p>`;
        } else {
            const verdict = d.myAnswer === null ? ['Pas de réponse', 'miss'] : d.reveal.isCorrect ? [`Bien joué, +${d.reveal.points || 1} point${d.reveal.points > 1 ? 's' : ''}`, 'good'] : ['Raté', 'bad'];
            footer = `
                <div class="blind-reveal ${verdict[1]}">
                    <p class="blind-verdict">${verdict[0]}</p>
                    <p class="blind-song"><span class="serif">${escapeHtml(d.reveal.title)}</span><span>${escapeHtml(d.reveal.artist)}</span></p>
                    ${q.phraseId ? `<p class="blind-verdict">${d.reveal.phraseOk ? `Phrase trouvée, +${d.phraseBonus} point` : d.myPhrase ? 'Phrase : pas tout à fait' : 'Phrase : pas de réponse'}</p>
                    <p class="hint">${escapeHtml(d.reveal.link || '')}</p>` : ''}
                </div>
                ${blindSpeedHtml(d.reveal.speed)}
                ${blindRankingHtml(d.ranking)}
                <p class="hint blind-status">${d.reveal.last ? (d.reveal.final ? 'C\'était la dernière chanson : la question finale arrive.' : 'C\'était la dernière chanson : le podium arrive.') : 'La chanson suivante arrive…'}</p>`;
        }
        box.innerHTML = `
            ${q.points > (d.pointsPerSong || 1) ? `<p class="kicker blind-hard">Chanson difficile · ${q.points} points</p>` : ''}
            <h2 class="q-text blind-q">${BLIND_ASK[q.ask] || BLIND_ASK.title}</h2>
            <div class="answers" id="blind-answers">${answers}</div>
            ${footer}
            ${phrase}`;
        return;
    }

    if (d.phase === 'theme') {
        const guess = d.theme.myGuess;
        box.innerHTML = `
            <h2 class="q-text blind-q">${escapeHtml(d.theme.question)}</h2>
            <p class="hint">Une dernière réponse, en toutes lettres, pour <strong>${d.themeBonus} points de plus</strong>.</p>
            <form id="blind-theme-form" class="blind-theme-form">
                <input type="text" class="input" id="blind-theme-input" maxlength="80" placeholder="Le thème caché" autocomplete="off" value="${escapeHtml(guess || '')}">
                <button type="submit" class="btn btn-blue btn-block btn-between"><span>${guess ? 'Modifier ma réponse' : 'Valider'}</span>${ARROW}</button>
            </form>
            ${guess ? `<p class="hint blind-status ok">Réponse enregistrée : « ${escapeHtml(guess)} ». Tu peux encore la changer.</p>` : ''}`;
        return;
    }

    // Terminé : le thème, le podium, puis la liste des chansons avec le lien caché
    const t = d.theme || { myGuess: null };
    const verdict = t.myGuess === null ? ['Tu n\'as pas répondu', 'miss'] : t.isCorrect ? [`Bien vu, +${d.themeBonus} points`, 'good'] : ['Pas tout à fait', 'bad'];
    box.innerHTML = `
        ${!d.theme ? (d.announce ? `<div class="banner blue"><span><strong>Le thème :</strong> ${escapeHtml(d.announce)}</span></div>` : '') : `<div class="blind-reveal ${verdict[1]}">
            <p class="kicker">Le thème caché était…</p>
            <p class="blind-theme-answer serif">${escapeHtml(t.answer)}</p>
            <p class="blind-verdict">${verdict[0]}${t.myGuess ? ` <small>(ta réponse : « ${escapeHtml(t.myGuess)} »)</small>` : ''}</p>
            <p class="hint">${escapeHtml(t.explanation || '')}</p>
        </div>`}
        ${blindRankingHtml(d.ranking, { limit: 10, final: true })}
        <h2 class="subhead">Les <em>chansons</em></h2>
        <ol class="blind-songs">${(d.songs || []).map((s, i) => `
            <li class="${s.ok ? 'ok' : ''}">
                <span class="dress-num">${String(i + 1).padStart(2, '0')}</span>
                <span class="dress-body"><span class="dress-title">${escapeHtml(s.title)}</span><span class="small muted">${escapeHtml(s.artist)}${s.ok ? ' · trouvée' : ''}${s.phraseOk ? ' · phrase trouvée' : ''}</span><span class="dress-text">${escapeHtml(s.link || '')}</span></span>
            </li>`).join('')}</ol>`;
}

// Chrono de la chanson : mon temps et mon rang, puis les plus rapides
const blindSecs = (t) => `${String(t.toFixed(1)).replace('.', ',')} s`;
const blindNth = (n) => (n === 1 ? '1er' : `${n}e`);
function blindSpeedHtml(sp) {
    if (!sp || !sp.count) return '';
    const mine = sp.me
        ? `<p class="blind-verdict">Ton temps : ${blindSecs(sp.me.time)} · ${blindNth(sp.me.rank)} plus rapide sur ${sp.count}${sp.me.bonus ? ` · +${sp.me.bonus} pt${sp.me.bonus > 1 ? 's' : ''} de rapidité` : ''}</p>` : '';
    return `<div class="blind-speed">
        <p class="kicker">Les plus rapides</p>${mine}
        <ol class="blind-speed-list">${sp.top.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${blindNth(i + 1)} · ${escapeHtml(r.pseudo)}</span><span>${blindSecs(r.time)}${r.bonus ? ` · +${r.bonus}` : ''}</span></li>`).join('')}</ol>
    </div>`;
}

async function refreshBlind({ force = false } = {}) {
    const d = await api('/api/blind');
    // On ne redessine que si quelque chose a changé (sinon on effacerait une saisie en cours)
    const key = JSON.stringify([d.test, d.phase, d.index, d.myAnswer, d.myPhrase, d.theme?.myGuess, d.ranking?.length, d.myPoints]);
    const phaseKey = `${d.test}:${d.phase}:${d.index}`;
    const phaseChanged = phaseKey !== Blind.lastPhaseKey;
    Blind.data = d;
    if (force || key !== Blind.key) {
        Blind.key = key;
        renderBlind();
    }
    if (phaseChanged && Blind.lastPhaseKey) {
        if (d.phase === 'open' || d.phase === 'theme') { MFX.ding(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        if (d.phase === 'revealed') { if (d.reveal.isCorrect) MFX.good(); else MFX.bad(); refreshScore().catch(() => {}); }
        if (d.phase === 'done') { MFX.fanfare(); if (d.theme?.isCorrect) confetti(70); refreshScore().catch(() => {}); }
    }
    Blind.lastPhaseKey = phaseKey;
    updateBlindBanner(d);
}

// Bandeau « blind test en cours » sur les autres rubriques
function updateBlindBanner(state) {
    const banner = $('blind-banner');
    if (!banner) return;
    const live = state && (state.phase === 'open' || state.phase === 'revealed' || state.phase === 'theme');
    banner.hidden = !live || App.current === 'blind' || App.current === 'admin';
    const label = state && state.tests > 1 ? state.name : 'Blind test';
    if (live) $('blind-banner-text').textContent = state.phase === 'theme' ? `${label} : la question finale` : `${label} en cours · chanson ${state.index + 1}/${state.total}`;
}

function loadBlind() {
    // L'admin pilote d'ici : la télécommande s'affiche au-dessus de l'écran des joueurs
    // … et l'hôte d'une communauté pilote le blind test de sa salle de la même façon
    const admin = App.user.isAdmin || Boolean(App.user.blindHost);
    $('blind-remote').hidden = !admin;
    $('blind-players-view').hidden = !admin;
    if (admin && typeof renderAdminBlind === 'function') renderAdminBlind().catch(() => {});
    return refreshBlind({ force: true });
}

App.loaders.blind = loadBlind;

document.addEventListener('app:ready', () => {
    // Réponse à une chanson
    $('blind-body').addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-blind-answer]');
        if (!btn || btn.disabled || Blind.sending) return;
        const d = Blind.data;
        if (!d || d.phase !== 'open') return;
        const answer = Number(btn.dataset.blindAnswer);
        Blind.sending = true;
        MFX.tap();
        try {
            await api('/api/blind/answer', { method: 'POST', body: { questionId: d.question.id, answer } });
        } catch (err) { toast(err.message, 'error'); }
        Blind.sending = false;
        refreshBlind({ force: true }).catch(() => {});
    });
    // Bonus : la phrase de la chanson
    $('blind-body').addEventListener('submit', async (e) => {
        if (e.target.id !== 'blind-phrase-form') return;
        e.preventDefault();
        const answer = $('blind-phrase-input').value.trim();
        if (!answer) return toast('Écris la phrase.', 'error');
        try {
            await api('/api/blind/answer', { method: 'POST', body: { questionId: Blind.data.question.phraseId, answer } });
            toast('Phrase enregistrée', 'success');
        } catch (err) { toast(err.message, 'error'); }
        document.activeElement?.blur();
        refreshBlind({ force: true }).catch(() => {});
    });
    // Réponse au thème
    $('blind-body').addEventListener('submit', async (e) => {
        if (e.target.id !== 'blind-theme-form') return;
        e.preventDefault();
        const answer = $('blind-theme-input').value.trim();
        if (!answer) return toast('Écris ta réponse.', 'error');
        try {
            await api('/api/blind/answer', { method: 'POST', body: { questionId: Blind.data.theme.id || 'theme', answer } });
            toast('Réponse enregistrée', 'success');
        } catch (err) { toast(err.message, 'error'); }
        refreshBlind({ force: true }).catch(() => {});
    });

    // Rafraîchissement : rapide sur l'écran du blind test, plus lent ailleurs (pour le bandeau)
    let tick = 0;
    setInterval(() => {
        if (document.visibilityState !== 'visible' || App.current === 'admin' || (isAway() && !App.user.room) || isPreview()) return;
        tick++;
        const typing = document.activeElement && ['blind-theme-input', 'blind-phrase-input'].includes(document.activeElement.id);
        if (App.current === 'blind') { if (!typing) refreshBlind().catch(() => {}); }
        else if (tick % 4 === 0) api('/api/blind').then(d => { Blind.data = d; Blind.lastPhaseKey = `${d.test}:${d.phase}:${d.index}`; updateBlindBanner(d); }).catch(() => {});
    }, 2500);
    if (!isPreview()) api('/api/blind').then(d => { Blind.data = d; Blind.lastPhaseKey = `${d.test}:${d.phase}:${d.index}`; updateBlindBanner(d); }).catch(() => {});
});
