// Runs the camera, finds the body in each frame and hands the points to the coach. Everything stays on this device.
import { createCoach } from './coach.js';

const VENDOR = new URL('./vendor/', import.meta.url).href;
let finder;
async function download(url, progress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('download');
  const total = 5777746, parts = []; let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; progress(Math.min(99, Math.round(got / total * 100)));
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
export function loadFinder(progress = () => {}) {
  return finder ||= (async () => {
    const [{ PoseLandmarker }, model] = await Promise.all([import(VENDOR + 'vision_bundle.js'), download(VENDOR + 'pose_landmarker_lite.task', progress)]);
    const files = { wasmLoaderPath: VENDOR + 'vision_wasm_internal.js', wasmBinaryPath: VENDOR + 'vision_wasm_internal.wasm' };
    const make = delegate => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 });
    try { return await make('GPU'); } catch { return make('CPU'); }
  })().catch(e => { finder = null; throw e; });
}

const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
function draw(canvas, video, lm, good) {
  const w = canvas.width = video.videoWidth, h = canvas.height = video.videoHeight, c = canvas.getContext('2d');
  if (!lm) return;
  c.lineWidth = Math.max(4, w / 90); c.lineCap = 'round'; c.strokeStyle = good === false ? '#ffb02e' : '#ffffff';
  for (const [a, b] of BONES) {
    if (Math.min(lm[a].visibility ?? 1, lm[b].visibility ?? 1) < 0.5) continue;
    c.beginPath(); c.moveTo(lm[a].x * w, lm[a].y * h); c.lineTo(lm[b].x * w, lm[b].y * h); c.stroke();
  }
}

/** Opens the camera. onFrame gets the coach's report. Returns { stop, startClip, stopClip }. */
export async function openCamera({ move, video, canvas, facing = 'user', progress, onFrame }) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('none'), { name: 'NotFoundError' });
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  let on = true, recorder = null;
  const stop = () => { on = false; if (recorder?.state === 'recording') recorder.stop(); stream.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  try {
    video.srcObject = stream; video.muted = true; video.playsInline = true;
    await video.play();
    const pose = await loadFinder(progress);
    const coach = createCoach(move);
    let seen = -1, stamp = 0;
    const loop = () => {
      if (!on) return;
      if (video.currentTime !== seen && video.videoWidth) {
        seen = video.currentTime;
        stamp = Math.max(stamp + 1, Math.round(performance.now()));
        const lm = pose.detectForVideo(video, stamp).landmarks[0];
        const report = coach.push(lm, stamp, video.videoWidth / video.videoHeight);
        draw(canvas, video, lm, report.good ?? (report.cue ? false : undefined));
        onFrame(report, coach.kind);
      }
      requestAnimationFrame(loop);
    };
    loop();
  } catch (e) { stop(); throw e; }
  return {
    stop,
    canRecord: typeof MediaRecorder !== 'undefined',
    startClip() {
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
      recorder.done = new Promise(ok => { recorder.onstop = () => ok(new Blob(chunks, { type: recorder.mimeType })); });
      recorder.start(500);
    },
    stopClip() { const r = recorder; if (!r) return null; if (r.state === 'recording') r.stop(); return r.done; },
  };
}
