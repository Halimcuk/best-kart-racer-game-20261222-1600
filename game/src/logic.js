// Pure race rules for KAPUAS DAWN MARKET GP 1979 (no DOM, unit-testable in Node).
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;
export const TURN_COUNT = 12;
export const ITEMS = [
  { id: 'durian', name: 'Durian Spike', icon: '◆', color: '#8bc34a', desc: 'Drop a spiky durian behind you' },
  { id: 'chili', name: 'Chili Boost', icon: '▲', color: '#e53935', desc: 'Fiery speed burst' },
  { id: 'umbrella', name: 'Umbrella Shield', icon: '☂', color: '#29b6f6', desc: 'Blocks one hit for 8s' },
  { id: 'banana', name: 'Banana Net', icon: '◐', color: '#fdd835', desc: 'Slippery net trap behind you' },
  { id: 'horn', name: 'River Horn', icon: '♪', color: '#ab47bc', desc: 'Stuns karts close by' },
  { id: 'tea', name: 'Iced Tea', icon: '▣', color: '#ff9800', desc: 'Instant max drift charge' },
];
export function lapFromProgress(progress, trackLength) {
  if (progress < 0) return 1;
  return Math.min(TOTAL_LAPS, Math.floor(progress / trackLength) + 1);
}
export function isFinished(progress, trackLength) {
  return progress >= TOTAL_LAPS * trackLength;
}
export function rankRacers(racers) {
  return [...racers].sort((a, b) => (b.progress - a.progress) || (a.id - b.id));
}
export function positionOf(racers, id) {
  return rankRacers(racers).findIndex(r => r.id === id) + 1;
}
// Drift charge tiers: hold drift while steering; release for boost.
export function driftTier(charge) {
  if (charge >= 2.4) return 3;
  if (charge >= 1.4) return 2;
  if (charge >= 0.6) return 1;
  return 0;
}
export function driftBoostSpeed(tier) { return [0, 90, 150, 230][tier] || 0; }
// Bridge shortcut only exists once the tide rises on lap 2.
export function bridgeOpen(lap) { return lap >= 2; }
export function marketOpen(lap) { return lap >= 3; }
// Apply an item to a racer-like object; returns an event describing world spawns.
export function applyItem(user, itemId, racers) {
  switch (itemId) {
    case 'chili': user.boost = Math.max(user.boost || 0, 2.2); return { type: 'boost' };
    case 'umbrella': user.shield = 8; return { type: 'shield' };
    case 'tea': user.driftCharge = 2.6; return { type: 'drift' };
    case 'durian': return { type: 'trap', kind: 'durian', at: user.progress - 60, lane: user.lane };
    case 'banana': return { type: 'trap', kind: 'banana', at: user.progress - 60, lane: user.lane };
    case 'horn': {
      let hit = 0;
      for (const r of racers) {
        if (r.id !== user.id && Math.abs(r.progress - user.progress) < 260) {
          if (r.shield > 0) { r.shield = 0; } else { r.stun = Math.max(r.stun || 0, 1.4); hit++; }
        }
      }
      return { type: 'horn', hit };
    }
    default: return { type: 'none' };
  }
}
export function hitTrap(racer, kind) {
  if (racer.shield > 0) { racer.shield = 0; return 'blocked'; }
  racer.stun = Math.max(racer.stun || 0, kind === 'durian' ? 1.8 : 1.2);
  racer.spin = kind === 'durian' ? 2.2 : 1.4;
  return 'stunned';
}
export function formatTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export function ordinal(n) { return n + (['th','st','nd','rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th'); }
