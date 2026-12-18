// Reads jersey numbers from a video frame with Claude (vision). Uses your own Anthropic API key,
// which stays on this device and is sent only to api.anthropic.com.

import Anthropic from './vendor/anthropic-sdk.js';

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (most accurate)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (faster)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest)' },
];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['players'],
  properties: {
    players: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['number', 'team', 'x', 'y', 'confidence'],
        properties: {
          number: { type: 'string', description: 'Jersey number exactly as printed, e.g. "3", "00", "24".' },
          team: { type: 'string', enum: ['ours', 'opponent', 'unknown'] },
          x: { type: 'integer', description: 'Pixel x of the center of the jersey number in this image.' },
          y: { type: 'integer', description: 'Pixel y of the center of the jersey number in this image.' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
  },
};

/**
 * Grab a frame from a <video> as a JPEG. Optionally crop a region (in video pixels).
 * Output is kept at or under 1280 px on the long edge, which Claude reads without resizing,
 * so the pixel coordinates it returns line up with the image we sent.
 */
export function grabFrame(video, crop) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) throw new Error('The video has no picture yet. Play it for a moment first.');
  const src = crop || { x: 0, y: 0, w: vw, h: vh };
  const scale = Math.min(1, 1280 / Math.max(src.w, src.h));
  const w = Math.round(src.w * scale), h = Math.round(src.h * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(video, src.x, src.y, src.w, src.h, 0, 0, w, h);
  const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  return { data, w, h, src, scale };
}

/**
 * Ask Claude which jersey numbers it can read in the frame.
 * Returns [{ number, team, confidence, px, py }] where px/py are pixels in the full video frame.
 */
export async function readNumbers({ apiKey, model, frame, sport, teamName, jerseyColor, rosterNumbers, focus }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const instructions = [
    `This is a ${frame.w}x${frame.h} pixel frame from a ${sport} game video.`,
    `My team is "${teamName}"${jerseyColor ? `, wearing ${jerseyColor} jerseys` : ''}.`,
    rosterNumbers.length ? `My team's jersey numbers are: ${rosterNumbers.join(', ')}.` : '',
    focus
      ? 'Find the one player closest to the center of this image and read their jersey number. Return only that player, or an empty list if the number cannot be read.'
      : 'List every player whose jersey number you can actually read.',
    `For each player give the number as printed, which team they are on judged by jersey color ("ours" when it matches my team's color${jerseyColor ? '' : ' (if you cannot tell which team is mine, use "unknown")'}), the pixel coordinates of the center of the number in this image, and your confidence.`,
    'Do not guess numbers that are blurry, cut off or hidden: leave those players out.',
  ].filter(Boolean).join('\n');

  const response = await client.beta.messages.create({
    model,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: frame.data } },
        { type: 'text', text: instructions },
      ],
    }],
  });

  if (response.stop_reason === 'refusal') throw new Error('Claude declined to read this frame.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('Could not understand the reply. Try again.'); }

  return (parsed.players || []).map(p => {
    const x = Math.min(Math.max(p.x, 0), frame.w), y = Math.min(Math.max(p.y, 0), frame.h);
    return {
      number: String(p.number).trim(),
      team: p.team,
      confidence: p.confidence,
      // Back to pixels in the full video frame.
      px: frame.src.x + x / frame.scale,
      py: frame.src.y + y / frame.scale,
    };
  });
}

export function describeError(err) {
  if (err instanceof Anthropic.AuthenticationError) return 'Your API key was rejected. Check it in Settings.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'This API key is not allowed to use that model.';
  if (err instanceof Anthropic.RateLimitError) return 'Too many requests right now. Wait a few seconds and try again.';
  if (err instanceof Anthropic.APIConnectionError) return 'No connection to Claude. Check your internet.';
  if (err instanceof Anthropic.APIError) return `Claude error: ${err.message}`;
  return err.message || String(err);
}

// ---------- whole-video analysis ----------

/** Rough input tokens for one analysis frame of w x h pixels (images cost ceil(w/28) * ceil(h/28)). */
export const frameTokens = (w, h) => Math.ceil(w / 28) * Math.ceil(h / 28);
/** Input price per million tokens, for the cost estimate shown before a run. */
export const PRICE_IN = { 'claude-opus-5-5': 4, 'claude-sonnet-5-5': 2, 'claude-haiku-5-5': 0.1 };

/**
 * Look at a window of frames and report the stat events in it.
 * frames: [{ t, data }] (t = video seconds, data = base64 JPEG). context: earlier frames shown only for continuity.
 * types: [{ k, desc }] event types the model may use.
 * Returns [{ t, type, team, number, confidence, note }].
 */
export async function analyzeWindow({ apiKey, model, frames, context, types, sport, teamName, jerseyColor, oppName, rosterNumbers, recent }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const start = frames[0].t, end = frames[frames.length - 1].t;
  const schema = {
    type: 'object', additionalProperties: false, required: ['events'],
    properties: {
      events: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          required: ['t', 'type', 'team', 'number', 'confidence', 'note'],
          properties: {
            t: { type: 'number', description: 'Video time in seconds of the frame where the event happens.' },
            type: { type: 'string', enum: types.map(x => x.k) },
            team: { type: 'string', enum: ['ours', 'opponent', 'unknown'] },
            number: { type: 'string', description: 'Jersey number of the player who did it, or "" if you cannot read it.' },
            confidence: { type: 'integer', description: '0-100: how sure you are that the event type AND the jersey number are both right.' },
            note: { type: 'string', description: 'Short description of what you saw, especially when unsure.' },
          },
        },
      },
    },
  };

  const content = [];
  if (context?.length) {
    content.push({ type: 'text', text: 'Context frames from just before this window (already analyzed, do not report events from these):' });
    for (const f of context) {
      content.push({ type: 'text', text: `t=${f.t.toFixed(1)}s (context)` });
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.data } });
    }
  }
  content.push({ type: 'text', text: `Frames to analyze, from t=${start.toFixed(1)}s to t=${end.toFixed(1)}s:` });
  for (const f of frames) {
    content.push({ type: 'text', text: `t=${f.t.toFixed(1)}s` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: f.data } });
  }
  content.push({ type: 'text', text: [
    `These are frames sampled from a ${sport} game video. My team is "${teamName}"${jerseyColor ? ` wearing ${jerseyColor}` : ''}; the opponent is "${oppName}".`,
    rosterNumbers.length ? `My team's jersey numbers: ${rosterNumbers.join(', ')}.` : '',
    'Report the stat events that happen in the frames to analyze. Event types:',
    ...types.map(x => `- ${x.k}: ${x.desc}`),
    'Rules:',
    '- Stats by my team: give the jersey number of the player who did it. If you can see the play but cannot read the number, use number "" and still report it.',
    '- For the opponent, only report scoring.',
    '- A shot counts as made only if you see the ball go through or the score change. If you see a shot but cannot tell the result, use UNCLEAR and describe it in the note.',
    '- Use UNCLEAR for anything that looks like a stat but you cannot classify.',
    '- Report each event once, at the frame where it happens. Ignore events that only appear in context frames.',
    recent?.length ? `Already recorded just before this window (do not repeat): ${recent.join('; ')}.` : '',
    '- Confidence: be honest. Use 90+ only when both the play and the number are clearly visible.',
    '- If nothing happens, return an empty list.',
  ].filter(Boolean).join('\n') });

  const response = await client.beta.messages.create({
    model,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to analyze this part of the video.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  const parsed = JSON.parse(text);
  return (parsed.events || [])
    .filter(e => types.some(x => x.k === e.type))
    .map(e => ({ ...e, t: Math.min(Math.max(+e.t || start, start), end), number: String(e.number || '').trim(),
      confidence: Math.min(Math.max(Math.round(+e.confidence || 0), 0), 100) }));
}
