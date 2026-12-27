// Writes the show. The lead host carries the facts; the pal carries the confusion. Both are dogs.
// Change the names here: the recordings, captions and buttons all follow.
export const HOSTS = { lead: 'Biscuit', pal: 'Pepper' };

// Every number spoken comes from facts(), so jokes can change freely without changing the news.
import { facts, periodName } from './feed.js';

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

const JOKES = {
  basketball: [
    "Everybody was chasing the ball and nobody brought it back. Bad fetch!", "They were dribbling! I dribble too, when there's bacon.",
    "Ten players and one ball? At the park, we call that a good day!", "The ball keeps falling out the bottom of the basket. Is it broken?",
    "He jumped so high! I can almost reach the couch.", "I'd be great at basketball. I never give the ball back.",
    "So much squeaking! Are their shoes chew toys?",
  ],
  football: [
    "They all fell on the ball at once! That's how we play at my house!", "He spiked the ball! Don't be mad at it! It's a good ball!",
    "They dug up all that grass and nobody got in trouble!", "They were in a huddle. I bet somebody had cheese.",
    "All that running, and not one squirrel!", "It's called a pigskin? Now I'm hungry.",
    "They threw a yellow hanky! I would have chewed it.",
  ],
  close: [
    "So close! I was chasing my tail the whole time!", "I hid under the couch at the end. Who won?", "I barked at the TV. I think it helped.",
  ],
  rout: [
    "That's a lot of points! I can only count to four. That's my paws.", "It's okay, other team. Everybody has a bath day.", "I'd still sniff hands and be friends after.",
  ],
  extra: [
    "Extra game? That's like finding a snack under the couch!", "They got to stay up late! I was asleep by six.", "More playtime! Best word ever! Two best words!",
  ],
  shutout: ["Zero! That's how many treats I've had today. Hint, hint.", "Nothing? Not even a crumb?"],
  comeback: [
    "Never give up! That's how I got the sandwich.", "I'm great at come back! Somebody yells it, and I come back.", "They were behind, and then in front! Like me on a walk!",
  ],
  star: [
    n => `Who's a good player? ${n} is! Yes, you are!`, n => `Somebody give ${n} a treat!`, n => `I'd let ${n} throw my ball.`,
    n => `${n} gets belly rubs!`, n => `I'm naming my squeaky toy ${n}.`, n => `Good job, ${n}! Now sit. Stay. Good!`,
  ],
  play: [
    "I was looking right at it! Then I saw my tail!", "Tell it again! Do the voices!", "Did they get to keep the ball? I'd keep the ball.",
    "My ears flew straight up!", "Wow! I barked at the mailman!", "I practice that in the yard. With a stick.",
  ],
  sign: ["And that one goes in the food bowl!", "Is it dinner yet? How about now?", "I give it four paws out of four!", "Bury that one in the yard! It's a keeper!"],
};
// Quick, true explanations for new fans.
const LEARN = {
  ot: "Overtime means it was tied, so they kept playing to find a winner.",
  shutout: "A shutout means the other team didn't score at all.",
};

const the = t => (t.plural ? `the ${t.short}` : t.short);
const cap = s => s[0].toUpperCase() + s.slice(1);
const verb = (t, many, one) => (t.plural ? many : one);
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** An id for one recorded line, so the app can find its audio file. */
export function clipId(who, text) {
  let a = 2166136261, b = 5381;
  for (const c of `${who}|${text}`) { a = Math.imul(a ^ c.charCodeAt(0), 16777619); b = Math.imul(b, 33) ^ c.charCodeAt(0); }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

const say = (who, text, extra = {}) => ({ who, text, ...extra });
const how = (g, f) => (f.shootout ? ' in a shootout' : f.ot ? (g.sport === 'baseball' ? ' in extra innings' : ' in overtime') : '');

/**
 * Writes every game both ways, as a full story and as a quick score. Lines depend only on the night,
 * never on a viewer's settings, so all of them can be recorded ahead of time.
 */
export function writeEdition(games, day) {
  const rand = rng(day), left = new Map();
  const pick = arr => { // no repeats until a list runs out
    if (!left.get(arr)?.length) left.set(arr, [...arr]);
    const pool = left.get(arr);
    return pool.splice(Math.floor(rand() * pool.length), 1)[0];
  };
  return {
    open: { id: 'open', title: 'Good morning', beats: [
      say('lead', `Goooood morning! This is Last Night's Leftovers! I'm ${HOSTS.lead}, and my tail is already wagging!`, { pop: true }),
      say('pal', `And I'm ${HOSTS.pal}. I was told there would be leftovers.`),
      say('lead', "We've got real basketball and football highlights! Let's go fetch 'em!", { pop: true }),
    ] },
    full: new Map(games.map(g => [g.id, writeGame(g, pick)])),
    rapidOpen: say('lead', "Zoomies time! All the other scores, super fast!", { pop: true }),
    rapid: new Map(games.map(g => {
      const f = facts(g);
      return [g.id, say('lead', f.tie ? `${cap(the(g.away))} and ${the(g.home)} tie at ${f.win.score}.`
        : `${cap(the(f.win))} ${f.win.score}, ${the(f.lose)} ${f.lose.score}${how(g, f)}.`, { game: g })];
    })),
    quips: ["Slow down, I'm still on the first one!", "Was that a squirrel?", "I'm dizzy! Again! Again!", "I ran out of paws to count on!"].map(t => say('pal', t)),
    close: { id: 'close', title: 'Sign-off', beats: [
      say('lead', `We licked the bowl clean! I'm ${HOSTS.lead}. Go play outside, and chase something fun!`, { pop: true }),
      say('pal', `I'm ${HOSTS.pal}. If anyone is missing a sandwich, it wasn't me.`),
    ] },
  };
}

/** Every line that needs a recording. */
export const allLines = e => [...e.open.beats, ...[...e.full.values()].flatMap(s => s.beats), e.rapidOpen, ...e.rapid.values(), ...e.quips, ...e.close.beats].filter(b => b.text);

/** Puts together one viewer's show from the edition, in the order given. */
export function arrange(edition, games, lead = 5) {
  if (!games.length) return [];
  const rest = games.slice(lead), show = [edition.open, ...games.slice(0, lead).map(g => edition.full.get(g.id))];
  if (rest.length) {
    const beats = [edition.rapidOpen];
    rest.forEach((g, i) => {
      beats.push(edition.rapid.get(g.id));
      if (i % 5 === 3) beats.push({ ...edition.quips[Math.floor(i / 5) % edition.quips.length], game: g });
    });
    show.push({ id: 'rapid', title: 'Score zoomies', beats });
  }
  return [...show, edition.close];
}

function writeGame(g, pick) {
  const f = facts(g), { win, lose } = f, all = win.lines.length;
  const at = (who, text, extra) => say(who, text, { game: g, thru: all, ...extra });
  const beats = [];
  const name = t => (t.rank ? `number ${t.rank} ${t.short}` : the(t));
  const event = g.event && g.event.length < 60 ? ` It's the ${g.event.replace(/^the /i, '')}!` : '';
  beats.push(at('lead', `${pick(OPENERS)}${event} ${cap(name(g.away))} ${event ? 'against' : 'visiting'} ${name(g.home)}!`, { thru: 0 }));
  if (g.videoId) beats.push(at('lead', pick(ROLL), { thru: 0 }), { tape: true, who: 'lead', text: '', game: g, thru: 0 });
  beats.push(at('pal', pick(JOKES[g.sport]), { thru: 0 }));

  const mood = f.tie ? null : f.shootout || f.ot ? 'extra' : f.shutout ? 'shutout' : f.close ? 'close' : f.rout ? 'rout' : f.comeback ? 'comeback' : null;
  if (f.tie) beats.push(at('lead', `Nobody blinked! It ends in a tie, ${win.score} to ${lose.score}!`, { pop: true }));
  else {
    const when = k => (g.sport === 'baseball' ? `through ${count(k, 'inning')}` : `after ${periodName(g, k)}`);
    const swing = { football: 7, basketball: 8, hockey: 1, baseball: 2 }[g.sport];
    if (f.comeback && f.comeback.down >= swing) {
      beats.push(at('lead', `${cap(the(win))} ${verb(win, 'were', 'was')} losing by ${f.comeback.down} ${when(f.comeback.after)}. But they came all the way back!`, { thru: f.comeback.after }));
    } else if (f.big && f.big.w > 0) {
      const p = g.sport === 'baseball' ? `the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][f.big.period - 1] || 'extra'} inning` : periodName(g, f.big.period);
      beats.push(at('lead', `${cap(the(win))} were off the leash in ${p}, winning it ${f.big.w} to ${f.big.l}!`, { thru: f.big.period }));
    }
    const flavor = f.shutout ? `A shutout! ${cap(the(win))} ${verb(win, 'blank', 'blanks')}` : f.rout ? `They had the zoomies! ${cap(the(win))} ${verb(win, 'roll', 'rolls')} past`
      : f.close ? `Close one! ${cap(the(win))} ${verb(win, 'edge', 'edges')}` : `${cap(the(win))} ${verb(win, 'beat', 'beats')}`;
    beats.push(at('lead', `${flavor} ${the(lose)}${how(g, f)}, ${win.score} to ${lose.score}!`, { pop: true }));
    const learn = f.ot ? 'ot' : f.shutout ? 'shutout' : null;
    if (learn) beats.push(at('lead', LEARN[learn]));
    if (mood) beats.push(at('pal', pick(JOKES[mood])));
  }
  if (g.play) {
    const p = g.play;
    beats.push(at('lead', `${pick(BIG)} ${p.when}, ${p.who} ${p.what}!${p.lead ? ` That put ${the(win)} ahead for good!` : ''}`), at('pal', pick(JOKES.play)));
  }
  if (win.star && !f.tie) {
    beats.push(at('lead', `${win.star.name} led the way with ${win.star.text}!${lose.star ? ` ${lose.star.name} had ${lose.star.text} for ${the(lose)}.` : ''}`, { star: win }));
    beats.push(at('pal', pick(JOKES.star)(win.star.name)));
  } else if (!f.tie && !mood) beats.push(at('pal', pick(JOKES.sign)));
  return { id: g.id, title: `${g.away.short} at ${g.home.short}`, game: g, beats };
}

const OPENERS = [
  "Fresh in the bowl!", "Sniff sniff! I smell a good one!", "Ooh, this one's still warm!", "Here comes a big treat!",
  "Dinner bell!", "Look what I dug up!", "Fetch time!", "This one fell right off the table!",
];
const BIG = ["Ears up for the big play!", "Here's the biggest treat!", "Did you catch this one?"];
const ROLL = ["Let's watch it for real!", "Roll the real highlights!", "Sit! Stay! Watch this!", "Here's how it really happened!"];
