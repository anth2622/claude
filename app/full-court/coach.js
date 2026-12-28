// Counts reps and picks one form tip from body landmarks (MediaPipe pose: 33 points, x and y from 0 to 1).
// No camera code here, so the tests can feed it made-up bodies.
import { DRILL_RULES, readBody } from './coach-drills.js';
const P = { nose: 0, sh: [11, 12], el: [13, 14], wr: [15, 16], hip: [23, 24], kn: [25, 26], an: [27, 28] };
export function angle(a, b, c) {
  const t = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x)) * 180 / Math.PI;
  return t > 180 ? 360 - t : t;
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const NEED = { arms: ['sh', 'el', 'wr'], legs: ['hip', 'kn', 'an'], line: ['sh', 'hip', 'an'], bridge: ['sh', 'hip', 'kn'], all: ['sh', 'wr', 'hip', 'an'], shot: ['sh', 'el', 'wr', 'hip'] };

/** Body measurements for one frame, or null when the parts that matter can't be seen. */
export function measure(lm, aspect, need) {
  const p = i => ({ x: lm[i].x * aspect, y: lm[i].y, v: lm[i].visibility ?? 1 });
  const seen = s => Math.min(...NEED[need].map(k => p(P[k][s]).v));
  const both = need === 'all';
  if (both ? Math.min(seen(0), seen(1)) < 0.5 : Math.max(seen(0), seen(1)) < 0.5) return null;
  const s = seen(0) >= seen(1) ? 0 : 1, g = (k, side = s) => p(P[k][side]);
  const sh = g('sh'), hip = g('hip'), kn = g('kn'), an = g('an');
  const knees = [0, 1].map(i => angle(g('hip', i), g('kn', i), g('an', i)));
  const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y) || 0.01;
  // How far the hip sits below (+) or above (-) the shoulder-ankle line, in torsos.
  const t = (hip.x - sh.x) / ((an.x - sh.x) || 1e-6);
  return {
    knee: knees[s], minKnee: Math.min(...[0, 1].filter(i => p(P.kn[i]).v >= 0.5).map(i => knees[i]), knees[s]),
    elbow: angle(sh, g('el'), g('wr')), line: angle(sh, hip, an), bridge: angle(sh, hip, kn),
    sag: (hip.y - (sh.y + t * (an.y - sh.y))) / torso,
    lean: Math.atan2(Math.abs(sh.x - hip.x), hip.y - sh.y) * 180 / Math.PI,
    lying: Math.abs(sh.y - hip.y) < Math.abs(sh.x - hip.x),
    handsUp: g('wr', 0).y < p(P.nose).y && g('wr', 1).y < p(P.nose).y,
    handsDown: g('wr', 0).y > mid(g('sh', 0), g('sh', 1)).y && g('wr', 1).y > mid(g('sh', 0), g('sh', 1)).y,
    spread: Math.abs(g('an', 0).x - g('an', 1).x) / torso,
    lift: [0, 1].map(i => p(P.kn[i]).v < 0.5 ? -9 : (g('hip', i).y - g('kn', i).y) / torso), // 0 means knee at hip height
    wristUp: g('wr').y < p(P.nose).y, wristLow: g('wr').y > p(P.nose).y,
  };
}

// down/up reps: goes under `low`, comes back over `high`. `almost` is a try that didn't go far enough.
const bend = (need, of, low, high, almost, short, check) => ({ need, kind: 'reps', step(m, s) {
  const a = of(m);
  s.least = Math.min(s.least ?? 180, a);
  const tip = check?.(m, s); if (tip) s.bad = tip;
  if (a > high) {
    const deep = s.least < low, half = s.least < almost;
    const out = deep ? { rep: true, cue: s.bad || null } : half ? { cue: short } : {};
    s.least = 180; s.bad = null;
    return out;
  }
  return {};
} });
const hold = (need, check) => ({ need, kind: 'hold', step: m => { const cue = check(m); return { good: !cue, cue }; } });
const legs = tip => bend('legs', m => m.minKnee, 112, 150, 138, tip, m => m.lean > 55 ? 'Keep your chest up' : null);
const shot = { need: 'shot', kind: 'reps', step(m, s, t) {
  if (!s.up) {
    if (m.elbow < 115) { s.loaded = true; }
    if (s.loaded) s.knee = Math.min(s.knee ?? 180, m.minKnee);
    if (s.loaded && m.wristUp && m.elbow > 138) { s.up = t; return { rep: true, cue: s.knee > 165 ? 'Bend your knees more' : null }; }
    return {};
  }
  if (m.wristUp && m.elbow > 125) return {};
  const held = t - s.up; Object.assign(s, { up: 0, loaded: false, knee: 180 });
  return { cue: held < 500 ? 'Hold your follow-through' : 'Good follow-through' };
} };

export const RULES = {
  squat: legs('Go a little lower'), lunge: legs('Drop your back knee lower'), squatjump: legs('Sit lower before you jump'),
  pushup: bend('arms', m => m.elbow, 105, 150, 130, 'Get your chest closer to the floor', m => !m.lying ? null : m.line < 150 ? (m.sag > 0 ? 'Lift your hips into line' : 'Lower your hips into line') : null),
  bridge: { need: 'bridge', kind: 'reps', step(m, s) {
    s.top = Math.max(s.top ?? 0, m.bridge);
    if (m.bridge < 138) { const t = s.top; s.top = 0; return t > 156 ? { rep: true } : t > 144 ? { cue: 'Lift your hips higher' } : {}; }
    return {};
  } },
  jacks: { need: 'all', kind: 'reps', step(m, s) {
    if (m.handsUp && m.spread > 0.7) s.open = true;
    else if (m.handsUp && !s.open) s.narrow = true;
    if (m.handsDown && m.spread < 0.6) { const o = s.open, n = s.narrow; s.open = s.narrow = false; return o ? { rep: true } : n ? { cue: 'Jump your feet wider' } : {}; }
    return {};
  } },
  highknees: { need: 'legs', kind: 'reps', step(m, s) {
    const i = m.lift[0] > m.lift[1] ? 0 : 1, v = m.lift[i];
    if (v > -0.25 && s.side !== i) { s.side = i; return { rep: true }; }
    if (v < -0.6) { const cue = s.top > -0.5 && s.top <= -0.25 ? 'Knees up to your hips' : null; if (s.top <= -0.25 || s.top === undefined) { s.top = -9; return { cue }; } s.top = -9; }
    s.top = Math.max(s.top ?? -9, v);
    return {};
  } },
  plank: hold('line', m => !m.lying ? 'Get into your plank' : m.sag > 0.22 ? 'Lift your hips into line' : m.sag < -0.3 ? 'Lower your hips' : null),
  wallsit: hold('legs', m => m.knee > 118 ? 'Slide lower' : m.knee < 65 ? 'Come up a little' : null),
  form: shot, freethrow: shot, pullup: shot, catchshoot: shot, threes: shot,
  ...DRILL_RULES,
};

export function createCoach(id) {
  const rule = RULES[id], mem = {}, drill = id in DRILL_RULES;
  let points = null;
  let count = 0, ms = 0, last = null, smooth = null, lost = 0;
  return {
    kind: rule.kind,
    push(lm, t, aspect = 1) {
      // Library drills smooth the points themselves, since they use both arms and both legs.
      if (drill && lm) points = lm.map((q, i) => points ? { x: points[i].x * 0.35 + q.x * 0.65, y: points[i].y * 0.35 + q.y * 0.65, visibility: q.visibility } : q);
      const raw = lm && (drill ? readBody(points, aspect, rule.legs) : measure(lm, aspect, rule.need));
      const dt = last === null ? 0 : Math.min(t - last, 250); last = t;
      if (!raw) { points = null; lost += dt; return { count, seconds: Math.floor(ms / 1000), seen: lost < 700, cue: lost < 700 ? null : 'Step back so I can see all of you' }; }
      lost = 0;
      // A little smoothing, so one shaky frame can't count as a rep.
      smooth = { ...raw };
      if (!drill) for (const k of ['knee', 'minKnee', 'elbow', 'bridge', 'line', 'sag', 'lean']) smooth[k] = mem['_' + k] = mem['_' + k] === undefined ? raw[k] : mem['_' + k] * 0.4 + raw[k] * 0.6;
      const out = rule.step(smooth, mem, t);
      if (out.rep) count++;
      if (rule.kind === 'hold' && out.good) ms += dt;
      return { count, seconds: Math.floor(ms / 1000), seen: true, rep: !!out.rep, good: out.good, cue: out.cue || null };
    },
  };
}
