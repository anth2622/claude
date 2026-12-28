// Camera rules for the library drills in drills.js. coach.js runs them.
// Each frame gives a body in torso lengths, so distance from the phone doesn't matter:
//   arms: [near, far] or null. up: wrist above the nose. high: above the shoulder. reach: wrist to shoulder. out: sideways part of that.
//   both: the straighter knee, so a low number means both are bent. lean: degrees from upright.
// Kinds: reps counts, hold runs the clock only in good form, tips watches form but can't count.
const LM = { sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28] };
const bend = (a, b, c) => { const t = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x)) * 180 / Math.PI; return t > 180 ? 360 - t : t; };

export function readBody(lm, aspect, legs) {
  const p = i => ({ x: lm[i].x * aspect, y: lm[i].y, v: lm[i].visibility ?? 1 });
  const ok = (s, min) => Math.min(...['sh', 'hip', ...(legs ? ['kn', 'an'] : [])].map(k => p(LM[k][s]).v)) >= min;
  const s = ok(0, 0.5) ? 0 : ok(1, 0.5) ? 1 : -1;
  if (s < 0) return null;
  const sh = p(LM.sh[s]), hip = p(LM.hip[s]), nose = p(0), torso = Math.hypot(sh.x - hip.x, sh.y - hip.y) || 0.01;
  const arm = i => {
    const a = p(LM.sh[i]), e = p(LM.el[i]), w = p(LM.wr[i]);
    if (Math.min(e.v, w.v) < 0.4) return null;
    return { x: w.x / torso, y: w.y / torso, elbow: bend(a, e, w), up: w.y < nose.y, high: w.y < a.y, reach: Math.hypot(w.x - a.x, w.y - a.y) / torso,
      out: Math.abs(w.x - a.x) / torso, elbowDrop: (e.y - a.y) / torso, belowHip: (w.y - hip.y) / torso };
  };
  const leg = i => {
    const h = p(LM.hip[i]), k = p(LM.kn[i]), a = p(LM.an[i]);
    return Math.min(k.v, a.v) < 0.4 ? null : { knee: bend(h, k, a), foot: (h.y - a.y) / torso }; // foot: 0 at hip height, about -1.6 on the floor
  };
  const ls = [leg(0), leg(1)].filter(Boolean);
  return { arms: [arm(s), arm(1 - s)], legs: ls, both: ls.length ? Math.max(...ls.map(l => l.knee)) : 180,
    lean: Math.atan2(Math.abs(sh.x - hip.x), hip.y - sh.y) * 180 / Math.PI };
}
const some = m => m.arms.filter(Boolean);

// A one-hand finish: the hand goes above your head, straightens, and comes down.
const finish = { kind: 'reps', step(m, s, t) {
  const up = some(m).filter(a => a.up);
  if (up.length) { s.from ??= t; s.peak = Math.max(s.peak ?? 0, ...up.map(a => a.elbow)); return {}; }
  if (s.from === undefined) return {};
  const long = t - s.from >= 80, full = s.peak > 135; s.from = undefined; s.peak = 0;
  return !long ? {} : full ? { rep: true } : { cue: 'Reach all the way up' };
} };
const pass = overhead => ({ kind: 'reps', step(m, s) {
  const arms = some(m); if (!arms.length) return {};
  const a = arms.reduce((x, y) => y.out > x.out ? y : x);
  if (!s.load) { if (arms.some(x => x.elbow < 110 && (overhead ? x.up : x.reach < 0.75))) { s.load = true; s.peak = 0; } return {}; }
  s.peak = Math.max(s.peak, a.out > 0.4 ? a.elbow : 0);
  if (a.elbow > 136 && a.out > 0.55) { s.load = false; return { rep: true, cue: overhead && !a.high ? 'Keep the ball up high' : null }; }
  if (s.peak > 122 && a.elbow < 105) { s.peak = 0; return { cue: 'Finish with straight arms' }; }
  return {};
} });
const toss = { kind: 'reps', step(m, s, t) {
  for (const i of [0, 1]) {
    const a = m.arms[i]; if (!a) continue;
    if (a.high && a.elbow < 118) { s[i] = t; s.drop = a.elbowDrop; }
    else if (s[i] && a.high && a.elbow > 138) { const quick = t - s[i] < 900; s[0] = s[1] = 0; if (quick) return { rep: true, cue: s.drop > 0.3 ? 'Get your elbow up to your shoulder' : null }; }
    else if (!a.high) s[i] = 0;
  }
  return {};
} };
const grab = { kind: 'reps', step(m, s, t) {
  const [a, b] = m.arms;
  const together = a && b && Math.hypot(a.x - b.x, a.y - b.y) < 0.45 && a.belowHip < -0.2;
  const far = together ? Math.max(a.reach, b.reach) : 0;
  if (!s.out) {
    if (far > 0.78) { s.out = t; s.near = 0; return { rep: true }; }
    if (together) { s.near ||= t; if (t - s.near > 900 && !s.told) { s.told = true; return { cue: 'Reach out to meet the ball' }; } } else { s.near = 0; s.told = false; }
    return {};
  }
  if (far < 0.62) { s.out = 0; s.near = t; s.told = true; } // tucked, or hands apart: ready for the next one. No tip about the tuck itself
  return {};
} };
const board = { kind: 'reps', step(m, s, t) {
  const arms = some(m), n = arms.filter(a => a.up).length;
  if (n) { s.from ??= t; s.two ||= n === arms.length; return {}; }
  if (s.from === undefined) return {};
  const long = t - s.from >= 80, two = s.two; s.from = undefined; s.two = false;
  return !long ? {} : two ? { rep: true } : { cue: 'Go up with two hands' };
} };
const contest = { kind: 'reps', legs: true, step(m, s, t) {
  if (!some(m).some(a => a.up)) { const high = s.up && !s.done; s.up = 0; s.done = false; return high ? { cue: 'Sit lower at the end' } : {}; }
  s.up ||= t;
  if (!s.done && m.both < 150 && t - s.up >= 80) { s.done = true; return { rep: true }; }
  return {};
} };
const fireOut = { kind: 'reps', legs: true, step(m, s, t) {
  const down = some(m).some(a => a.belowHip > 0.45) && m.lean > 35;
  if (down) { s.from ??= t; s.flat ||= m.lean > 62; return {}; }
  if (s.from === undefined || !some(m).length) return {};
  const set = t - s.from >= 250, flat = s.flat; s.from = undefined; s.flat = false;
  return set ? { rep: true, cue: flat ? null : 'Get your back flatter' } : {};
} };
const boot = { kind: 'reps', legs: true, step(m, s) {
  if (!m.legs.length) return {};
  const top = Math.max(...m.legs.filter(l => l.knee > 118).map(l => l.foot), -9);
  s.top = Math.max(s.top ?? -9, top);
  if (top > -1.15) return {};
  const h = s.top; s.top = -9;
  return h > -0.75 ? { rep: true, cue: h < -0.4 ? 'Follow through higher' : null } : {};
} };

// Clocks: they run only while the form is right.
const low = { kind: 'hold', legs: true, step: m => { const cue = m.both > 155 ? 'Get lower' : m.lean > 50 ? 'Keep your chest up' : null; return { good: !cue, cue }; } };
const feet = { kind: 'hold', legs: true, step(m, s, t) {
  if (m.legs.length > 1) { const d = m.legs[0].foot - m.legs[1].foot, side = d > 0.1 ? 1 : d < -0.1 ? -1 : 0; if (side && side !== s.side) { s.side = side; s.at = t; } }
  const good = s.at !== undefined && t - s.at < 800;
  return { good, cue: good ? null : 'Keep your feet moving' };
} };
const tuck = { kind: 'hold', step(m) { const good = some(m).some(a => a.elbow < 92 && a.reach < 0.72 && a.belowHip < -0.2); return { good, cue: good ? null : 'Tuck the ball high and tight' }; } };

// Tips only.
const stay = { kind: 'tips', legs: true, step(m, s, t) {
  const cue = m.both > 158 ? 'Stay low' : m.lean > 50 ? 'Keep your chest up' : null;
  if (!cue) { s.off = undefined; return { good: true }; }
  s.off ??= t;
  return t - s.off > 700 ? { good: false, cue } : { good: true }; // standing up for a moment between reps is fine
} };
/** Moving drills: at some point both knees should bend, which is you sinking to stop or cut. */
const sink = tip => ({ kind: 'tips', legs: true, step(m, s, t) {
  s.since ??= t;
  if (m.both < 128) { s.since = t; s.sunk = t; }
  if (t - s.since > 6000) { s.since = t; return { good: false, cue: tip }; }
  return { good: t - (s.sunk ?? -9e9) < 2500 };
} });

const cut = sink('Sink your hips when you plant');
export const DRILL_RULES = {
  spider: low, twoball: low, behind: stay, inout: stay, pivot: stay, kickslide: stay,
  reverse: finish, floater: finish, eurostep: finish, dropstep: finish,
  bouncepass: pass(false), overhead: pass(true), closeout: contest, rebound: board,
  throw: toss, kneelthrow: toss, dropback: toss, runthrow: toss, hands: grab, wallball: grab, overshoulder: grab,
  slant: cut, curl: sink('Drop your hips to stop'), proagility: sink('Get lower on your turns'), threecone: sink('Get lower on your turns'), jumpcut: cut, backpedal: cut, wdrill: cut,
  ladder: feet, carry: tuck, stance: fireOut, fieldgoal: boot, punt: boot,
};
