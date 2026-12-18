// Film panel: record in the app or open a video, tag stats against video time,
// let the game clock follow the video, and read jersey numbers with Claude.

import { saveVideo, loadVideo } from './videodb.js';
import { fmtVideo } from './stats.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Film {
  constructor(o) {
    Object.assign(this, o);
    this.gameId = o.game.id;
    this.url = null; this.stream = null; this.recorder = null; this.recStart = 0;
    this.tapMode = false; this.busy = false; this.lastSeen = [];
    this.root = document.createElement('div');
    this.root.className = 'film-root';
    this.root.innerHTML = `
      <div class="video-wrap">
        <video playsinline preload="metadata"></video>
        <div class="overlay"></div>
        <div class="rec-badge" hidden>● REC <span>0:00</span></div>
        <div class="empty">
          <p><b>Film the game here</b>, or open a video afterwards to tag stats while you watch.</p>
        </div>
        <div class="busy" hidden><span class="spinner"></span> Reading numbers…</div>
      </div>
      <div class="film-bar">
        <button class="btn small" data-f="record">● Record</button>
        <label class="btn small file-btn">📂 Open video<input type="file" accept="video/*" hidden></label>
        <span class="vid-ctrls">
          <button class="btn small ghost" data-f="back">⏪ 5s</button>
          <button class="btn small ghost" data-f="play">⏯</button>
          <button class="btn small ghost" data-f="fwd">5s ⏩</button>
          <select data-f="speed" aria-label="Playback speed"><option value="0.5">½×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option><option value="2">2×</option></select>
        </span>
      </div>
      <div class="film-bar ai-bar">
        <button class="btn small ai" data-f="read">🔢 Read numbers</button>
        <button class="btn small ai" data-f="tap">👆 Tap a player</button>
        <button class="btn small ai auto" data-f="auto">🤖 Auto-tag video</button>
        <label class="check"><input type="checkbox" data-f="sync"> Clock follows video</label>
        <button class="btn small ghost" data-f="savefile" hidden>⬇ Save video</button>
      </div>
      <div class="ai-result"></div>`;
    this.video = this.root.querySelector('video');
    this.overlay = this.root.querySelector('.overlay');
    this.q = s => this.root.querySelector(s);
    this.q('[data-f=sync]').checked = !!this.game.syncClock;
    this.bind();
    this.mount(o.el);
    this.restore();
  }

  mount(el) { el.innerHTML = ''; el.appendChild(this.root); this.refresh(); }

  destroy() {
    this.stopStream();
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    clearInterval(this.recTimer);
    this.video.pause();
    if (this.url) URL.revokeObjectURL(this.url);
  }

  // ----- state helpers -----
  get recording() { return !!(this.recorder && this.recorder.state === 'recording'); }
  get hasVideo() { return !!(this.video.currentSrc || this.video.srcObject); }

  videoTime() {
    if (this.recording) return Math.round((performance.now() - this.recStart) / 100) / 10;
    if (this.video.src && this.video.readyState > 0) return Math.round(this.video.currentTime * 10) / 10;
    return null;
  }

  refresh() {
    const live = !!this.video.srcObject;
    this.q('.empty').hidden = this.hasVideo;
    if (!this.hasVideo && this.game.video && !this.game.video.stored) {
      this.q('.empty').innerHTML = `<p>This game's video (<b>${esc(this.game.video.name)}</b>) isn't saved in the app. Tap 📂 Open video to load it again. Stats already tagged will line up with it.</p>`;
    }
    this.q('[data-f=record]').textContent = this.recording ? '■ Stop recording' : '● Record';
    this.q('[data-f=record]').classList.toggle('rec', this.recording);
    this.q('.vid-ctrls').hidden = live || !this.hasVideo;
    this.q('[data-f=savefile]').hidden = !this.blob;
    this.q('[data-f=auto]').hidden = live || !this.video.src;
    this.q('[data-f=tap]').classList.toggle('gold', this.tapMode);
    this.q('[data-f=tap]').textContent = this.tapMode ? '✓ Done tapping' : '👆 Tap a player';
    this.overlay.classList.toggle('capture', this.tapMode);
    this.video.controls = !live && this.hasVideo && !this.tapMode;
    this.onChange?.();
  }

  async restore() {
    try {
      const v = await loadVideo(this.gameId);
      if (v && v.blob && !this.hasVideo) this.setBlob(v.blob, false);
    } catch { /* no saved video */ }
    this.refresh();
  }

  setBlob(blob, keepForSave) {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(blob);
    this.video.srcObject = null;
    this.video.muted = false;
    this.video.src = this.url;
    this.blob = keepForSave ? blob : null;
    this.refresh();
  }

  // ----- events -----
  bind() {
    this.root.addEventListener('click', e => {
      const b = e.target.closest('[data-f]');
      if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
      const f = b.dataset.f;
      if (f === 'record') this.recording ? this.stopRecording() : this.startRecording();
      if (f === 'back') this.video.currentTime = Math.max(0, this.video.currentTime - 5);
      if (f === 'fwd') this.video.currentTime += 5;
      if (f === 'play') this.video.paused ? this.video.play() : this.video.pause();
      if (f === 'read') this.readFrame();
      if (f === 'tap') { this.tapMode = !this.tapMode; if (this.tapMode) { this.video.pause(); this.toast('Tap a player in the video to read their number.'); } this.refresh(); }
      if (f === 'savefile') this.downloadBlob();
      if (f === 'auto') this.onAutoTag?.();
    });
    this.q('[data-f=speed]').onchange = e => { this.video.playbackRate = +e.target.value; };
    this.q('[data-f=sync]').onchange = e => {
      this.game.syncClock = e.target.checked; this.save();
      if (e.target.checked) this.toast('The game clock now runs while the video plays and stops when it pauses, so minutes come from the film.');
    };
    this.q('input[type=file]').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.openFile(f); };

    this.video.addEventListener('play', () => { this.clearChips(); if (this.game.syncClock && !this.video.srcObject) this.onClock(true); });
    this.video.addEventListener('pause', () => { if (this.game.syncClock && !this.video.srcObject) this.onClock(false); });
    this.video.addEventListener('ended', () => { if (this.game.syncClock) this.onClock(false); });
    this.video.addEventListener('seeking', () => this.clearChips());
    this.video.addEventListener('loadeddata', () => this.refresh());

    this.overlay.addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip) { e.stopPropagation(); return this.chipTap(chip); }
      if (this.tapMode) this.tapIdentify(e);
    });
    this.root.querySelector('.ai-result').addEventListener('click', e => {
      if (e.target.closest('[data-f=lineup]')) { this.onLineup(this.lineupPids); this.root.querySelector('.ai-result').innerHTML = ''; }
    });
    window.addEventListener('resize', () => this.drawChips(this.lastSeen));
  }

  pauseIfSynced() { if (this.game.syncClock && !this.video.paused) this.video.pause(); }

  seek(t) {
    if (!this.video.src) return this.toast('Open the game video first (📂 Open video).');
    this.video.currentTime = Math.max(0, t - 3);
    this.video.scrollIntoView({ behavior: 'smooth', block: 'center' });
    this.video.play().catch(() => {});
  }

  // ----- recording -----
  async startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return this.toast('This browser cannot record video. Record with your camera app and open the file here afterwards.');
    }
    if (this.video.src && !confirm('Recording replaces the video shown for this game. Continue?')) return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
    } catch (err) {
      return this.toast(err.name === 'NotAllowedError' ? 'Camera permission was denied.' : 'Could not open the camera.');
    }
    this.video.removeAttribute('src'); this.video.load();
    this.video.srcObject = this.stream; this.video.muted = true; this.video.play().catch(() => {});
    const type = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const chunks = [];
    this.recorder = new MediaRecorder(this.stream, { mimeType: type || undefined, videoBitsPerSecond: 1_500_000 });
    this.recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    this.recorder.onstop = () => this.finishRecording(new Blob(chunks, { type: this.recorder.mimeType || type || 'video/webm' }));
    this.recorder.start(1000);
    this.recStart = performance.now();
    const badge = this.q('.rec-badge'); badge.hidden = false;
    this.recTimer = setInterval(() => { badge.querySelector('span').textContent = fmtVideo((performance.now() - this.recStart) / 1000); }, 500);
    navigator.wakeLock?.request('screen').then(l => { this.wake = l; }).catch(() => {});
    this.refresh();
    this.toast('Recording. Tag stats as they happen: each one is linked to this moment in the video.');
  }

  stopRecording() { if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop(); }

  stopStream() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.wake?.release?.(); this.wake = null;
  }

  async finishRecording(blob) {
    clearInterval(this.recTimer);
    this.q('.rec-badge').hidden = true;
    this.stopStream();
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const name = `${this.game.opponent} ${this.game.date}.${ext}`.replace(/[\\/:*?"<>|]/g, '-');
    this.blobName = name;
    this.setBlob(blob, true);
    try {
      await saveVideo(this.gameId, blob, name);
      this.game.video = { name, stored: true };
      this.toast('Recording saved in the app. Tap ⬇ Save video to also keep a copy in your files.');
    } catch {
      this.game.video = { name, stored: false };
      this.toast('Not enough room to keep the video in the app. Tap ⬇ Save video now so you don\'t lose it.');
    }
    this.save(); this.refresh();
  }

  downloadBlob() {
    if (!this.blob) return;
    const a = document.createElement('a');
    a.href = this.url; a.download = this.blobName || 'game.mp4'; a.click();
  }

  async openFile(file) {
    this.stopStream();
    this.setBlob(file, false);
    this.game.video = { name: file.name, stored: false };
    try {
      if (file.size < 1.5e9) { await saveVideo(this.gameId, file, file.name); this.game.video.stored = true; }
    } catch { /* too big to keep: the user re-opens it next time */ }
    this.save(); this.refresh();
    this.toast(this.game.video.stored ? 'Video loaded and kept with this game.' : 'Video loaded. It is too big to keep in the app, so open it again next time.');
  }

  // ----- jersey numbers -----
  rosterByNum() {
    const m = new Map();
    for (const p of this.players()) if (!p.archived) m.set(String(p.num).replace(/^0+(?=\d)/, ''), p);
    return m;
  }
  findPlayer(num) { return this.rosterByNum().get(String(num).replace(/^0+(?=\d)/, '')) || null; }

  ready() {
    if (!this.hasVideo) { this.toast('Record or open a video first.'); return false; }
    if (!this.settings().apiKey) { this.toast('Add your Anthropic API key in ⚙️ Settings to read jersey numbers.'); return false; }
    if (this.busy) return false;
    return true;
  }

  async ask(frame, focus) {
    const { readNumbers, describeError } = await import('./vision.js');
    const s = this.settings(), t = this.teamInfo();
    this.busy = true; this.q('.busy').hidden = false;
    try {
      return await readNumbers({
        apiKey: s.apiKey, model: s.model, frame, focus,
        sport: t.sport, teamName: t.name, jerseyColor: t.jerseyColor,
        rosterNumbers: [...this.rosterByNum().keys()],
      });
    } catch (err) {
      this.toast(describeError(err));
      return null;
    } finally {
      this.busy = false; this.q('.busy').hidden = true;
    }
  }

  async readFrame() {
    if (!this.ready()) return;
    if (!this.video.srcObject) this.video.pause();
    const { grabFrame } = await import('./vision.js');
    let frame;
    try { frame = grabFrame(this.video); } catch (err) { return this.toast(err.message); }
    const seen = await this.ask(frame, false);
    if (!seen) return;
    this.lastSeen = seen;
    this.drawChips(seen);
    const ours = seen.filter(s => s.team !== 'opponent').map(s => this.findPlayer(s.number)).filter(Boolean);
    const uniq = [...new Map(ours.map(p => [p.id, p])).values()];
    const box = this.root.querySelector('.ai-result');
    if (!seen.length) { box.innerHTML = ''; return this.toast('No readable numbers in this frame. Try a clearer moment.'); }
    this.lineupPids = uniq.map(p => p.id);
    box.innerHTML = `<div class="seen">
      <span>Seen: ${seen.map(s => `<b class="${s.team}">#${esc(s.number)}</b>`).join(' ')}</span>
      ${uniq.length >= 2 ? `<button class="btn tiny gold" data-f="lineup">Set these ${uniq.length} as on ${this.teamInfo().sport === 'Basketball' ? 'court' : 'field'}</button>` : ''}
    </div><small class="muted">Tap a number on the video to pick that player for the next stat.</small>`;
  }

  async tapIdentify(e) {
    if (!this.ready()) return;
    const pt = this.toVideoPx(e.clientX, e.clientY);
    if (!pt) return;
    if (!this.video.srcObject) this.video.pause();
    const vw = this.video.videoWidth, vh = this.video.videoHeight;
    const w = Math.round(vh * 0.4), h = Math.round(vh * 0.55);
    const crop = {
      x: Math.round(Math.min(Math.max(pt.x - w / 2, 0), vw - w)),
      y: Math.round(Math.min(Math.max(pt.y - h / 2, 0), vh - h)),
      w: Math.min(w, vw), h: Math.min(h, vh),
    };
    const { grabFrame } = await import('./vision.js');
    const frame = grabFrame(this.video, crop);
    this.drawPing(pt);
    const seen = await this.ask(frame, true);
    if (!seen) return;
    if (!seen.length) return this.toast('Couldn\'t read a number there. Tap closer to the player\'s jersey, or try another frame.');
    const best = seen[0];
    this.lastSeen = [...this.lastSeen.filter(s => s.number !== best.number && Math.hypot(s.px - best.px, s.py - best.py) > 30), best];
    this.drawChips(this.lastSeen);
    const p = best.team !== 'opponent' && this.findPlayer(best.number);
    if (p) this.onPick(p.id);
    else this.toast(best.team === 'opponent' ? `That's #${best.number} on the other team.` : `#${best.number} isn't on your roster.`);
  }

  // ----- overlay drawing -----
  /** Where the video picture sits inside the <video> box (object-fit: contain). */
  picRect() {
    const el = this.video, vw = el.videoWidth, vh = el.videoHeight;
    if (!vw) return null;
    const bw = el.clientWidth, bh = el.clientHeight;
    const s = Math.min(bw / vw, bh / vh);
    return { s, ox: (bw - vw * s) / 2, oy: (bh - vh * s) / 2 };
  }
  toVideoPx(cx, cy) {
    const r = this.picRect(); if (!r) return null;
    const box = this.video.getBoundingClientRect();
    const x = (cx - box.left - r.ox) / r.s, y = (cy - box.top - r.oy) / r.s;
    if (x < 0 || y < 0 || x > this.video.videoWidth || y > this.video.videoHeight) return null;
    return { x, y };
  }
  drawChips(seen) {
    const r = this.picRect();
    if (!r || !seen.length) { this.overlay.innerHTML = ''; return; }
    this.overlay.innerHTML = seen.map((s, i) => {
      const p = s.team !== 'opponent' ? this.findPlayer(s.number) : null;
      const cls = p ? 'ours' : s.team === 'opponent' ? 'opp' : 'unk';
      return `<button class="chip ${cls} ${s.confidence === 'low' ? 'low' : ''}" data-i="${i}" style="left:${r.ox + s.px * r.s}px;top:${r.oy + s.py * r.s}px">
        #${esc(s.number)}${p ? ' ' + esc(p.name.split(' ')[0]) : ''}</button>`;
    }).join('');
  }
  drawPing(pt) {
    const r = this.picRect(); if (!r) return;
    const d = document.createElement('div');
    d.className = 'ping';
    d.style.left = `${r.ox + pt.x * r.s}px`; d.style.top = `${r.oy + pt.y * r.s}px`;
    this.overlay.appendChild(d);
    setTimeout(() => d.remove(), 1500);
  }
  clearChips() { this.lastSeen = []; this.overlay.querySelectorAll('.chip').forEach(c => c.remove()); }
  chipTap(chip) {
    const s = this.lastSeen[+chip.dataset.i];
    const p = s && s.team !== 'opponent' && this.findPlayer(s.number);
    if (p) this.onPick(p.id);
    else this.toast(s?.team === 'opponent' ? `#${s.number} is on the other team.` : `#${s?.number} isn't on your roster.`);
  }
}
