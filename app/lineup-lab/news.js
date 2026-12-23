// Reads ESPN's written injury notes, which are often ahead of the status tag beside them.

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const OUT = /ruled out|won't play|will not play|won't suit up|will miss|will sit out|is out for|has been scratched/i;
const DOUBT = /doubtful|unlikely to play|(isn't|is not|not) expected to play/i;
const GOOD = /\bprobable\b|(?<!not |n't )expected to (play|suit up|start)|will (play|suit up|be available|return to the lineup)|(has been|was|is) cleared to play|(off|removed from|not listed on|no longer on) the (team's )?(final )?injury report|is available (to play|for)/i;
const LIMIT = /minutes (restriction|limit)|limited minutes|snap (count|limit)|limited (snaps|role)/i;
const QB_START = /will start (at quarterback|under center)|will (get|make) the start (at quarterback|under center)|named the start(er|ing quarterback)/i;
const NO_LIMIT = /(no|without a|won't (have|be on) a|not (have|be on) a) (minutes|snap)/i;

/**
 * What a note says about the game at `start`: { status: '' | 'Q' | 'D' | 'OUT' | null, limited, startsQb }.
 * null status = nothing clear. Notes about a different day's game never rule someone out of this one.
 */
export function readNote(note, updated, start) {
  const none = { status: null, limited: false, startsQb: false };
  const age = Date.parse(start) - Date.parse(updated);
  if (!note || !(age < 6 * 864e5)) return none;
  const gameDay = new Date(start).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();
  const text = note.replace(/\u2019/g, "'");
  // A leading "Coach X said Tuesday that" is when it was said, not which game.
  const about = text.replace(/\b(said|told|announced|reported|confirmed|stated)( on)? (sun|mon|tues|wednes|thurs|fri|satur)day/gi, '');
  const named = DAYS.filter(d => new RegExp(`\\b${d}\\b`, 'i').test(about));
  const thisGame = named.length ? named.includes(gameDay) : age < 30 * 36e5;
  const otherGame = named.length > 0 && !thisGame;
  let status = null;
  if (thisGame) status = OUT.test(about) ? 'OUT' : DOUBT.test(about) ? 'D' : GOOD.test(about) ? '' : null;
  else if (otherGame && age < 3 * 864e5 && !OUT.test(about) && !DOUBT.test(about) && GOOD.test(about)) status = 'Q'; // fine for an earlier game: no longer "out"
  return { status, limited: !otherGame && LIMIT.test(about) && !NO_LIMIT.test(about), startsQb: thisGame && QB_START.test(about) };
}
