// Host-authoritative game engine. Runs only in the host's browser.
// Clients receive a filtered view per player, so secret roles never leave the host.
import { ROLE_META, OPTIONAL_ROLES, MIN_PLAYERS, MAX_PLAYERS, buildComposition, countRoles, teamOf, isMafia, maxMafia } from './roles.js';
import { BOT_NAMES, BOT_LINES } from './i18n.js';

const REVEAL_MS = 30000, DAWN_MS = 8000, VERDICT_MS = 7500;
const COLORS = 12;
const rid = () => Math.random().toString(36).slice(2, 10);
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = (a, b) => a + Math.random() * (b - a);

export function freshState(code) {
  return {
    v: 2, code, phase: 'lobby', round: 0, hostId: null, players: [],
    settings: { mafia: 'auto', roles: { doctor: true, detective: true, bodyguard: false, sniper: false, jester: true, godfather: true }, dayTime: 120, nightTime: 45, voteTime: 45, reveal: true },
    endsAt: 0, night: null, prevProtect: {}, sniperUsed: false,
    votes: {}, candidates: null, runoff: false, skip: [],
    lastNight: null, verdict: null, winner: null,
    chat: [], notes: {}, timeline: [], seq: 0,
  };
}

export class Game {
  constructor({ code, state, out, persist, lang }) {
    this.s = state || freshState(code);
    this.out = out;               // (playerId, message) => void
    this.persist = persist || (() => {});
    this.lang = lang || 'ar';
    this.botTimers = [];
    this.lastSay = {};
    this.pending = false;
    this.interval = setInterval(() => this.tick(), 300);
    if (this.s.phase !== 'lobby' && this.s.phase !== 'over') this.scheduleBots();
  }

  destroy() { clearInterval(this.interval); this.clearBots(); }

  // ---------- helpers ----------
  get players() { return this.s.players; }
  p(id) { return this.s.players.find(x => x.id === id); }
  alive() { return this.s.players.filter(x => x.alive); }
  isHost(id) { return id === this.s.hostId; }
  changed() {
    if (this.pending) return;
    this.pending = true;
    queueMicrotask(() => { this.pending = false; this.persist(this.s); this.broadcast(); });
  }
  broadcast() {
    for (const pl of this.s.players) if (!pl.bot) this.out(pl.id, { t: 'state', view: this.viewFor(pl.id) });
  }
  setPhase(phase, ms) {
    this.s.phase = phase;
    this.s.endsAt = ms ? Date.now() + ms : 0;
    this.clearBots();
    this.scheduleBots();
    this.changed();
  }
  addTimeline(e) { this.s.timeline.push({ round: this.s.round, ...e }); }

  // ---------- membership ----------
  join(name, token) {
    name = String(name || '').trim().replace(/\s+/g, ' ');
    const existing = token && this.s.players.find(x => x.token === token);
    if (existing) { existing.connected = true; this.changed(); return { player: existing }; }
    if (!name || name.length > 20) return { error: 'e_name' };
    if (this.s.phase !== 'lobby') return { error: 'e_started' };
    if (this.s.players.length >= MAX_PLAYERS) return { error: 'e_full' };
    if (this.s.players.some(x => x.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return { error: 'e_nameTaken' };
    const used = new Set(this.s.players.map(x => x.color));
    let color = 0; while (used.has(color) && color < COLORS - 1) color++;
    const player = { id: rid(), token: token || rid() + rid(), name, color, bot: false, connected: true, role: null, alive: true, ready: false, died: null };
    this.s.players.push(player);
    if (!this.s.hostId) this.s.hostId = player.id;
    this.sys('joined', { name });
    this.changed();
    return { player };
  }

  disconnect(id) {
    const pl = this.p(id); if (!pl) return;
    if (this.s.phase === 'lobby' && id !== this.s.hostId) this.s.players = this.s.players.filter(x => x.id !== id);
    else pl.connected = false;
    this.changed();
  }

  sys(key, vars) { this.s.chat.push({ id: ++this.s.seq, sys: key, vars, ch: 'day', t: Date.now() }); this.trimChat(); }
  trimChat() { if (this.s.chat.length > 250) this.s.chat.splice(0, this.s.chat.length - 250); }

  // ---------- message entry point ----------
  handle(id, msg) {
    const pl = this.p(id);
    if (!pl || !msg || typeof msg.t !== 'string') return 'e_invalid';
    try {
      switch (msg.t) {
        case 'chat': return this.say(id, msg.text, msg.ch);
        case 'settings': return this.updateSettings(id, msg.patch);
        case 'addBot': return this.addBot(id);
        case 'removeBots': return this.removeBots(id);
        case 'kick': return this.kick(id, msg.target);
        case 'start': return this.start(id);
        case 'ready': return this.ready(id);
        case 'night': return this.nightAct(id, msg.target);
        case 'skip': return this.skipDay(id);
        case 'hostSkip': return this.hostSkip(id);
        case 'vote': return this.vote(id, msg.target);
        case 'rematch': return this.rematch(id);
        default: return 'e_invalid';
      }
    } catch (e) { console.error(e); return 'e_invalid'; }
  }

  // ---------- lobby ----------
  updateSettings(id, patch) {
    if (!this.isHost(id) || this.s.phase !== 'lobby' || !patch || typeof patch !== 'object') return 'e_invalid';
    const st = this.s.settings;
    if ('mafia' in patch) st.mafia = patch.mafia === 'auto' ? 'auto' : Math.min(Math.max(1, parseInt(patch.mafia) || 1), maxMafia(MAX_PLAYERS));
    if (patch.role && OPTIONAL_ROLES.includes(patch.role)) st.roles[patch.role] = !!patch.on;
    for (const [k, lo, hi] of [['dayTime', 30, 600], ['nightTime', 20, 120], ['voteTime', 20, 120]]) {
      if (k in patch) st[k] = Math.min(hi, Math.max(lo, parseInt(patch[k]) || lo));
    }
    if ('reveal' in patch) st.reveal = !!patch.reveal;
    this.changed();
  }

  addBot(id) {
    if (!this.isHost(id) || this.s.phase !== 'lobby' || this.s.players.length >= MAX_PLAYERS) return 'e_invalid';
    const taken = new Set(this.s.players.map(x => x.name));
    const pool = BOT_NAMES[this.lang] || BOT_NAMES.en;
    const name = pool.find(n => !taken.has(n)) || ('Bot ' + (this.s.players.length + 1));
    const used = new Set(this.s.players.map(x => x.color));
    let color = 0; while (used.has(color) && color < COLORS - 1) color++;
    this.s.players.push({ id: rid(), token: rid(), name, color, bot: true, connected: true, role: null, alive: true, ready: false, died: null });
    this.changed();
  }

  removeBots(id) {
    if (!this.isHost(id) || this.s.phase !== 'lobby') return 'e_invalid';
    this.s.players = this.s.players.filter(x => !x.bot);
    this.changed();
  }

  kick(id, target) {
    if (!this.isHost(id) || this.s.phase !== 'lobby' || target === id) return 'e_invalid';
    const pl = this.p(target); if (!pl) return 'e_invalid';
    this.s.players = this.s.players.filter(x => x.id !== target);
    if (!pl.bot) this.out(target, { t: 'kicked' });
    this.changed();
  }

  start(id) {
    if (!this.isHost(id) || this.s.phase !== 'lobby') return 'e_invalid';
    // drop humans who disconnected while in the lobby
    this.s.players = this.s.players.filter(x => x.connected || x.id === this.s.hostId);
    const n = this.s.players.length;
    if (n < MIN_PLAYERS) return 'e_invalid';
    const roles = shuffle(buildComposition(n, this.s.settings));
    this.s.players.forEach((pl, i) => { pl.role = roles[i]; pl.alive = true; pl.ready = pl.bot; pl.died = null; });
    Object.assign(this.s, { round: 0, night: null, prevProtect: {}, sniperUsed: false, votes: {}, candidates: null, runoff: false, skip: [], lastNight: null, verdict: null, winner: null, notes: {}, timeline: [] });
    this.s.chat = this.s.chat.filter(m => m.ch === 'day').slice(-20);
    this.setPhase('reveal', REVEAL_MS);
  }

  rematch(id) {
    if (!this.isHost(id) || this.s.phase !== 'over') return 'e_invalid';
    this.s.players = this.s.players.filter(x => x.bot || x.connected || x.id === this.s.hostId);
    this.s.players.forEach(pl => { pl.role = null; pl.alive = true; pl.ready = false; pl.died = null; });
    Object.assign(this.s, { round: 0, winner: null, verdict: null, lastNight: null, votes: {}, notes: {}, timeline: [], skip: [] });
    this.setPhase('lobby', 0);
  }

  // ---------- reveal ----------
  ready(id) {
    const pl = this.p(id);
    if (this.s.phase !== 'reveal' || !pl) return 'e_invalid';
    pl.ready = true;
    if (this.s.players.every(x => x.ready || !x.connected)) this.s.endsAt = Math.min(this.s.endsAt, Date.now() + 1200);
    this.changed();
  }

  // ---------- night ----------
  startNight() {
    this.s.round++;
    this.s.night = { acts: {}, mafiaVotes: {} };
    this.s.votes = {}; this.s.candidates = null; this.s.runoff = false; this.s.skip = [];
    this.setPhase('night', this.s.settings.nightTime * 1000);
  }

  nightOptions(pl) {
    const kind = ROLE_META[pl.role].night;
    const others = this.alive().filter(x => x.id !== pl.id);
    switch (kind) {
      case 'kill': return others.filter(x => !isMafia(x.role)).map(x => x.id);
      case 'protect': return this.alive().filter(x => x.id !== this.s.prevProtect[pl.id]).map(x => x.id);
      case 'shoot': return this.s.sniperUsed ? [] : others.map(x => x.id);
      default: return others.map(x => x.id);
    }
  }

  nightAct(id, target) {
    const pl = this.p(id);
    if (this.s.phase !== 'night' || !pl || !pl.alive) return 'e_invalid';
    const kind = ROLE_META[pl.role].night;
    if (kind === 'shoot' && target === 'none' && !this.s.sniperUsed) { this.s.night.acts[id] = 'none'; }
    else {
      if (!this.nightOptions(pl).includes(target)) return 'e_invalid';
      if (kind === 'kill') this.s.night.mafiaVotes[id] = target;
      else this.s.night.acts[id] = target;
    }
    if (this.nightDone()) this.s.endsAt = Math.min(this.s.endsAt, Date.now() + 2500);
    this.changed();
  }

  nightDone() {
    const n = this.s.night;
    return this.alive().every(pl => {
      const kind = ROLE_META[pl.role].night;
      if (kind === 'kill') return n.mafiaVotes[pl.id];
      if (kind === 'shoot') return this.s.sniperUsed || n.acts[pl.id];
      if (kind === 'suspect') return true;
      return n.acts[pl.id];
    });
  }

  resolveNight() {
    const s = this.s, n = s.night, aliveAtDusk = this.alive();
    const find = role => aliveAtDusk.find(x => x.role === role);
    // mafia target
    let target = null;
    const gf = find('godfather');
    const validKill = t => { const x = this.p(t); return x && x.alive && !isMafia(x.role); };
    if (gf && validKill(n.mafiaVotes[gf.id])) target = n.mafiaVotes[gf.id];
    else {
      const counts = {};
      for (const [voter, t] of Object.entries(n.mafiaVotes)) {
        const v = this.p(voter);
        if (v && v.alive && isMafia(v.role) && validKill(t)) counts[t] = (counts[t] || 0) + 1;
      }
      const max = Math.max(0, ...Object.values(counts));
      if (max) target = pick(Object.keys(counts).filter(k => counts[k] === max));
    }
    const attacks = [];
    if (target) attacks.push({ by: 'mafia', target });
    const sn = find('sniper');
    if (sn && !s.sniperUsed && n.acts[sn.id] && n.acts[sn.id] !== 'none' && this.p(n.acts[sn.id])?.alive) {
      attacks.push({ by: 'sniper', target: n.acts[sn.id], shooter: sn.id });
      s.sniperUsed = true;
    }
    const doc = find('doctor');
    const protectedId = doc ? n.acts[doc.id] || null : null;
    if (doc) s.prevProtect[doc.id] = protectedId;
    const bg = find('bodyguard');
    const guarded = bg ? n.acts[bg.id] || null : null;
    const deaths = []; let saved = false;
    const kill = (pid, how) => { if (!deaths.some(d => d.id === pid)) deaths.push({ id: pid, how }); };
    for (const a of attacks) {
      if (a.target === protectedId) { saved = true; continue; }
      if (bg && guarded === a.target && !deaths.some(d => d.id === bg.id)) { kill(bg.id, 'guard'); continue; }
      kill(a.target, a.by);
      if (a.by === 'sniper' && !isMafia(this.p(a.target).role)) kill(a.shooter, 'guilt');
    }
    // detective learns the truth (godfather looks innocent)
    const det = find('detective');
    if (det && n.acts[det.id]) {
      const tp = this.p(n.acts[det.id]);
      (s.notes[det.id] ||= []).push({ round: s.round, target: tp.id, mafia: isMafia(tp.role) && tp.role !== 'godfather' });
    }
    for (const d of deaths) { const x = this.p(d.id); x.alive = false; x.died = { round: s.round, how: d.how }; }
    s.lastNight = { round: s.round, deaths, saved: saved && deaths.length === 0 ? true : saved };
    this.addTimeline({ kind: 'night', deaths: deaths.map(d => ({ id: d.id, how: d.how })), saved });
    this.setPhase('dawn', DAWN_MS + deaths.length * 2500);
  }

  // ---------- day ----------
  startDay() {
    if (this.checkWin()) return;
    this.s.skip = [];
    this.setPhase('day', this.s.settings.dayTime * 1000);
  }

  skipDay(id) {
    const pl = this.p(id);
    if (this.s.phase !== 'day' || !pl || !pl.alive || this.s.skip.includes(id)) return 'e_invalid';
    this.s.skip.push(id);
    if (this.s.skip.length > this.alive().length / 2) this.startVote(null, false);
    else this.changed();
  }

  hostSkip(id) {
    if (!this.isHost(id)) return 'e_invalid';
    if (['day', 'reveal', 'dawn', 'verdict', 'night', 'vote'].includes(this.s.phase)) { this.s.endsAt = Date.now(); this.tick(); }
  }

  // ---------- vote ----------
  startVote(candidates, runoff) {
    this.s.votes = {};
    this.s.candidates = candidates;
    this.s.runoff = runoff;
    this.setPhase('vote', this.s.settings.voteTime * 1000);
  }

  vote(id, target) {
    const pl = this.p(id);
    if (this.s.phase !== 'vote' || !pl || !pl.alive) return 'e_invalid';
    const allowed = this.s.candidates || this.alive().map(x => x.id);
    if (target !== 'skip' && (!allowed.includes(target) || !this.p(target)?.alive || target === id && !this.s.candidates)) return 'e_invalid';
    this.s.votes[id] = target;
    if (this.alive().every(x => this.s.votes[x.id])) this.s.endsAt = Math.min(this.s.endsAt, Date.now() + 2500);
    this.changed();
  }

  resolveVote() {
    const s = this.s;
    const cands = s.candidates || this.alive().map(x => x.id);
    const counts = Object.fromEntries(cands.map(c => [c, 0]));
    let skip = 0;
    for (const pl of this.alive()) {
      const v = s.votes[pl.id];
      if (v === 'skip') skip++;
      else if (v in counts) counts[v]++;
    }
    const tally = Object.entries(counts).map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
    const top = tally[0]?.count || 0;
    const leaders = tally.filter(x => x.count === top && top > 0);
    const verdict = { tally, skip, eliminated: null, tie: null, runoffNext: false, reason: null };
    if (!top || skip >= top) verdict.reason = top ? 'abstain' : 'none';
    else if (leaders.length > 1) {
      verdict.tie = leaders.map(x => x.id);
      if (!s.runoff) { verdict.runoffNext = true; verdict.reason = 'tie'; }
      else verdict.reason = 'tieNone';
    } else {
      const pl = this.p(leaders[0].id);
      pl.alive = false; pl.died = { round: s.round, how: 'vote' };
      verdict.eliminated = pl.id;
    }
    s.verdict = verdict;
    this.addTimeline({ kind: 'vote', eliminated: verdict.eliminated, reason: verdict.reason });
    this.setPhase('verdict', VERDICT_MS);
  }

  afterVerdict() {
    const v = this.s.verdict;
    if (v.runoffNext) return this.startVote(v.tie, true);
    const out = v.eliminated && this.p(v.eliminated);
    if (out && out.role === 'jester') return this.finish('jester', out.id);
    if (this.checkWin()) return;
    this.startNight();
  }

  // ---------- win ----------
  checkWin() {
    const al = this.alive();
    const m = al.filter(x => isMafia(x.role)).length;
    if (m === 0) { this.finish('town'); return true; }
    if (m >= al.length - m) { this.finish('mafia'); return true; }
    return false;
  }

  finish(team, jesterId) {
    this.s.winner = { team, jesterId: jesterId || null };
    this.setPhase('over', 0);
  }

  // ---------- clock ----------
  tick() {
    const s = this.s;
    if (!s.endsAt || Date.now() < s.endsAt) return;
    s.endsAt = 0;
    switch (s.phase) {
      case 'reveal': return this.startNight();
      case 'night': return this.resolveNight();
      case 'dawn': return this.startDay();
      case 'day': return this.startVote(null, false);
      case 'vote': return this.resolveVote();
      case 'verdict': return this.afterVerdict();
    }
  }

  // ---------- chat ----------
  chatChannels(pl) {
    const ph = this.s.phase;
    if (ph === 'lobby' || ph === 'over') return ['day'];
    if (!pl.alive) return ['dead'];
    const ch = [];
    if (ph !== 'night') ch.push('day');
    if (isMafia(pl.role)) ch.push('mafia');
    return ch;
  }

  say(id, text, ch) {
    const pl = this.p(id);
    text = String(text || '').trim().slice(0, 240);
    if (!pl || !text) return 'e_invalid';
    if (!this.chatChannels(pl).includes(ch)) return 'e_invalid';
    const now = Date.now();
    if (now - (this.lastSay[id] || 0) < 700) return 'e_slow';
    this.lastSay[id] = now;
    this.s.chat.push({ id: ++this.s.seq, from: id, ch, text, t: now });
    this.trimChat();
    this.changed();
  }

  // ---------- per-player view ----------
  viewFor(pid) {
    const s = this.s, me = this.p(pid);
    if (!me) return null;
    const inGame = s.phase !== 'lobby';
    const over = s.phase === 'over';
    const spectator = inGame && !over && !me.alive;
    const myTeam = me.role ? teamOf(me.role) : null;
    const seeRole = pl => !!pl.role && (over || pl.id === pid || spectator || (!pl.alive && s.settings.reveal) || (myTeam === 'mafia' && isMafia(pl.role)));
    const view = {
      code: s.code, phase: s.phase, round: s.round, endsIn: s.endsAt ? Math.max(0, s.endsAt - Date.now()) : 0,
      hostId: s.hostId, me: pid, isHost: pid === s.hostId,
      settings: s.settings,
      players: s.players.map(pl => ({
        id: pl.id, name: pl.name, color: pl.color, bot: pl.bot, connected: pl.connected, alive: pl.alive,
        ready: pl.ready, role: seeRole(pl) ? pl.role : null, died: pl.died,
      })),
      myRole: me.role, alive: me.alive, spectator,
      composition: inGame ? countRoles(s.players.map(x => x.role)) : countRoles(buildComposition(s.players.length, s.settings)),
      lastNight: s.lastNight, verdict: (s.phase === 'verdict' || over) ? s.verdict : null,
      winner: s.winner, timeline: over ? s.timeline : null,
      notes: s.notes[pid] || [],
      chat: [], channels: this.chatChannels(me),
    };
    const readable = ['day'];
    if (myTeam === 'mafia' || spectator || over) readable.push('mafia');
    if (spectator || over || !me.alive) readable.push('dead');
    view.chat = s.chat.filter(m => readable.includes(m.ch)).slice(-120);

    if (s.phase === 'night' && me.alive && me.role) {
      const kind = ROLE_META[me.role].night;
      view.night = {
        kind, options: this.nightOptions(me),
        pick: kind === 'kill' ? s.night.mafiaVotes[pid] || null : s.night.acts[pid] || null,
        mafiaVotes: myTeam === 'mafia' ? s.night.mafiaVotes : null,
        sniperUsed: kind === 'shoot' ? s.sniperUsed : undefined,
        prevProtect: kind === 'protect' ? s.prevProtect[pid] || null : undefined,
      };
    }
    if (s.phase === 'vote' || s.phase === 'verdict') {
      view.votes = s.votes; view.candidates = s.candidates; view.runoff = s.runoff;
    }
    if (s.phase === 'day') view.skip = s.skip;
    return view;
  }

  // ---------- bots ----------
  clearBots() { this.botTimers.forEach(clearTimeout); this.botTimers = []; }
  later(fn, ms) { this.botTimers.push(setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, ms)); }
  window(maxFrac = 0.6) { const left = this.s.endsAt ? this.s.endsAt - Date.now() : 10000; return Math.max(800, Math.min(left * maxFrac, 12000)); }

  scheduleBots() {
    const s = this.s, bots = s.players.filter(x => x.bot && x.alive);
    if (!bots.length) return;
    const lines = BOT_LINES[this.lang] || BOT_LINES.en;
    if (s.phase === 'night') {
      for (const b of bots) this.later(() => {
        if (s.phase !== 'night') return;
        const opts = this.nightOptions(b); const kind = ROLE_META[b.role].night;
        if (kind === 'shoot') return this.nightAct(b.id, (s.round >= 2 && Math.random() < 0.3 && opts.length) ? pick(opts) : 'none');
        if (!opts.length) return;
        let target = pick(opts);
        if (kind === 'kill') { const mates = Object.values(s.night.mafiaVotes).filter(t => opts.includes(t)); if (mates.length && Math.random() < 0.8) target = pick(mates); }
        if (kind === 'investigate') { const done = new Set((s.notes[b.id] || []).map(x => x.target)); const fresh = opts.filter(o => !done.has(o)); if (fresh.length) target = pick(fresh); }
        this.nightAct(b.id, target);
      }, rnd(1500, this.window()));
    } else if (s.phase === 'day') {
      for (const b of bots) {
        if (Math.random() < 0.55) this.later(() => {
          if (s.phase !== 'day') return;
          const others = this.alive().filter(x => x.id !== b.id && !(isMafia(b.role) && isMafia(x.role)));
          if (others.length) this.say(b.id, pick(lines).replace('{name}', pick(others).name), 'day');
        }, rnd(2500, this.window(0.5)));
        this.later(() => { if (s.phase === 'day') this.skipDay(b.id); }, rnd(this.window(0.4), this.window(0.9)));
      }
    } else if (s.phase === 'vote') {
      for (const b of bots) this.later(() => {
        if (s.phase !== 'vote') return;
        const allowed = (s.candidates || this.alive().map(x => x.id)).filter(id => id !== b.id || s.candidates);
        let target = Math.random() < 0.12 ? 'skip' : pick(allowed.length ? allowed : ['skip']);
        if (isMafia(b.role)) { const town = allowed.filter(id => !isMafia(this.p(id).role)); if (town.length) target = pick(town); }
        const known = (s.notes[b.id] || []).find(n => n.mafia && allowed.includes(n.target) && this.p(n.target).alive);
        if (known) target = known.target;
        // follow the crowd sometimes
        const tally = {}; Object.values(s.votes).forEach(v => { if (v !== 'skip') tally[v] = (tally[v] || 0) + 1; });
        const lead = Object.entries(tally).sort((a, c) => c[1] - a[1])[0];
        if (!known && lead && allowed.includes(lead[0]) && lead[0] !== b.id && Math.random() < 0.45 && !(isMafia(b.role) && isMafia(this.p(lead[0]).role))) target = lead[0];
        this.vote(b.id, target);
      }, rnd(1500, this.window(0.7)));
    }
  }
}
