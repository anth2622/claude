// Auto-tagging: steps through a game video, sends short windows of frames to Claude, and collects
// draft plays (with a confidence score) for the coach to accept, fix or reject in the Review tab.
// Progress is saved after every window, so a run can be paused and picked up later.

import { analysisTypes } from './stats.js';

const WINDOW_SEC = 10;     // seconds of video per request
const FRAME_W = 768;       // frame width sent to Claude (keeps numbers legible, cost moderate)
const CONTEXT_FRAMES = 2;  // frames from the previous window, so plays across the boundary make sense

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Analyzer {
  constructor({ src, game, settings, teamInfo, rosterNumbers, onUpdate, toast }) {
    Object.assign(this, { src, game, settings, teamInfo, rosterNumbers, onUpdate, toast });
    this.running = false;
    this.context = [];
  }

  get a() { return this.game.analysis; }

  async open() {
    if (this.v) return;
    const v = this.v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    // Kept in the page but off-screen: some phones won't decode frames for a detached video.
    v.style.cssText = 'position:fixed;left:-10000px;top:0;width:4px;height:4px;opacity:0;pointer-events:none';
    document.body.appendChild(v);
    v.src = this.src;
    await new Promise((resolve, reject) => {
      v.onloadedmetadata = resolve;
      v.onerror = () => reject(new Error('Could not read this video for analysis.'));
    });
    this.canvas = document.createElement('canvas');
  }

  close() {
    this.running = false;
    if (this.v) { this.v.removeAttribute('src'); this.v.load(); this.v.remove(); this.v = null; }
    this.wake?.release?.(); this.wake = null;
  }

  async grab(t) {
    const v = this.v;
    await new Promise(resolve => {
      const done = () => { clearTimeout(timer); v.removeEventListener('seeked', done); resolve(); };
      const timer = setTimeout(done, 8000);
      v.addEventListener('seeked', done);
      v.currentTime = t;
    });
    const scale = Math.min(1, FRAME_W / v.videoWidth);
    const w = Math.round(v.videoWidth * scale), h = Math.round(v.videoHeight * scale);
    this.canvas.width = w; this.canvas.height = h;
    this.canvas.getContext('2d').drawImage(v, 0, 0, w, h);
    return { t, data: this.canvas.toDataURL('image/jpeg', 0.72).split(',')[1] };
  }

  pause() { this.running = false; }

  async run() {
    if (this.running) return;
    this.running = true;
    try { await this.open(); } catch (err) { this.running = false; this.toast(err.message); this.onUpdate(); return; }
    navigator.wakeLock?.request('screen').then(l => { this.wake = l; }).catch(() => {});
    const { analyzeWindow, describeError } = await import('./vision.js');
    const types = analysisTypes(this.game.sport);
    const a = this.a;
    a.to = Math.min(a.to ?? this.v.duration, this.v.duration);
    this.onUpdate();

    while (this.running && a.nextT < a.to - 0.25) {
      const start = a.nextT, end = Math.min(start + WINDOW_SEC, a.to);
      const step = 1 / a.fps;
      const frames = [];
      for (let t = start; t < end - 1e-6; t += step) frames.push(await this.grab(t));
      if (!this.running) break;

      const recent = this.game.drafts
        .filter(d => d.t >= start - 10 && d.t < start)
        .map(d => `t=${d.t.toFixed(1)}s ${d.type}${d.number ? ' #' + d.number : ''}`);
      const t = this.teamInfo();
      let events = null;
      for (let attempt = 0; attempt < 3 && this.running; attempt++) {
        try {
          events = await analyzeWindow({
            apiKey: this.settings().apiKey, model: a.model, frames, context: this.context, types,
            sport: t.sport, teamName: t.name, jerseyColor: t.jerseyColor, oppName: this.game.opponent,
            rosterNumbers: this.rosterNumbers(), recent,
          });
          break;
        } catch (err) {
          const msg = describeError(err);
          if (/API key|not allowed|declined/.test(msg) || attempt === 2) {
            this.toast(`Auto-tag paused at ${fmt(start)}: ${msg}`);
            this.running = false;
          } else {
            await sleep(4000 * (attempt + 1));
          }
        }
      }
      if (!events) break;

      this.addDrafts(events);
      this.context = frames.slice(-CONTEXT_FRAMES);
      a.nextT = end;
      a.frames = (a.frames || 0) + frames.length;
      this.onUpdate(true);
    }
    const finished = a.nextT >= a.to - 0.25;
    if (finished) { a.done = true; this.toast(`Auto-tag finished: ${this.game.drafts.filter(d => d.status === 'pending').length} plays to review.`); }
    this.running = false;
    this.wake?.release?.(); this.wake = null;
    this.onUpdate(true);
  }

  addDrafts(events) {
    for (const e of events) {
      // Skip repeats of the same play reported in two windows.
      const dup = this.game.drafts.some(d => d.type === e.type && d.number === e.number && d.team === e.team && Math.abs(d.t - e.t) < 3);
      if (dup) continue;
      this.game.drafts.push({
        id: Math.random().toString(36).slice(2, 10), t: e.t, type: e.type, team: e.team, number: e.number,
        confidence: e.confidence, note: e.note, status: 'pending',
      });
    }
    this.game.drafts.sort((x, y) => x.t - y.t);
  }
}

function fmt(sec) { const s = Math.floor(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
