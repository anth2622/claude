// Writes the show. Skip carries the facts; Mort carries the confusion.
// Every number spoken comes from facts(), so jokes can change freely without changing the news.
import { facts, periodName } from './feed.js';

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

const MORT = {
  basketball: [
    "The ball keeps falling out the bottom of the basket. Somebody should sew that up.",
    "Everyone was dribbling. When I dribble, I get a napkin.",
    "Ten players and only one ball? Get them each a ball! Problem solved!",
    "I'd be great at basketball. Things land on my antlers all the time.",
    "He dunked it! I dunk too. Cookies, mostly.",
    "They were all in the paint, Skip! Did it wash off?",
  ],
  football: [
    "They had a huddle and nobody invited me. It looked so cozy in there.",
    "He spiked the ball! What did the ball ever do to him?",
    "A quarterback? I want my quarter back too!",
    "They ran all that way to get to a rectangle. My bed is a rectangle. I go there every night.",
    "They threw a yellow hanky and everybody stopped. Did somebody sneeze?",
    "It's called a football, but they keep using their hands. I have so many questions.",
  ],
  hockey: [
    "That's not a sport, Skip. That's my driveway in January.",
    "He got sent to the penalty box! Does it have snacks? I'd go for snacks.",
    "I tried ice skating once. I was mostly ice sitting.",
    "I never see the puck. I just clap when you clap.",
    "The goalie wears big pillows on his legs and never takes a nap. What a waste.",
    "They forgot to turn the heat on, and the floor froze! They played anyway!",
  ],
  baseball: [
    "He ran in a big square and ended up at home. That's just a walk!",
    "He stole second base in front of everyone! And they let him keep it!",
    "They have a plate, but there's no food on it. I checked.",
    "There was a bat in the game, Skip. Did it fly?",
    "The pitcher didn't pour anything. Not even lemonade!",
    "They stretch in the seventh inning. I got tired just watching.",
  ],
  close: [
    "I was on the edge of my seat, and then I was on the floor.",
    "So close! Like my left hoof and my right hoof!",
    "I had my hooves over my eyes the whole time. Who won?",
  ],
  rout: [
    "That's a lot more than the other number! I counted!",
    "It's okay, other team. Everybody has a wobbly day. Mine was Tuesday.",
    "I'd still give everyone a juice box.",
  ],
  extra: [
    "Free extra game? That's like finding a fry at the bottom of the bag!",
    "They get to stay up past bedtime! No fair!",
    "Nobody told me there was more! I already put my pajamas on!",
  ],
  shutout: [
    "Zero! My favorite number. It's shaped like a donut.",
    "A big round zero. You could roll that down a hill!",
  ],
  comeback: [
    "I make comebacks too. Usually because I forgot my mug.",
    "See? Never give up! Unless it's broccoli. No, wait. Not even then.",
    "They were behind, and then they were ahead! I get dizzy just saying it.",
  ],
  star: [
    n => `Somebody get ${n} a pancake. The big kind!`,
    n => `I'm naming my goldfish ${n}.`,
    n => `I asked ${n} for an autograph. Then I noticed it was a coat rack.`,
    n => `High five, ${n}! Careful of the antlers!`,
    n => `When I grow up, I want to be ${n}. I'm forty-one.`,
    n => `${n} gets my gold star sticker. It's stuck to my hoof, though.`,
  ],
  sign: [
    "And that one goes in the fridge!", "Is it lunch yet?",
    "I give it four pinecones out of five!", "Wrap it in foil! That's a keeper!",
  ],
};
// Said over the real clip. Nobody at the desk can see which play is on, so these never claim to call one.
const OVER = {
  start: ["Here we go! Eyes on the big screen!", "Ooh, it's starting! Shh, shh, shh!", "Lights down, toast up! Here come the highlights!"],
  mort: [
    "Is that one winning? What about that one?", "I'm cheering for everybody. It's easier.", "Ooh! Do that again! They should do that again!",
    "Which one is the moose team? There's always hope.", "Look at them go! I got tired walking to this chair.", "I spy with my little eye... sports!",
    "Pass the popcorn. No, really. It's on your side.", "I could do that. Not today. But I could.", "Go, go, go! Wait, which way are they going?",
    "Everybody is so fast. Has anyone tried it slow?",
  ],
  end: ["Oh, that was fun! Hit the yellow button when it's done!", "What a night! Tap the yellow button and come on back!", "Meet us back at the desk! Just tap the yellow button!"],
};
// Quick, true explanations for new fans.
const LEARN = {
  ot: "Overtime means it was tied, so they kept playing to find a winner.",
  extras: "Extra innings means it was tied after nine, so they kept on playing.",
  shootout: "In a shootout, players take turns going one on one with the goalie.",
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
      say('skip', "Goooood morning! This is Last Night's Leftovers! I'm Skip Crumbly, and I am all plugged in!", { pop: true }),
      say('mort', "And I'm Mort Antlerson. I found this tie in the parking lot."),
      say('skip', "We've got real highlights, hot and fresh! Let's heat 'em up!", { pop: true }),
    ] },
    full: new Map(games.map(g => [g.id, writeGame(g, pick)])),
    rapidOpen: say('skip', "Time for the rapid reheat! All the other scores, super fast!", { pop: true }),
    rapid: new Map(games.map(g => {
      const f = facts(g);
      return [g.id, say('skip', f.tie ? `${cap(the(g.away))} and ${the(g.home)} tie at ${f.win.score}.`
        : `${cap(the(f.win))} ${f.win.score}, ${the(f.lose)} ${f.lose.score}${how(g, f)}.`, { game: g })];
    })),
    quips: ["Slow down, I'm still on the first one!", "I'm writing these on a waffle.", "Which one was the puck again?", "I ran out of hooves to count on!"].map(t => say('mort', t)),
    close: { id: 'close', title: 'Sign-off', beats: [
      say('skip', "That's the whole fridge! I'm Skip Crumbly. Go play outside, and stay toasty!", { pop: true }),
      say('mort', "I'm Mort. If anyone lost a tie, no you didn't."),
    ] },
  };
}

/** Every line that needs a recording. */
export const allLines = e => [...e.open.beats, ...[...e.full.values()].flatMap(s => s.beats.flatMap(b => b.over || [b])), e.rapidOpen, ...e.rapid.values(), ...e.quips, ...e.close.beats].filter(b => b.text);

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
    show.push({ id: 'rapid', title: 'Rapid reheat', beats });
  }
  return [...show, edition.close];
}

function writeGame(g, pick) {
  const f = facts(g), { win, lose } = f, all = win.lines.length;
  const at = (who, text, extra) => say(who, text, { game: g, thru: all, ...extra });
  const beats = [];
  const name = t => (t.rank ? `number ${t.rank} ${t.short}` : the(t));
  const event = g.event && g.event.length < 60 ? ` It's the ${g.event.replace(/^the /i, '')}!` : '';
  beats.push(at('skip', `${pick(OPENERS)}${event} ${cap(name(g.away))} ${event ? 'against' : 'visiting'} ${name(g.home)}!`, { thru: 0 }));
  if (g.videoId) beats.push(at('skip', pick(ROLL), { thru: 0 }), { tape: true, who: 'skip', text: '', game: g, thru: 0, over: commentary(g, f, pick) });
  beats.push(at('mort', pick(MORT[g.sport]), { thru: 0 }));

  const mood = f.tie ? null : f.shootout || f.ot ? 'extra' : f.shutout ? 'shutout' : f.close ? 'close' : f.rout ? 'rout' : f.comeback ? 'comeback' : null;
  if (f.tie) beats.push(at('skip', `Nobody blinked! It ends in a tie, ${win.score} to ${lose.score}!`, { pop: true }));
  else {
    const when = k => (g.sport === 'baseball' ? `through ${count(k, 'inning')}` : `after ${periodName(g, k)}`);
    const swing = { football: 7, basketball: 8, hockey: 1, baseball: 2 }[g.sport];
    if (f.comeback && f.comeback.down >= swing) {
      beats.push(at('skip', `${cap(the(win))} ${verb(win, 'were', 'was')} losing by ${f.comeback.down} ${when(f.comeback.after)}. But they came all the way back!`, { thru: f.comeback.after }));
    } else if (f.big && f.big.w > 0) {
      const p = g.sport === 'baseball' ? `the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][f.big.period - 1] || 'extra'} inning` : periodName(g, f.big.period);
      beats.push(at('skip', `${cap(the(win))} did their best cooking in ${p}, winning it ${f.big.w} to ${f.big.l}!`, { thru: f.big.period }));
    }
    const flavor = f.shutout ? `A shutout! ${cap(the(win))} ${verb(win, 'blank', 'blanks')}` : f.rout ? `It got toasty! ${cap(the(win))} ${verb(win, 'roll', 'rolls')} past`
      : f.close ? `Down to the crumbs! ${cap(the(win))} ${verb(win, 'edge', 'edges')}` : `${cap(the(win))} ${verb(win, 'beat', 'beats')}`;
    beats.push(at('skip', `${flavor} ${the(lose)}${how(g, f)}, ${win.score} to ${lose.score}!`, { pop: true }));
    const learn = f.shootout ? 'shootout' : f.ot ? (g.sport === 'baseball' ? 'extras' : 'ot') : f.shutout ? 'shutout' : null;
    if (learn) beats.push(at('skip', LEARN[learn]));
    if (mood) beats.push(at('mort', pick(MORT[mood])));
  }
  if (win.star && !f.tie) {
    beats.push(at('skip', `${win.star.name} led the way with ${win.star.text}!${lose.star ? ` ${lose.star.name} had ${lose.star.text} for ${the(lose)}.` : ''}`, { star: win }));
    beats.push(at('mort', pick(MORT.star)(win.star.name)));
  } else if (!f.tie && !mood) beats.push(at('mort', pick(MORT.sign)));
  return { id: g.id, title: `${g.away.short} at ${g.home.short}`, game: g, beats };
}

function commentary(g, f, pick) {
  const { home, away } = g, all = home.lines.length, lines = [say('skip', pick(OVER.start)), say('mort', pick(OVER.mort))];
  const stars = [away, home].filter(t => t.star).map(t => `${t.star.name} of ${the(t)}`);
  if (stars.length) lines.push(say('skip', `Keep an eye out for ${stars.join(', and ')}!`), say('mort', pick(OVER.mort)));
  const mid = g.sport === 'baseball' ? 5 : g.sport === 'hockey' || g.league === 'ncaam' ? 1 : 2;
  if (f.solid && all > mid) {
    const a = f.upTo(away, mid), h = f.upTo(home, mid);
    const when = g.sport === 'baseball' ? 'After five innings' : g.sport === 'hockey' ? 'After one period' : 'At halftime';
    lines.push(say('skip', a === h ? `${when}, it was all tied up at ${a}!` : `${when}, it was ${a > h ? `${the(away)} ${a}, ${the(home)} ${h}` : `${the(home)} ${h}, ${the(away)} ${a}`}!`), say('mort', pick(OVER.mort)));
  }
  return [...lines, say('skip', pick(OVER.end))];
}

const OPENERS = [
  "Fresh out of the microwave!", "Next plate!", "Ooh, this one is still steaming!", "Lift the lid on this one!",
  "Ding! Order up!", "Straight from the back of the fridge!", "Grab a fork!", "This one's extra crispy!",
];
const ROLL = ["Let's watch it for real!", "Roll the real highlights!", "Everybody look at the big screen!", "Here's how it really happened!"];
