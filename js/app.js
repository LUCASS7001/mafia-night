import { t, setLang, getLang, detectLang } from './i18n.js';
import { ROLE_META, ROLE_ORDER, OPTIONAL_ROLES, MIN_PLAYERS, MAX_PLAYERS, maxMafia, isMafia } from './roles.js';
import { Game } from './engine.js';
import { HostNet, ClientNet, newCode, cleanCode } from './net.js';
import * as audio from './audio.js';

// ---------------------------------------------------------------- helpers
const $ = s => document.querySelector(s);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PALETTE = ['#c0392b', '#d9822b', '#b8962e', '#2e9e5b', '#169c8a', '#2f80c9', '#5b5bd6', '#8e44ad', '#c2185b', '#7a5a48', '#4f6d7a', '#6e9a2f'];
const ICONS = {
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  vote: '<path d="m9 12.5 2 2 4-4"/><path d="M5 7h14l1 13H4L5 7Z"/><path d="M8 7V4h8v3"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
  vol: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/>',
  micOff: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8M2 2l20 20"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2V4ZM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7V4Z"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 14h.01M15 14h.01M2 13v3M22 13v3"/>',
  crown: '<path d="M3 18h18M4 18 3 7l5 4 4-7 4 7 5-4-1 11"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  skull: '<path d="M12 2a8 8 0 0 0-8 8c0 2.8 1.3 4.8 3 6v3a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3c1.7-1.2 3-3.2 3-6a8 8 0 0 0-8-8Z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 20v-2M14 20v-2"/>',
  mask: '<path d="M3 6c3 0 6-1.5 9-3 3 1.5 6 3 9 3 0 8-4 14-9 15C7 20 3 14 3 6Z"/><path d="M7 10c1-1 3-1 4 0M13 10c1-1 3-1 4 0M9 15c2 1.5 4 1.5 6 0"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  skip: '<path d="m5 4 10 8-10 8V4ZM19 5v14"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21.2l8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20Z"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4 20-7Z"/>',
  github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  r_mafia: '<path d="M2 16c2 2.5 18 2.5 20 0"/><path d="M5 16.5c0-4 1-9 3-10.5 1.5 1 2.5 1.2 4 .5 1.5.7 2.5.5 4-.5 2 1.5 3 6.5 3 10.5"/><path d="M5.6 13c4 1.3 8.8 1.3 12.8 0"/>',
  r_godfather: '<path d="M2 19c2 2.5 18 2.5 20 0"/><path d="M5 19.5c0-3.5.8-7 2.5-8.5 1.5.8 3 1 4.5.3 1.5.7 3 .5 4.5-.3 1.7 1.5 2.5 5 2.5 8.5"/><path d="m7.5 8-1-5 3 2L12 2l2.5 3 3-2-1 5"/>',
  r_citizen: '<circle cx="12" cy="7" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  r_doctor: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z"/>',
  r_detective: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 6 6"/><path d="M7.5 9a3 3 0 0 1 3-2.5"/>',
  r_bodyguard: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  r_sniper: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.5"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>',
  r_jester: '<path d="M4 18h16"/><path d="M5 18c0-4-.5-8-3-10 3.5-.5 6 2 7 5 0-4 1-7.5 3-9.5 2 2 3 5.5 3 9.5 1-3 3.5-5.5 7-5-2.5 2-3 6-3 10"/><circle cx="2" cy="8" r="1"/><circle cx="12" cy="3.5" r="1"/><circle cx="22" cy="8" r="1"/>',
};
const I = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const RI = role => I('r_' + role);
const rc = role => ROLE_META[role]?.color || '#999';
const EMBLEM = `<svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="eg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1d0"/><stop offset="1" stop-color="#c8913f"/></linearGradient><radialGradient id="eb" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#2a2034"/><stop offset="1" stop-color="#0c0a12"/></radialGradient></defs><circle cx="60" cy="60" r="56" fill="url(#eb)" stroke="url(#eg)" stroke-width="1.5"/><path d="M84 20a24 24 0 1 0 16 38 18 18 0 1 1-16-38Z" fill="url(#eg)"/><path d="M38 86c0-14 4-27 10-31 4 3 8 3 12 1 4 2 8 2 12-1 6 4 10 17 10 31Z" fill="#0b0910" stroke="url(#eg)" stroke-width="1.6"/><path d="M39 78c13 3 29 3 42 0" stroke="#e5484d" stroke-width="5"/><ellipse cx="60" cy="87" rx="38" ry="7" fill="#0b0910" stroke="url(#eg)" stroke-width="1.6"/></svg>`;
const initial = name => ([...String(name).trim()][0] || '?').toLocaleUpperCase();
const tok = (p, size = '', extra = '') => `<span class="token ${size} ${p && !p.alive ? 'dead' : ''}" style="--c:${PALETTE[(p?.color || 0) % PALETTE.length]}">${esc(initial(p?.name))}${extra}</span>`;
const fmtClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtDur = s => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} ${t('min')}` : `${s} ${t('sec')}`;
const roleTag = role => `<span class="tag role" style="--rc:${rc(role)}">${t('r_' + role)}</span>`;

// ---------------------------------------------------------------- state
let mode = 'home';          // home | connecting | host | client
let view = null, prevView = null;
let game = null, hostNet = null, clientNet = null, myId = null;
let stageKey = '', endsAtLocal = 0, phaseTotal = 0, lastTickSec = -1;
const ui = { flipped: false, chatCh: 'day', peek: false, lastChatId: 0, unread: 0, chatVisible: true, annTimer: 0, homeName: '', homeCode: '' };

const store = {
  get: k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del: k => { try { sessionStorage.removeItem(k); } catch {} },
};

// ---------------------------------------------------------------- scene
function buildScene() {
  // city skyline
  let seed = 7; const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  let far = '', near = '', wins = '';
  for (let x = -10; x < 1010;) { const w = 30 + r() * 50, h = 90 + r() * 110; far += `<rect class="bld far" x="${x}" y="${300 - h}" width="${w}" height="${h}"/>`; x += w - 2; }
  for (let x = -10; x < 1010;) {
    const w = 34 + r() * 60, h = 50 + r() * 150; near += `<rect class="bld" x="${x}" y="${300 - h}" width="${w}" height="${h}"/>`;
    if (r() > .55) near += `<rect class="bld" x="${x + w / 2 - 2}" y="${300 - h - 18}" width="3" height="18"/>`;
    for (let wy = 300 - h + 10; wy < 290; wy += 14) for (let wx = x + 6; wx < x + w - 8; wx += 11) if (r() > .82) wins += `<rect class="win" x="${wx}" y="${wy}" width="4" height="6" opacity="${(.35 + r() * .6).toFixed(2)}"/>`;
    x += w + r() * 6;
  }
  const city = $('#city'); city.setAttribute('viewBox', '0 0 1000 300'); city.innerHTML = far + near + wins;
  // stars
  const cv = $('#stars'), cx = cv.getContext('2d'); let stars = [], shoot = null;
  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: Math.round(innerWidth * innerHeight / 2600) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight * .75, r: Math.random() * 1.3 + .2, p: Math.random() * 6.28, s: .5 + Math.random() * 1.5 }));
  };
  resize(); addEventListener('resize', resize);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = now => {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of stars) { const a = reduce ? .7 : .35 + .65 * Math.abs(Math.sin(s.p + now / 1000 * s.s * .6)); cx.globalAlpha = a; cx.fillStyle = '#fff8ea'; cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 6.28); cx.fill(); }
    if (!reduce && !shoot && Math.random() < .002) shoot = { x: Math.random() * innerWidth, y: Math.random() * innerHeight * .3, l: 0 };
    if (shoot) { shoot.l += 14; const g = cx.createLinearGradient(shoot.x, shoot.y, shoot.x - 120, shoot.y - 40); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); cx.globalAlpha = Math.max(0, 1 - shoot.l / 500); cx.strokeStyle = g; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(shoot.x, shoot.y); cx.lineTo(shoot.x - 120, shoot.y - 40); cx.stroke(); shoot.x += 12; shoot.y += 4; if (shoot.l > 500) shoot = null; }
    cx.globalAlpha = 1;
    setTimeout(() => requestAnimationFrame(draw), 60);
  };
  requestAnimationFrame(draw);
}
const setTime = tm => { document.body.dataset.time = tm; };
function flash() { const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }

// ---------------------------------------------------------------- toast / modal / announce
let toastT = 0;
function toast(msg, err = false) { const el = $('#toast'); el.textContent = msg; el.className = 'on' + (err ? ' err' : ''); clearTimeout(toastT); toastT = setTimeout(() => el.className = err ? 'err' : '', 3400); }
let modalOk = null;
function modal(title, body, foot) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2><button class="tool" data-act="modal-close" aria-label="${esc(t('close'))}">${I('x')}</button></div><div class="modal-body">${body}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ''}`;
  if (!m.open) m.showModal();
}
function closeModal() { modalOk = null; const m = $('#modal'); if (m.open) m.close(); }
function confirmBox(title, text, ok, label = t('confirm'), danger = false) {
  modalOk = ok;
  modal(title, `<p>${esc(text)}</p>`, `<button class="btn" data-act="modal-close">${esc(t('cancel'))}</button><button class="btn ${danger ? 'red' : 'gold'}" data-act="modal-ok">${esc(label)}</button>`);
}
function showRules() {
  const roles = ROLE_ORDER.map(r => `<div class="rg" style="--rc:${rc(r)}"><div class="rg-ico">${RI(r)}</div><div><h4>${t('r_' + r)} · <span style="color:var(--muted);font-weight:500">${t('t_' + ROLE_META[r].team)}</span></h4><p>${t('d_' + r)}</p></div></div>`).join('');
  modal(t('rulesTitle'), `<p>${t('rulesIntro')}</p><ol><li>${t('rule1')}</li><li>${t('rule2')}</li><li>${t('rule3')}</li><li>${t('rule4')}</li></ol><h3>${t('winTitle')}</h3><p>${t('winRules')}</p><h3>${t('rolesTitle')}</h3><div class="role-guide">${roles}</div>`, `<button class="btn gold" data-act="modal-close">${t('gotIt')}</button>`);
}
function announce({ icon, kicker, title, sub = '', color = 'var(--gold)', ms = 2600 }) {
  const el = $('#announce');
  el.style.setProperty('--ac', color);
  el.innerHTML = `<div class="ann"><div class="ann-ico">${I(icon)}</div><div class="ann-k">${esc(kicker)}</div><div class="ann-t">${esc(title)}</div>${sub ? `<div class="ann-s">${sub}</div>` : ''}</div>`;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(ui.annTimer); ui.annTimer = setTimeout(() => el.classList.remove('on'), ms);
}

// ---------------------------------------------------------------- bar
function renderBar() {
  $('#logoMark').innerHTML = I('r_mafia');
  $('#logoText').textContent = t('brand');
  const tools = $('#barTools');
  const inRoom = mode === 'host' || mode === 'client';
  tools.innerHTML = `
    <button class="tool text" data-act="lang" title="Language">${I('globe')}<span>${t('language')}</span></button>
    <button class="tool ${audio.soundOn() ? '' : 'off'}" data-act="sound" title="${esc(t('sound'))}" aria-label="${esc(t('sound'))}" aria-pressed="${audio.soundOn()}">${I(audio.soundOn() ? 'vol' : 'mute')}</button>
    <button class="tool hide-sm ${audio.voiceEnabled() ? '' : 'off'}" data-act="voice" title="${esc(t('narrator'))}" aria-label="${esc(t('narrator'))}" aria-pressed="${audio.voiceEnabled()}">${I(audio.voiceEnabled() ? 'mic' : 'micOff')}</button>
    <button class="tool hide-sm" data-act="rules" title="${esc(t('howToPlay'))}" aria-label="${esc(t('howToPlay'))}">${I('book')}</button>
    ${inRoom ? `<button class="tool" data-act="leave" title="${esc(t('leave'))}" aria-label="${esc(t('leave'))}">${I('out')}</button>` : ''}`;
  const mid = $('#barMid');
  if (!view) { mid.innerHTML = ''; return; }
  const ph = view.phase, me = view.players.find(p => p.id === view.me);
  const phaseIcon = { lobby: 'users', reveal: 'mask', night: 'moon', dawn: 'sun', day: 'sun', vote: 'vote', verdict: 'vote', over: 'trophy' }[ph];
  const roundTxt = view.round ? ` · ${view.round}` : '';
  mid.innerHTML = `
    <span class="chip code-chip">${t('roomCode')} <b>${esc(view.code)}</b></span>
    <span class="chip phase">${I(phaseIcon)}${t('ph_' + ph)}${roundTxt}</span>
    ${view.myRole && ph !== 'lobby' ? `<button class="chip role-chip ${ui.peek ? 'peek' : ''}" data-act="peek" style="color:${rc(view.myRole)}">${RI(view.myRole)}<span class="lbl blur">${t('r_' + view.myRole)}</span>${me && !me.alive ? I('skull') : ''}</button>` : ''}
    <div class="timer" id="timer" ${view.endsIn > 0 || endsAtLocal > performance.now() ? '' : 'hidden'}><svg viewBox="0 0 44 44"><circle class="track" cx="22" cy="22" r="19"/><circle class="ring" id="ring" cx="22" cy="22" r="19" stroke-dasharray="119.4" stroke-dashoffset="0"/></svg><span id="timerTxt"></span></div>`;
  updateTimer();
}

function updateTimer() {
  const left = endsAtLocal - performance.now();
  const el = $('#timer');
  if (el) {
    if (left <= 0 || !view?.endsIn && left <= 0) el.hidden = true;
    else {
      el.hidden = false;
      const frac = phaseTotal ? Math.max(0, Math.min(1, left / phaseTotal)) : 0;
      $('#ring').setAttribute('stroke-dashoffset', String(119.4 * (1 - frac)));
      $('#timerTxt').textContent = Math.ceil(left / 1000);
      el.classList.toggle('low', left < 10000);
    }
  }
  const big = $('#bigTimer');
  if (big) { big.textContent = fmtClock(left); big.classList.toggle('low', left < 10000); }
  const sec = Math.ceil(left / 1000);
  if (left > 0 && sec <= 5 && sec !== lastTickSec && ['day', 'vote', 'night'].includes(view?.phase)) { lastTickSec = sec; audio.sfx('tick'); }
}
setInterval(updateTimer, 250);

// ---------------------------------------------------------------- home
function renderHome(prefill = '') {
  view = null; prevView = null; stageKey = '';
  $('#side').hidden = true; $('#app').classList.remove('with-side'); $('#chatFab').hidden = true;
  setTime('night'); audio.setAmbient('lobby');
  const name = ui.homeName || localStorage.getItem('mn-name') || '';
  const code = prefill || ui.homeCode || '';
  $('#stage').innerHTML = `<section class="home"><div class="hero">
    <div class="enter"><div class="emblem">${EMBLEM}</div></div>
    <div class="enter-2"><h1 class="title">${t('brand')}</h1><p class="tagline">${t('tagline')}</p><p class="hero-sub">${t('heroSub')}</p></div>
    <div class="card home-card enter-3">
      <div class="field"><label for="nameIn">${t('yourName')}</label><input class="input" id="nameIn" maxlength="20" placeholder="${esc(t('namePh'))}" value="${esc(name)}" autocomplete="nickname"></div>
      ${code ? '' : `<button class="btn gold lg block" data-act="create">${I('plus')}${t('createRoom')}</button><div class="divider">${t('or')}</div>`}
      <div class="field"><label for="codeIn">${t('joinRoom')}</label><div class="join-row"><input class="input code" id="codeIn" maxlength="5" placeholder="${esc(t('codePh'))}" value="${esc(code)}" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn ${code ? 'gold' : ''}" data-act="join">${t('join')}</button></div></div>
      ${code ? `<div class="divider">${t('or')}</div><button class="btn ghost block" data-act="create">${I('plus')}${t('createRoom')}</button>` : ''}
    </div>
    <div class="role-strip enter-3">${ROLE_ORDER.map(r => `<span class="mini-role" style="color:${rc(r)}">${RI(r)}<span style="color:var(--muted)">${t('r_' + r)}</span></span>`).join('')}</div>
    <div class="home-links"><button class="btn ghost sm" data-act="rules">${I('book')}${t('howToPlay')}</button></div>
    <div class="home-foot"><span>${I('lock')}${t('footer')}</span><span>${I('link')}${t('p2p')}</span></div>
  </div></section>`;
  renderBar();
  const nameIn = $('#nameIn'), codeIn = $('#codeIn');
  nameIn.addEventListener('input', () => ui.homeName = nameIn.value);
  codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value); ui.homeCode = codeIn.value; });
  codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') doJoin(); });
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') (codeIn.value ? doJoin() : doCreate()); });
}

function renderLoading(text) {
  $('#side').hidden = true; $('#app').classList.remove('with-side');
  $('#stage').innerHTML = `<div class="loading"><div><div class="spinner"></div><p>${esc(text)}</p></div></div>`;
}

function readName() {
  const name = ($('#nameIn')?.value || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 20) { toast(t('e_name'), true); $('#nameIn')?.focus(); return null; }
  localStorage.setItem('mn-name', name); ui.homeName = name;
  return name;
}

async function waitPeer() {
  for (let i = 0; i < 80 && typeof window.Peer !== 'function'; i++) await new Promise(r => setTimeout(r, 100));
  if (typeof window.Peer !== 'function') throw new Error('peerjs');
}

const errKey = err => err?.message === 'peerjs' ? 'e_peerjs' : err?.type === 'peer-unavailable' ? 'e_notFound' : err?.type === 'room' ? err.code : err?.type === 'timeout' ? 'e_notFound' : 'e_net';

// ---------------------------------------------------------------- host
async function doCreate(resume = null) {
  const name = resume ? resume.name : readName(); if (!name) return;
  mode = 'connecting'; renderLoading(t('creating'));
  try {
    await waitPeer();
    hostNet = new HostNet({
      onHello: msg => {
        const r = game.join(msg.name, msg.token);
        if (r.error) return { error: r.error };
        audio.sfx('join');
        return { id: r.player.id, token: r.player.token, after: () => game.broadcast() };
      },
      onMessage: (id, msg) => { const err = game.handle(id, msg); if (err) hostNet.send(id, { t: 'err', code: err }); },
      onLeave: id => game.disconnect(id),
      onStatus: s => connBanner(s === 'reconnecting'),
    });
    let code = resume?.code;
    if (code) await hostNet.open(code, { retries: 10 });
    else {
      for (let i = 0; i < 5; i++) {
        code = newCode();
        try { await hostNet.open(code); break; } catch (e) { if (e.type !== 'unavailable-id' || i === 4) throw e; }
      }
    }
    const saved = resume ? store.get('mn-host') : null;
    game = new Game({
      code, lang: getLang(), state: saved?.state?.code === code ? saved.state : null,
      out: (pid, msg) => {
        if (pid === myId) queueMicrotask(() => onMessage(msg));
        else { hostNet.send(pid, msg); if (msg.t === 'kicked') hostNet.drop(pid); }
      },
      persist: st => store.set('mn-host', { state: st, at: Date.now() }),
    });
    const r = game.join(name, resume?.token);
    if (r.error) throw { type: 'room', code: r.error };
    myId = r.player.id;
    if (!game.s.hostId || !game.p(game.s.hostId)) game.s.hostId = myId;
    store.set('mn-session', { role: 'host', code, token: r.player.token, name, at: Date.now() });
    mode = 'host';
    history.replaceState(null, '', '?room=' + code);
    game.changed();
  } catch (e) {
    console.error(e);
    hostNet?.close(); hostNet = null; game?.destroy(); game = null; mode = 'home';
    if (resume) { store.del('mn-session'); store.del('mn-host'); }
    renderHome(); toast(t(errKey(e)), true);
  }
}

// ---------------------------------------------------------------- client
async function doJoin(resume = null) {
  const name = resume ? resume.name : readName(); if (!name) return;
  const code = resume ? resume.code : cleanCode($('#codeIn')?.value);
  if (code.length !== 5) { toast(t('e_code'), true); $('#codeIn')?.focus(); return; }
  mode = 'connecting'; renderLoading(t('connecting'));
  try {
    await waitPeer();
    clientNet = new ClientNet({
      onMessage,
      onStatus: s => { connBanner(s === 'reconnecting'); if (s === 'lost') { toast(t('e_net'), true); leave(true); } },
    });
    const prev = store.get('mn-session');
    const token = resume?.token || (prev?.code === code ? prev.token : undefined);
    const r = await clientNet.connect(code, { name, token, lang: getLang() });
    myId = r.id; mode = 'client'; renderBar();
    store.set('mn-session', { role: 'client', code, token: r.token, name, at: Date.now() });
    history.replaceState(null, '', '?room=' + code);
  } catch (e) {
    console.error(e);
    clientNet?.close(); clientNet = null; mode = 'home';
    if (resume) store.del('mn-session');
    renderHome(code); toast(t(errKey(e)), true);
  }
}

function onMessage(msg) {
  if (msg.t === 'state') applyView(msg.view);
  else if (msg.t === 'err') { toast(t(msg.code), true); }
  else if (msg.t === 'kicked') { toast(t('e_kicked'), true); leave(true); }
  else if (msg.t === 'hostLeft') { toast(t('e_hostLeft'), true); leave(true); }
}

function send(msg) {
  audio.unlock();
  if (mode === 'host') { const err = game.handle(myId, msg); if (err) toast(t(err), true); }
  else if (mode === 'client') clientNet.send(msg);
}

function leave(silent = false) {
  const go = () => {
    if (mode === 'host') { hostNet?.close(); game?.destroy(); store.del('mn-host'); }
    if (mode === 'client') clientNet?.close();
    hostNet = clientNet = game = null; myId = null; mode = 'home';
    store.del('mn-session'); history.replaceState(null, '', location.pathname);
    closeModal(); connBanner(false); renderHome();
  };
  if (silent) return go();
  confirmBox(t('leaveQ'), mode === 'host' ? t('leaveHostQ') : '', go, t('leave'), true);
}

function connBanner(on) {
  const el = $('#conn');
  el.hidden = !on;
  if (on) el.innerHTML = `<span class="dots"><i></i><i></i><i></i></span>${esc(t('reconnecting'))}`;
}

// ---------------------------------------------------------------- view application
function applyView(v) {
  if (!v) return;
  prevView = view; view = v;
  const phaseChanged = !prevView || prevView.phase !== v.phase || prevView.round !== v.round || (prevView.runoff !== v.runoff && v.phase === 'vote');
  endsAtLocal = performance.now() + v.endsIn;
  if (phaseChanged) { phaseTotal = v.endsIn; lastTickSec = -1; }
  else phaseTotal = Math.max(phaseTotal, v.endsIn);
  if (phaseChanged) onPhase(prevView, v);
  const { chat, endsIn, ...rest } = v;
  const key = JSON.stringify(rest) + getLang();
  if (key !== stageKey || phaseChanged) { stageKey = key; renderStage(phaseChanged); renderRoster(); }
  renderBar();
  renderChat();
}

function rerender() { if (!view) return; stageKey = ''; renderStage(false); renderRoster(); renderBar(); renderChat(); }

function onPhase(prev, v) {
  const ph = v.phase;
  const nameOf = id => v.players.find(p => p.id === id)?.name || '';
  if (ph === 'reveal') { ui.flipped = false; ui.peek = false; }
  if (ph === 'lobby' || ph === 'reveal' || ph === 'night') setTime('night');
  else if (ph === 'dawn' || ph === 'day') setTime('day');
  else if (ph === 'vote' || ph === 'verdict') setTime('blood');
  else if (ph === 'over') setTime(v.winner?.team === 'mafia' ? 'blood' : v.winner?.team === 'town' ? 'gold' : 'night');
  audio.setAmbient({ lobby: 'lobby', reveal: 'lobby', night: 'night', dawn: 'day', day: 'day', vote: 'tense', verdict: 'tense', over: null }[ph]);
  if (!prev) return;
  const lang = getLang();
  if (ph === 'reveal') {
    audio.sfx('night');
    announce({ icon: 'mask', kicker: t('ph_reveal'), title: t('brand'), sub: esc(t('keepSecret')) });
    audio.speak(t('n_reveal'), lang);
  } else if (ph === 'night') {
    audio.sfx('night');
    announce({ icon: 'moon', kicker: t('nightN', { n: v.round }), title: t('nightTitle'), color: '#b9b4ff' });
    audio.speak(t('n_night'), lang);
  } else if (ph === 'dawn') {
    const ds = v.lastNight?.deaths || [];
    const lines = ds.map(d => t('died_' + d.how, { name: nameOf(d.id) }));
    if (ds.length) { flash(); audio.sfx('death'); } else audio.sfx('bell');
    const iDied = ds.some(d => d.id === v.me);
    announce({ icon: ds.length ? 'skull' : 'sun', kicker: t('dayN', { n: v.round }), title: iDied ? t('dead') : t('dawnTitle'), sub: esc(ds.length ? lines.join(' ') : (v.lastNight?.saved ? t('peacefulSaved') : t('peaceful'))), color: ds.length ? '#ff8b8f' : '#ffc58a', ms: 3400 });
    audio.speak(ds.length ? t('n_dawnDeath', { names: lines.join(' ') }) : t('n_dawnPeace'), lang);
  } else if (ph === 'vote') {
    audio.sfx('vote');
    announce({ icon: 'vote', kicker: v.runoff ? t('tieRunoff') : t('dayN', { n: v.round }), title: t('voteTitle'), color: '#ff8b8f', ms: 2000 });
    audio.speak(t('n_vote'), lang);
  } else if (ph === 'verdict') {
    const vd = v.verdict;
    if (vd?.eliminated) { flash(); audio.sfx('death'); audio.speak(t('n_elim', { name: nameOf(vd.eliminated) }), lang); }
    else { audio.sfx('alert'); audio.speak(vd?.reason === 'tie' ? t('tieRunoff') : t('n_noElim'), lang); }
  } else if (ph === 'over') {
    const won = didWin(v);
    audio.sfx(won ? 'win' : 'lose');
    const team = v.winner.team;
    announce({ icon: team === 'mafia' ? 'r_mafia' : team === 'jester' ? 'r_jester' : 'trophy', kicker: won ? t('youWon') : t('youLost'), title: t('win_' + team), color: team === 'mafia' ? '#ff6b70' : team === 'jester' ? '#c38bff' : '#f6dba4', ms: 3600 });
    audio.speak(t('n_win_' + team), lang);
  }
}

function didWin(v) {
  const w = v.winner; if (!w) return false;
  const me = v.players.find(p => p.id === v.me); const role = me?.role || v.myRole;
  if (w.team === 'jester') return w.jesterId === v.me;
  if (w.team === 'mafia') return isMafia(role);
  return ROLE_META[role]?.team === 'town';
}

// ---------------------------------------------------------------- stage
function renderStage(animate) {
  if (!view) return;
  $('#side').hidden = false; $('#app').classList.add('with-side');
  $('#chatFab').hidden = false;
  const html = { lobby: lobbyHTML, reveal: revealHTML, night: nightHTML, dawn: dawnHTML, day: dayHTML, vote: voteHTML, verdict: verdictHTML, over: overHTML }[view.phase]?.() || '';
  $('#stage').innerHTML = html;
  if (!animate) $('#stage').querySelectorAll('.enter,.enter-2,.enter-3').forEach(el => el.style.animation = 'none');
  if (view.phase === 'lobby') drawQR();
}

const P = id => view.players.find(p => p.id === id);
const meP = () => P(view.me);

function lobbyHTML() {
  const v = view, host = v.isHost, n = v.players.length, st = v.settings;
  const link = location.origin + location.pathname + '?room=' + v.code;
  const mafiaVal = st.mafia === 'auto' ? t('auto') : st.mafia;
  const stepper = (k, val, label, icon) => `<div class="setting-row"><span class="lbl">${I(icon)}${label}</span><div class="stepper"><button data-act="step" data-k="${k}" data-d="-1" ${host ? '' : 'disabled'} aria-label="-">−</button><output>${val}</output><button data-act="step" data-k="${k}" data-d="1" ${host ? '' : 'disabled'} aria-label="+">+</button></div></div>`;
  const comp = v.composition.map(c => `<span class="comp-item" style="--rc:${rc(c.role)}">${RI(c.role)}${t('r_' + c.role)} <b>×${c.count}</b></span>`).join('');
  const toggles = OPTIONAL_ROLES.map(r => `<div class="setting-row"><span class="lbl" style="color:${rc(r)}">${RI(r)}<span style="color:var(--ink)">${t('r_' + r)}</span></span><input type="checkbox" class="switch" data-role-toggle="${r}" ${st.roles[r] ? 'checked' : ''} ${host ? '' : 'disabled'} aria-label="${esc(t('r_' + r))}"></div>`).join('');
  const enough = n >= MIN_PLAYERS;
  return `<section class="card stage-card enter">
    <div class="invite">
      <div>
        <div class="kicker">${I('users')}${t('lobbyTitle')}</div>
        <h1 class="stage-title">${t('inviteTitle')}</h1>
        <p class="stage-sub">${t('inviteHint')}</p>
        <div class="code-display" aria-label="${esc(t('roomCode'))}">${[...v.code].map(c => `<span>${c}</span>`).join('')}</div>
        <div class="stage-actions" style="margin-top:18px">
          <button class="btn sm" data-act="copy" data-link="${esc(link)}">${I('copy')}${t('copy')}</button>
          ${navigator.share ? `<button class="btn sm" data-act="share" data-link="${esc(link)}">${I('share')}${t('share')}</button>` : ''}
        </div>
      </div>
      <div class="qr" id="qr" data-link="${esc(link)}"></div>
    </div>
    <div class="lobby-grid">
      <div>
        <div class="section-label">${t('rolesInGame')} · ${n}</div>
        <div class="comp">${n ? comp : ''}</div>
        ${host ? `<div style="margin-top:14px">${toggles}</div>` : ''}
      </div>
      <div>
        <div class="section-label">${t('settings')}</div>
        ${stepper('mafia', mafiaVal, t('mafiaCount'), 'r_mafia')}
        ${stepper('dayTime', fmtDur(st.dayTime), t('dayTime'), 'sun')}
        ${stepper('nightTime', fmtDur(st.nightTime), t('nightTime'), 'moon')}
        ${stepper('voteTime', fmtDur(st.voteTime), t('voteTime'), 'vote')}
        <div class="setting-row"><span class="lbl">${I('eye')}${t('revealOnDeath')}</span><input type="checkbox" class="switch" data-reveal-toggle ${st.reveal ? 'checked' : ''} ${host ? '' : 'disabled'} aria-label="${esc(t('revealOnDeath'))}"></div>
      </div>
    </div>
    <div class="start-bar">
      ${host ? `<span class="hint">${enough ? t('minPlayersNote') : t('needMore', { n: MIN_PLAYERS })}</span>
        <div class="stage-actions" style="margin-top:0">
          ${v.players.some(p => p.bot) ? `<button class="btn ghost sm" data-act="removeBots">${t('removeBots')}</button>` : ''}
          <button class="btn sm" data-act="addBot" ${n >= MAX_PLAYERS ? 'disabled' : ''}>${I('bot')}${t('addBot')}</button>
          <button class="btn gold lg" data-act="start" ${enough ? '' : 'disabled'}>${I('moon')}${t('start')}</button>
        </div>`
      : `<div class="waiting"><span class="dots"><i></i><i></i><i></i></span>${t('waitingHost')}</div><span class="hint">${t('minPlayersNote')}</span>`}
    </div>
  </section>`;
}

function drawQR() {
  const box = $('#qr'); if (!box) return;
  if (typeof window.qrcode !== 'function') { box.hidden = true; return; }
  try { const q = window.qrcode(0, 'M'); q.addData(box.dataset.link); q.make(); box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  catch { box.hidden = true; }
}

function roleCard(role) {
  return `<div class="rface front" style="--rc:${rc(role)}"><div class="art">${RI(role)}</div><div class="rname">${t('r_' + role)}</div><div class="rteam">${t('t_' + ROLE_META[role].team)}</div><div class="rdesc">${t('d_' + role)}</div></div>`;
}

function revealHTML() {
  const v = view, role = v.myRole, me = meP();
  const mates = isMafia(role) ? v.players.filter(p => p.id !== v.me && p.role && isMafia(p.role)) : [];
  const ready = v.players.filter(p => p.ready).length;
  return `<section class="card stage-card enter"><div class="reveal-wrap">
    <div><div class="kicker">${I('mask')}${t('yourRole')}</div><p class="stage-sub">${t('keepSecret')}</p></div>
    <div class="rcard ${ui.flipped ? 'flipped' : ''}" data-act="flip" role="button" tabindex="0" aria-label="${esc(ui.flipped ? t('tapHide') : t('tapReveal'))}">
      <div class="rcard-inner">
        <div class="rface back"><div class="seal">${I('mask')}</div><div class="hint">${t('tapReveal')}</div></div>
        ${roleCard(role)}
      </div>
    </div>
    ${mates.length ? `<div id="mates" ${ui.flipped ? '' : 'hidden'}><div class="section-label" style="margin-top:0">${t('yourTeam')}</div><div class="mates">${mates.map(p => `<span class="mate">${tok(p, 'xs')}${esc(p.name)} ${roleTag(p.role)}</span>`).join('')}</div></div>` : ''}
    <div class="ready-line">
      <button class="btn ${me.ready ? 'done' : 'gold'} lg" id="readyBtn" data-act="ready" ${me.ready || !ui.flipped ? 'disabled' : ''}>${I('check')}${me.ready ? t('ready') : t('imReady')}</button>
      <div class="ready-dots">${v.players.map(p => `<i class="${p.ready ? 'on' : ''}"></i>`).join('')}</div>
      <small style="color:var(--muted)">${t('readyCount', { a: ready, b: v.players.length })}</small>
    </div>
  </div></section>`;
}

function targetBtn(p, { sel = false, disabled = false, act = 'target', color, sub = '', pips = '', badge = '' } = {}) {
  return `<button class="target ${sel ? 'sel' : ''} ${p.alive ? '' : 'dead-t'}" data-act="${act}" data-id="${p.id}" ${disabled ? 'disabled' : ''} style="--rc:${color}" aria-pressed="${sel}">
    ${badge}${tok(p)}<span class="nm">${esc(p.name)}</span><span class="sub">${sub}</span><span class="pips">${pips}</span></button>`;
}

function nightHTML() {
  const v = view, me = meP();
  if (!me.alive) return spectatorNight();
  const n = v.night; if (!n) return '';
  const color = rc(v.myRole);
  const kind = n.kind;
  const opts = new Set(n.options);
  let list = v.players.filter(p => p.alive && p.id !== v.me);
  if (kind === 'protect') list = v.players.filter(p => p.alive);
  const voters = {};
  if (n.mafiaVotes) for (const [voter, target] of Object.entries(n.mafiaVotes)) (voters[target] ||= []).push(voter);
  let extra = '';
  if (kind === 'shoot') {
    if (n.sniperUsed) return `<section class="card stage-card night-card enter"><div class="phase-orb">${I('moon')}</div><div class="kicker">${t('nightN', { n: v.round })}</div><h1 class="stage-title">${t('bulletUsed')}</h1><p class="stage-sub">${t('waitingOthers')}</p></section>`;
    extra = `<div class="stage-actions"><button class="btn ${n.pick === 'none' ? 'done' : ''}" data-act="target" data-id="none">${I('x')}${t('holdFire')}</button></div>`;
  }
  const pickName = n.pick === 'none' ? t('holdFire') : n.pick ? P(n.pick)?.name : null;
  return `<section class="card stage-card night-card enter">
    <div class="stage-head"><div>
      <div class="phase-orb" style="color:${color};border-color:${color}55;background:${color}1a">${RI(v.myRole)}</div>
      <div class="kicker">${I('moon')}${t('nightN', { n: v.round })} · ${t('r_' + v.myRole)}</div>
      <h1 class="stage-title">${t('k_' + kind)}</h1>
      <p class="stage-sub">${t('k_' + kind + '_note')}</p>
    </div></div>
    <div class="targets">${list.map(p => {
      const mate = kind === 'kill' && isMafia(p.role);
      const pv = (voters[p.id] || []).map(id => tok(P(id), 'xs')).join('');
      return targetBtn(p, { sel: n.pick === p.id, disabled: !opts.has(p.id), color, sub: mate ? t('r_' + p.role) : (kind === 'protect' && n.prevProtect === p.id ? t('lastProtected') : (p.id === v.me ? t('you') : '')), pips: pv });
    }).join('')}</div>
    ${extra}
    <div class="my-pick">${I(n.pick ? 'check' : 'clock')}${pickName ? t('choiceLocked', { name: `<b>${esc(pickName)}</b>` }) : t('noChoice')}</div>
  </section>`;
}

function spectatorNight() {
  return `<section class="card stage-card night-card enter"><div class="ghost-view">${I('skull')}<h1 class="stage-title">${t('nightTitle')}</h1><p>${t('sleeping')}</p></div></section>`;
}

function deathsHTML(deaths) {
  return `<div class="deaths">${deaths.map((d, i) => { const p = P(d.id); return `<div class="death" style="animation-delay:${.3 + i * .5}s">${tok(p)}<div><div class="txt">${esc(t('died_' + d.how, { name: p?.name }))}</div>${p?.role ? `<div class="sub">${t('wasRole', { role: t('r_' + p.role) })}</div>` : ''}</div></div>`; }).join('')}</div>`;
}

function notesHTML(onlyRound = null) {
  const notes = view.notes.filter(n => onlyRound == null || n.round === onlyRound);
  if (!notes.length) return '';
  if (onlyRound != null) {
    const n = notes[notes.length - 1], p = P(n.target);
    return `<div class="inv">${RI('detective')}<div><div style="color:var(--muted);font-size:.88rem">${t('invResult', { name: esc(p?.name) })}</div><div class="res ${n.mafia ? 'bad' : 'good'}">${n.mafia ? t('invMafia') : t('invInnocent')}</div></div></div>`;
  }
  return `<div class="section-label">${t('yourNotes')}</div><div class="notes">${notes.map(n => { const p = P(n.target); return `<div class="note-item">${tok(p, 'xs')}${esc(p?.name)}<span class="r" style="color:${n.mafia ? '#ff7b80' : '#7ff0bd'}">${n.mafia ? t('invMafia') : t('invInnocent')}</span></div>`; }).join('')}</div>`;
}

function dawnHTML() {
  const v = view, ln = v.lastNight || { deaths: [] };
  return `<section class="card stage-card day-card enter">
    <div class="phase-orb orb-sun">${I('sun')}</div>
    <div class="kicker">${t('dayN', { n: v.round })}</div>
    <h1 class="stage-title">${t('dawnTitle')}</h1>
    ${ln.deaths.length ? deathsHTML(ln.deaths) : `<div class="peace">${I(ln.saved ? 'heart' : 'moon')}${ln.saved ? t('peacefulSaved') : t('peaceful')}</div>`}
    ${notesHTML(v.round)}
  </section>`;
}

function aliveStrip() {
  return `<div class="alive-strip">${view.players.map(p => `<span class="person ${p.alive ? '' : 'dead'}">${tok(p, 'xs')}${esc(p.name)}${!p.alive && p.role ? ' ' + roleTag(p.role) : ''}</span>`).join('')}</div>`;
}

function dayHTML() {
  const v = view, me = meP(), alive = v.players.filter(p => p.alive);
  const skipped = (v.skip || []).includes(v.me);
  return `<section class="card stage-card day-card enter">
    <div class="stage-head">
      <div><div class="phase-orb orb-sun">${I('sun')}</div><div class="kicker">${t('dayN', { n: v.round })} · ${t('aliveN', { n: alive.length })}</div><h1 class="stage-title">${t('dayTitle')}</h1><p class="stage-sub">${t('daySub')}</p></div>
      <div class="big-timer" id="bigTimer">${fmtClock(v.endsIn)}</div>
    </div>
    <div class="stage-actions">
      ${me.alive ? `<button class="btn ${skipped ? 'done' : 'gold'}" data-act="skip" ${skipped ? 'disabled' : ''}>${I('vote')}${t('skipToVote')}</button>` : ''}
      <span style="color:var(--muted);font-size:.9rem">${t('skipCount', { a: (v.skip || []).length, b: alive.length })}</span>
      ${v.isHost ? `<button class="btn ghost sm" data-act="hostSkip">${I('skip')}${t('hostSkip')}</button>` : ''}
    </div>
    ${aliveStrip()}
    ${notesHTML()}
  </section>`;
}

function voteHTML() {
  const v = view, me = meP();
  const cands = v.candidates || v.players.filter(p => p.alive).map(p => p.id);
  const byTarget = {}; let voted = 0;
  for (const [voter, target] of Object.entries(v.votes || {})) { (byTarget[target] ||= []).push(voter); voted++; }
  const alive = v.players.filter(p => p.alive);
  const mine = v.votes?.[v.me];
  const canVote = me.alive;
  return `<section class="card stage-card enter" style="border-color:rgba(229,72,77,.2)">
    <div class="stage-head">
      <div><div class="phase-orb red">${I('vote')}</div><div class="kicker" style="color:#ff8b8f">${t('dayN', { n: v.round })}${v.runoff ? ' · ' + t('tieRunoff') : ''}</div><h1 class="stage-title">${t('voteTitle')}</h1><p class="stage-sub">${v.runoff ? t('runoffSub') : t('voteSub')}</p></div>
      <div class="big-timer" id="bigTimer" style="color:#ffb3b5">${fmtClock(v.endsIn)}</div>
    </div>
    <div class="targets">${cands.map(id => P(id)).filter(Boolean).map(p => {
      const vs = byTarget[p.id] || [];
      return targetBtn(p, { act: 'vote', sel: mine === p.id, disabled: !canVote || (p.id === v.me && !v.candidates), color: '#e5484d', sub: p.id === v.me ? t('you') : '', pips: vs.map(id => tok(P(id), 'xs')).join(''), badge: vs.length ? `<span class="count-badge">${vs.length}</span>` : '' });
    }).join('')}</div>
    <div class="stage-actions">
      ${canVote ? `<button class="btn ${mine === 'skip' ? 'done' : ''}" data-act="vote" data-id="skip">${I('x')}${t('abstain')}${byTarget.skip ? ` · ${byTarget.skip.length}` : ''}</button>` : `<span class="note" style="margin:0">${I('skull')}${t('deadCantVote')}</span>`}
      <span style="color:var(--muted);font-size:.9rem">${t('votedCount', { a: voted, b: alive.length })}</span>
      ${v.isHost ? `<button class="btn ghost sm" data-act="hostSkip">${I('skip')}${t('hostSkip')}</button>` : ''}
    </div>
  </section>`;
}

function tallyBars(vd) {
  const rows = vd.tally.filter(x => x.count > 0);
  if (vd.skip) rows.push({ id: 'skip', count: vd.skip });
  const max = Math.max(1, ...rows.map(r => r.count));
  if (!rows.length) return '';
  return `<div class="bars">${rows.sort((a, b) => b.count - a.count).map((r, i) => `<div class="bar-row ${i === 0 && r.id === vd.eliminated ? 'lead' : ''}"><div class="top"><span>${r.id === 'skip' ? t('abstain') : esc(P(r.id)?.name)}</span><span style="color:var(--muted)">${t('votesN', { n: r.count })}</span></div><div class="track"><div class="fill" style="width:${r.count / max * 100}%"></div></div></div>`).join('')}</div>`;
}

function verdictHTML() {
  const v = view, vd = v.verdict; if (!vd) return '';
  const out = vd.eliminated && P(vd.eliminated);
  const reasonText = { tie: t('tieRunoff'), tieNone: t('tieNone'), abstain: t('abstainWin'), none: t('noElim') }[vd.reason] || t('noElim');
  return `<section class="card stage-card enter" style="border-color:rgba(229,72,77,.2)">
    <div class="kicker" style="color:#ff8b8f">${I('vote')}${t('verdictTitle')}</div>
    ${out ? `<div class="verdict-hero">${tok(out, 'xl')}<h2>${esc(t('eliminated', { name: out.name }))}</h2>${out.role ? `<div>${roleTag(out.role)}</div>` : ''}</div>`
      : `<div class="verdict-hero"><div class="phase-orb gold" style="margin:10px 0 0">${I(vd.reason === 'tie' ? 'refresh' : 'info')}</div><h2>${reasonText}</h2></div>`}
    ${tallyBars(vd)}
  </section>`;
}

function overHTML() {
  const v = view, w = v.winner, won = didWin(v);
  const color = w.team === 'mafia' ? 'rgba(229,72,77,.35)' : w.team === 'jester' ? 'rgba(195,139,255,.35)' : 'rgba(227,184,106,.35)';
  const icon = w.team === 'mafia' ? 'r_mafia' : w.team === 'jester' ? 'r_jester' : 'trophy';
  const jName = w.jesterId ? P(w.jesterId)?.name : '';
  const isWinner = p => w.team === 'jester' ? p.id === w.jesterId : w.team === 'mafia' ? isMafia(p.role) : ROLE_META[p.role]?.team === 'town';
  const tl = (v.timeline || []).map(e => {
    if (e.kind === 'night') return `<li><span class="when">${t('nightN', { n: e.round })}</span><span>${e.deaths.length ? e.deaths.map(d => esc(t('died_' + d.how, { name: P(d.id)?.name }))).join(' ') : esc(e.saved ? t('peacefulSaved') : t('peaceful'))}</span></li>`;
    return `<li><span class="when">${t('dayN', { n: e.round })}</span><span>${e.eliminated ? esc(t('eliminated', { name: P(e.eliminated)?.name })) : esc({ tie: t('tieRunoff'), tieNone: t('tieNone'), abstain: t('abstainWin') }[e.reason] || t('noElim'))}</span></li>`;
  }).join('');
  return `<section class="card win-banner enter" style="--wc:${color}">
      <div class="crest" style="color:${w.team === 'mafia' ? '#ff6b70' : w.team === 'jester' ? '#c38bff' : 'var(--gold)'}">${I(icon)}</div>
      <h1>${t('win_' + w.team)}</h1>
      <p class="stage-sub">${esc(t('winSub_' + w.team, { name: jName }))}</p>
      <span class="result ${won ? 'won' : 'lost'}">${won ? t('youWon') : t('youLost')}</span>
      <div class="stage-actions" style="justify-content:center">
        ${v.isHost ? `<button class="btn gold lg" data-act="rematch">${I('refresh')}${t('rematch')}</button>` : `<div class="waiting">${t('waitRematch')}<span class="dots"><i></i><i></i><i></i></span></div>`}
      </div>
    </section>
    <section class="card stage-card enter-2" style="margin-top:20px">
      <div class="section-label" style="margin-top:0">${t('players')}</div>
      <div class="final-grid">${v.players.map(p => `<div class="final ${isWinner(p) ? 'winner' : ''}">${tok(p, 'sm')}<div class="info"><span class="nm">${esc(p.name)}${p.id === v.me ? ` <span class="tag me">${t('you')}</span>` : ''}</span><span>${p.role ? roleTag(p.role) : ''}</span></div></div>`).join('')}</div>
      ${tl ? `<div class="section-label">${t('timeline')}</div><ol class="timeline">${tl}</ol>` : ''}
    </section>`;
}

// ---------------------------------------------------------------- roster & chat
function renderRoster() {
  const v = view; if (!v) return;
  const alive = v.players.filter(p => p.alive).length;
  const inGame = v.phase !== 'lobby';
  $('#roster').innerHTML = `<div class="card-head"><h2>${I('users')}${t('players')} <span class="count">${inGame ? alive + '/' + v.players.length : v.players.length}</span></h2></div>
    <div class="roster-list">${v.players.map(p => `<div class="roster-item ${p.alive ? '' : 'is-dead'}">
      ${tok(p, 'sm', `${p.id === v.hostId ? `<span class="badge">${I('crown')}</span>` : p.bot ? `<span class="badge">${I('bot')}</span>` : ''}${!p.connected && !p.bot ? '<span class="off-dot"></span>' : ''}`)}
      <span class="nm">${esc(p.name)}</span>
      <span class="tags">${p.id === v.me ? `<span class="tag me">${t('you')}</span>` : ''}${p.role && inGame && (!p.alive || v.phase === 'over') ? roleTag(p.role) : ''}${!p.connected && !p.bot ? `<span class="tag">${t('offline')}</span>` : ''}${v.phase === 'reveal' && p.ready ? `<span class="tag" style="color:#7ff0bd">${I('check')}</span>` : ''}</span>
      ${v.isHost && v.phase === 'lobby' && p.id !== v.me ? `<button class="kick" data-act="kick" data-id="${p.id}" aria-label="${esc(t('kick'))} ${esc(p.name)}" title="${esc(t('kick'))}">${I('x')}</button>` : ''}
    </div>`).join('')}</div>`;
}

const CH_LABEL = { day: 'chDay', mafia: 'chMafia', dead: 'chDead' };
function renderChat() {
  const v = view; if (!v) return;
  $('#chatTitle').innerHTML = `${I('chat')}${t('chat')}`;
  const chans = v.channels || [];
  if (!chans.includes(ui.chatCh)) ui.chatCh = chans[0] || 'day';
  $('#chatTabs').innerHTML = chans.length > 1 ? chans.map(c => `<button class="chat-tab ${c === ui.chatCh ? 'on' : ''}" data-act="chatTab" data-ch="${c}">${t(CH_LABEL[c])}</button>`).join('') : '';
  const form = $('#chatForm'), locked = $('#chatLocked');
  form.hidden = !chans.length; locked.hidden = !!chans.length;
  if (!chans.length) locked.innerHTML = `${I('lock')}${t(meP()?.alive ? 'chatLockedNight' : 'chatDeadOnly')}`;
  $('#chatInput').placeholder = chans.length > 1 || ui.chatCh !== 'day' ? `${t(CH_LABEL[ui.chatCh])} · ${t('chatPh')}` : t('chatPh');
  $('#chatSend').innerHTML = I('send');
  $('#chatSend').setAttribute('aria-label', t('send'));
  const log = $('#chatLog');
  const lastId = v.chat.length ? v.chat[v.chat.length - 1].id : 0;
  if (lastId === ui.lastChatId && log.dataset.lang === getLang() && log.childElementCount) return;
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  const fresh = v.chat.filter(m => m.id > ui.lastChatId && !m.sys && m.from !== v.me).length;
  log.dataset.lang = getLang();
  log.innerHTML = v.chat.length ? v.chat.map(m => {
    if (m.sys) return `<div class="msg sys">${esc(t(m.sys, m.vars))}</div>`;
    const p = P(m.from);
    return `<div class="msg ${m.from === v.me ? 'mine' : ''} ${m.ch !== 'day' ? m.ch : ''}">${tok(p, 'xs')}<div class="bubble"><div class="who" style="color:${PALETTE[(p?.color || 0) % PALETTE.length]}">${esc(p?.name || '?')}${m.ch !== 'day' ? ` <span class="tag">${t(CH_LABEL[m.ch])}</span>` : ''}</div><div class="txt">${esc(m.text)}</div></div></div>`;
  }).join('') : `<div class="chat-empty">${t('noMessages')}</div>`;
  if (atBottom || ui.lastChatId === 0) log.scrollTop = log.scrollHeight;
  if (ui.lastChatId && fresh && !ui.chatVisible) { ui.unread += fresh; audio.sfx('click'); }
  ui.lastChatId = lastId;
  updateFab();
}
function updateFab() {
  const fab = $('#chatFab');
  fab.innerHTML = `${I('chat')}${ui.unread ? `<span class="unread">${ui.unread > 9 ? '9+' : ui.unread}</span>` : ''}`;
  fab.setAttribute('aria-label', t('chat'));
}

// ---------------------------------------------------------------- events
function onAct(act, el) {
  audio.unlock();
  switch (act) {
    case 'create': return doCreate();
    case 'join': return doJoin();
    case 'rules': return showRules();
    case 'modal-close': return closeModal();
    case 'modal-ok': { const f = modalOk; closeModal(); return f?.(); }
    case 'lang': {
      const nl = getLang() === 'ar' ? 'en' : 'ar'; setLang(nl); localStorage.setItem('mn-lang', nl); applyLangAttrs();
      if (!view) { if (mode === 'home') renderHome($('#codeIn')?.value); else renderBar(); } else { ui.lastChatId = 0; rerender(); }
      return;
    }
    case 'sound': audio.setSound(!audio.soundOn()); return renderBar();
    case 'voice': audio.setVoice(!audio.voiceEnabled()); return renderBar();
    case 'leave': return leave();
    case 'copy': navigator.clipboard?.writeText(el.dataset.link).then(() => toast(t('copied')), () => toast(el.dataset.link)); return;
    case 'share': navigator.share?.({ title: t('brand'), text: t('tagline'), url: el.dataset.link }).catch(() => {}); return;
    case 'peek': ui.peek = !ui.peek; return renderBar();
    case 'flip': {
      ui.flipped = !ui.flipped; audio.sfx('flip');
      $('.rcard')?.classList.toggle('flipped', ui.flipped);
      const m = $('#mates'); if (m) m.hidden = !ui.flipped;
      const rb = $('#readyBtn'); if (rb && !meP()?.ready) rb.disabled = !ui.flipped;
      return;
    }
    case 'ready': audio.sfx('select'); return send({ t: 'ready' });
    case 'target': audio.sfx('select'); return send({ t: 'night', target: el.dataset.id });
    case 'vote': audio.sfx('select'); return send({ t: 'vote', target: el.dataset.id });
    case 'skip': return send({ t: 'skip' });
    case 'hostSkip': return send({ t: 'hostSkip' });
    case 'start': return send({ t: 'start' });
    case 'rematch': return send({ t: 'rematch' });
    case 'addBot': return send({ t: 'addBot' });
    case 'removeBots': return send({ t: 'removeBots' });
    case 'kick': { const p = P(el.dataset.id); return confirmBox(t('kick'), p?.name || '', () => send({ t: 'kick', target: el.dataset.id }), t('kick'), true); }
    case 'chatTab': ui.chatCh = el.dataset.ch; return renderChat();
    case 'step': return stepSetting(el.dataset.k, +el.dataset.d);
  }
}

function stepSetting(k, d) {
  const st = view.settings, n = Math.max(view.players.length, MIN_PLAYERS);
  if (k === 'mafia') {
    const opts = ['auto', ...Array.from({ length: maxMafia(n) }, (_, i) => i + 1)];
    const i = Math.max(0, opts.indexOf(st.mafia));
    return send({ t: 'settings', patch: { mafia: opts[Math.min(opts.length - 1, Math.max(0, i + d))] } });
  }
  const step = k === 'dayTime' ? 30 : 10;
  send({ t: 'settings', patch: { [k]: st[k] + d * step } });
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) { e.preventDefault(); onAct(el.dataset.act, el); }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.rcard')) { e.preventDefault(); onAct('flip', e.target); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.roleToggle) send({ t: 'settings', patch: { role: el.dataset.roleToggle, on: el.checked } });
  if ('revealToggle' in el.dataset) send({ t: 'settings', patch: { reveal: el.checked } });
});
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
$('#announce').addEventListener('click', () => $('#announce').classList.remove('on'));
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
$('#chatForm').addEventListener('submit', e => {
  e.preventDefault();
  const inp = $('#chatInput'), text = inp.value.trim();
  if (!text) return;
  send({ t: 'chat', text, ch: ui.chatCh });
  inp.value = '';
});
$('#chatFab').addEventListener('click', () => { $('#chatBox').scrollIntoView({ behavior: 'smooth', block: 'end' }); setTimeout(() => $('#chatInput').focus({ preventScroll: true }), 400); });
new IntersectionObserver(([en]) => { ui.chatVisible = en.isIntersecting; if (en.isIntersecting) { ui.unread = 0; updateFab(); } }, { threshold: .3 }).observe($('#chatBox'));
addEventListener('beforeunload', () => { /* host state lives in sessionStorage; a refresh resumes the room */ });

function applyLangAttrs() {
  const l = getLang();
  document.documentElement.lang = l; document.documentElement.dir = t('dir');
  document.title = l === 'ar' ? 'ليلة المافيا · Mafia Night' : 'Mafia Night · ليلة المافيا';
}

// ---------------------------------------------------------------- boot
setLang(detectLang()); applyLangAttrs(); buildScene();
const urlRoom = cleanCode(new URLSearchParams(location.search).get('room'));
const sess = store.get('mn-session');
const fresh = sess && Date.now() - sess.at < 6 * 3600e3 && (!urlRoom || urlRoom === sess.code);
if (fresh && sess.role === 'host') doCreate(sess);
else if (fresh && sess.role === 'client') doJoin(sess);
else { store.del('mn-session'); renderHome(urlRoom.length === 5 ? urlRoom : ''); }
