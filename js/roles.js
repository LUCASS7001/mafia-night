// Role definitions and composition rules. Pure data, shared by host and clients.

export const ROLE_META = {
  godfather: { team: 'mafia',  night: 'kill',        color: '#ff4d6d' },
  mafia:     { team: 'mafia',  night: 'kill',        color: '#e5484d' },
  doctor:    { team: 'town',   night: 'protect',     color: '#3ddc97' },
  detective: { team: 'town',   night: 'investigate', color: '#f5b83d' },
  bodyguard: { team: 'town',   night: 'guard',       color: '#4cb4ff' },
  sniper:    { team: 'town',   night: 'shoot',       color: '#ff8a4c' },
  jester:    { team: 'jester', night: 'suspect',     color: '#c38bff' },
  citizen:   { team: 'town',   night: 'suspect',     color: '#9fb4d8' },
};

export const ROLE_ORDER = ['godfather', 'mafia', 'doctor', 'detective', 'bodyguard', 'sniper', 'jester', 'citizen'];
export const OPTIONAL_ROLES = ['doctor', 'detective', 'bodyguard', 'sniper', 'jester', 'godfather'];
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 16;

export const teamOf = role => ROLE_META[role]?.team || null;
export const isMafia = role => teamOf(role) === 'mafia';

export function maxMafia(n) { return Math.max(1, Math.floor((n - 1) / 2)); }
export function autoMafia(n) { return Math.max(1, Math.floor((n + 1) / 3.5)); }

// Returns the list of roles for n players given lobby settings.
export function buildComposition(n, settings) {
  if (n < 1) return [];
  let mafia = settings.mafia === 'auto' ? autoMafia(n) : Number(settings.mafia) || 1;
  mafia = Math.min(Math.max(1, mafia), maxMafia(Math.max(n, 2)));
  const list = [];
  if (settings.roles.godfather && mafia >= 2) { list.push('godfather'); mafia--; }
  for (let i = 0; i < mafia; i++) list.push('mafia');
  for (const r of ['doctor', 'detective', 'bodyguard', 'sniper', 'jester']) {
    if (settings.roles[r] && list.length < n - 1) list.push(r);
  }
  while (list.length < n) list.push('citizen');
  return list.slice(0, n);
}

export function countRoles(list) {
  const out = {};
  for (const r of list) out[r] = (out[r] || 0) + 1;
  return ROLE_ORDER.filter(r => out[r]).map(r => ({ role: r, count: out[r] }));
}
