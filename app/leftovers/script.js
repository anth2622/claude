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
    "They keep fixing the basket so the ball falls out the bottom. Nobody has noticed but me.",
    "Everyone was dribbling. At my table I get a napkin for that.",
    "I yelled 'nice shot' at my television. Then the nurse gave me a sticker. Different day, maybe.",
    "Ten people, one ball. Somebody should buy them a second ball, Skip.",
    "He took three steps and they blew a whistle. I took three steps today and nobody even clapped.",
    "I would be great at basketball. Things land on my head constantly.",
  ],
  football: [
    "They had a huddle and nobody invited me. It looked warm in there.",
    "He spiked the ball! What did the ball do, Skip? What did it do?",
    "They call it a pocket, but I looked, and there is no gum in it.",
    "All that running for a rectangle at the end. My kitchen is a rectangle. I go there for free.",
    "The man in stripes threw his handkerchief and everyone got upset. Just hand it back to him.",
    "Fourth down? I've been down since about two in the afternoon.",
  ],
  hockey: [
    "That's not a sport, Skip, that's my driveway in January.",
    "They put a man in a tiny glass room to think about what he did. I have a room like that. It's the shower.",
    "I tried ice skating. The pond and I have agreed not to discuss it.",
    "I never saw the puck. I have never seen the puck. I just clap when you clap.",
    "Goalies wear mattresses, and yet they never lie down. What a waste.",
    "Somebody left the floor out overnight and it froze solid. They played anyway! Heroes.",
  ],
  baseball: [
    "He ran in a big square and ended up at home. That's just my morning walk.",
    "He stole second base. In front of everyone! And they let him keep it!",
    "They stretch in the seventh inning. I pulled something in the second.",
    "The pitcher stood on a little hill. King of it, I assume.",
    "A fly ball? In this weather?",
    "He hit it over the fence and nobody made him go knock on the neighbor's door.",
  ],
  any: [
    "I had a feeling this would happen. Then I found out it was gas.",
    "I wrote down a prediction for this one, but I ate the paper.",
    "Big if true. Also big if false. It's a big game, Skip.",
    "I watched the whole thing with the TV off. Very suspenseful.",
  ],
  close: [
    "My heart can't take games like that. My heart can barely take stairs.",
    "I was on the edge of my seat, and then I was on the floor.",
    "So close! Like my left hoof and my right hoof.",
  ],
  rout: [
    "Did anybody ask them to stop? Sometimes you just have to ask.",
    "I once lost to a revolving door, and it was closer than that.",
    "I'd have switched jerseys at halftime. Quietly. With a hat on.",
  ],
  extra: [
    "Free extra sports! And they just give it to you!",
    "They did such a good job, they had to stay late. That's why I never do a good job.",
    "More game? I'd already put my pajamas on. Before the first half.",
  ],
  shutout: [
    "Zero! That's my favorite number. It has a snack hole in the middle.",
    "They got nothing? I'd have brought them something.",
  ],
  comeback: [
    "I make comebacks too. Usually because I forgot my mug.",
    "See, that's why I never leave early. Also, I can't find the door.",
  ],
  star: [
    n => `${n}! I shook that hand once. Or it was a glove on a fence.`,
    n => `I voted for ${n}. I don't know what for. There was a box, and I had a pencil.`,
    n => `If I played like ${n}, I'd need to lie down until spring.`,
    n => `I asked ${n} for an autograph. Turns out I was talking to a coat rack.`,
    n => `Somebody get ${n} a pancake. The big kind.`,
    n => `I'm naming my next houseplant ${n}.`,
  ],
  sign: [
    "And that one goes in the fridge.",
    "Put a lid on it, Skip. No, really, it'll dry out.",
    "Is it lunch?",
    "Good hustle by the lights in the building. Stayed on all night.",
    "I'd give it four pinecones out of a possible bucket.",
    "Wrap it in foil!",
  ],
};

const the = t => (t.plural ? `the ${t.short}` : t.short);
const cap = s => s[0].toUpperCase() + s.slice(1);
const verb = (t, many, one) => (t.plural ? many : one);
const units = { football: 'point', basketball: 'point', hockey: 'goal', baseball: 'run' };
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function writeShow(games, { lead = 5, seed = 'show', day = 'last night' } = {}) {
  const rand = rng(seed);
  const left = new Map();
  const pick = arr => { // no repeats until a list runs out
    if (!left.get(arr)?.length) left.set(arr, [...arr]);
    const pool = left.get(arr);
    return pool.splice(Math.floor(rand() * pool.length), 1)[0];
  };
  const tops = games.slice(0, lead), rest = games.slice(lead);
  const segments = [];
  const say = (who, text, extra = {}) => ({ who, text, ...extra });

  if (!games.length) return [];
  segments.push({ id: 'open', title: 'Good morning', beats: [
    say('skip', `Goooood morning! This is Last Night's Leftovers! I'm Skip Crumbly, I'm plugged in, and we have ${count(games.length, 'final')} from ${day}!`, { pop: true }),
    say('mort', "And I'm Mort Antlerson. I found this tie in the parking lot."),
    say('skip', `${cap(the(tops[0].away))} and ${the(tops[0].home)} lead the menu. Let's heat it up!`, { pop: true }),
  ] });

  for (const g of tops) segments.push(writeGame(g, pick, rand, say));

  if (rest.length) {
    const beats = [say('skip', `Rapid reheat! ${count(rest.length, 'more final')}, no chewing!`, { pop: true })];
    const quips = ["Slow down, I'm still on the first one.", "I'm writing these on a waffle.", "Which one was the puck again?", "Mm-hm. Mm-hm. No idea."];
    rest.forEach((g, i) => {
      const f = facts(g);
      const extra = f.shootout ? ' in a shootout' : f.ot ? (g.sport === 'baseball' ? ' in extra innings' : ' in overtime') : '';
      beats.push(say('skip', f.tie ? `${cap(the(g.away))} and ${the(g.home)} tie at ${f.win.score}.`
        : `${cap(the(f.win))} ${f.win.score}, ${the(f.lose)} ${f.lose.score}${extra}.`, { game: g, thru: g.home.lines.length }));
      if (i % 4 === 2) beats.push(say('mort', pick(quips), { game: g, thru: g.home.lines.length }));
    });
    segments.push({ id: 'rapid', title: 'Rapid reheat', beats });
  }

  segments.push({ id: 'close', title: 'Sign-off', beats: [
    say('skip', "That's the whole fridge! I'm Skip Crumbly. Stay warm, and stay plugged in!", { pop: true }),
    say('mort', "I'm Mort. If anyone is missing a tie, no you're not."),
  ] });
  return segments;
}

function writeGame(g, pick, rand, say) {
  const f = facts(g), { win, lose } = f, all = win.lines.length, unit = units[g.sport];
  const at = (who, text, extra) => say(who, text, { game: g, thru: all, ...extra });
  const beats = [];
  const seed = t => (t.rank ? `number ${t.rank} ` : '');
  const matchup = `${cap(seed(g.away) + (g.away.rank ? g.away.short : the(g.away)))} ${/bowl|championship|classic|neutral/i.test(g.event || '') ? 'against' : 'visiting'} ${seed(g.home)}${g.home.rank ? g.home.short : the(g.home)}`;
  const event = g.event && g.event.length < 60 ? ` ${g.event}!` : '';
  beats.push(at('skip', `${pick(OPENERS)}${event} ${matchup}!`, { thru: 0 }));

  const mood = f.shootout || f.ot ? 'extra' : f.shutout ? 'shutout' : f.close ? 'close' : f.rout ? 'rout' : f.comeback ? 'comeback' : null;
  beats.push(at('mort', pick(rand() < 0.15 ? MORT.any : MORT[g.sport]), { thru: 0 }));

  if (f.tie) {
    beats.push(at('skip', `Nobody blinked! It ends in a tie, ${win.score} to ${lose.score}!`, { pop: true }));
  } else {
    const when = k => (g.sport === 'baseball' ? `through ${count(k, 'inning')}` : `after ${periodName(g, k)}`);
    const swing = { football: 7, basketball: 8, hockey: 1, baseball: 2 }[g.sport];
    if (f.comeback && f.comeback.down >= swing) {
      beats.push(at('skip', `${cap(the(win))} ${verb(win, 'were', 'was')} in trouble! Down ${f.comeback.down} ${when(f.comeback.after)}. And then? The comeback!`, { thru: f.comeback.after }));
    } else if (f.big && f.big.w > 0) {
      const p = g.sport === 'baseball' ? `the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][f.big.period - 1] || 'extra'} inning` : periodName(g, f.big.period);
      beats.push(at('skip', `${cap(the(win))} did their best cooking in ${p}, winning it ${f.big.w} to ${f.big.l}!`, { thru: f.big.period }));
    }
    const how = f.shootout ? ' in a shootout' : f.ot ? (g.sport === 'baseball' ? ' in extra innings' : ' in overtime') : '';
    const flavor = f.shutout ? `A shutout! ${cap(the(win))} ${verb(win, 'blank', 'blanks')}` : f.rout ? `It got toasty! ${cap(the(win))} ${verb(win, 'roll', 'rolls')} past`
      : f.close ? `Down to the crumbs! ${cap(the(win))} ${verb(win, 'edge', 'edges')}` : `${cap(the(win))} ${verb(win, 'beat', 'beats')}`;
    beats.push(at('skip', `${flavor} ${the(lose)}${how}, ${win.score} to ${lose.score}!`, { pop: true, play: win }));
    if (mood) beats.push(at('mort', pick(MORT[mood])));
  }

  if (win.star && !f.tie) {
    beats.push(at('skip', `${win.star.name} led the way with ${win.star.text}.${lose.star ? ` ${lose.star.name} had ${lose.star.text} for ${the(lose)}.` : ''}`, { star: win }));
    beats.push(at('mort', pick(MORT.star)(win.star.name)));
  } else if (!f.tie && !mood) beats.push(at('mort', pick(MORT.sign)));
  return { id: g.id, title: `${g.away.short} at ${g.home.short}`, game: g, beats };
}

const OPENERS = [
  "Fresh out of the microwave!", "Next plate!", "Oh, this one is still steaming!", "Lift the lid on this one!",
  "Ding! Order up!", "Straight from the back of the fridge!", "Grab a fork!", "This one's extra crispy!",
];
