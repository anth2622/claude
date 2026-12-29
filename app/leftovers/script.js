// Writes the show. The lead host carries the facts; the pal carries the confusion. Both are dogs.
// Change the names here: the recordings, captions and buttons all follow.
export const HOSTS = { lead: 'Bluey', pal: 'Darla' };

// Every number spoken comes from facts(), so jokes can change freely without changing the news.
import { facts, periodName } from './feed.js';

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}

// The humor: Darla picks apart tiny things and holds small grudges; Bluey is completely sure and completely wrong.
// A joke is one line for Darla, or a back-and-forth. Write new ones: no lines borrowed from any show, nothing mean about
// a real player or team, nothing that states a fact about the game (those come from facts()), and fine for a five-year-old.
const D = text => ['pal', text], B = text => ['lead', text];
const JOKES = {
  basketball: [
    [D("Why is it called a basket? There's a hole in the bottom. That's not a basket. That's a hoop with a sweater."), B("I put my toys in one once. Darla, I have no toys.")],
    [D("They call it traveling. You take two extra steps! Who goes on a trip that's two steps long?"), B("I went to the kitchen once. I sent a postcard.")],
    [D("A free throw. Free! As if the other ones cost money."), B("They don't? I've been saving up!")],
    [B("I could play in this league. I'm fast, I'm fearless, and I'm already not wearing shoes."), D("You got lost in a blanket yesterday."), B("It was a big blanket!")],
    [D("What's with the squeaking? Forty-eight minutes of squeaking! When I squeak a toy for one minute, somebody takes it away.")],
    [D("They have a person whose whole job is wiping the floor. I lick the floor, and I get a talking-to."), B("You should be a professional, Darla.")],
    [B("I invented the slam dunk."), D("You did not."), B("Cookie. Milk. I was very young.")],
    [D("Everyone claps when they pass the ball. I passed a ball once. It was under the couch for a year. Nobody clapped.")],
  ],
  football: [
    [D("They have a huddle. A secret meeting, in front of eighty thousand people! That's not a secret. That's a show."), B("What do you think they say?"), D("Lunch orders.")],
    [D("It's called football. They mostly use their hands! Who was in charge of naming this?"), B("Probably the same guy who named the hot dog. I was very upset, and then I was very happy.")],
    [D("The referee throws a hanky on the ground, and everyone stops. I throw one thing on the ground, and it's bath time.")],
    [B("I have a plan to stop any running back in football."), D("Let's hear it."), B("A doorbell.")],
    [D("They fight over one ball for three hours. There are other balls! There's a store!"), B("There's a store?!")],
    [D("Why do they spike it? You just got the ball! You worked so hard for the ball! Now you're mad at the ball?")],
    [B("First down, second down, third down. Darla, I know this one. It's how you go to sleep."), D("That's the smartest wrong thing you've ever said.")],
    [D("They measure with a chain. A chain! We put a camera on Mars, and football went with the chain."), B("Maybe the Mars guys needed the good tape measure.")],
  ],
  close: [
    [D("I couldn't watch. I covered my eyes with my ears."), B("I couldn't watch either. I was looking at the wrong wall.")],
    [B("I stayed calm the entire time."), D("You ate a pillow."), B("I ate it very calmly!")],
    [D("Why can't they decide this earlier? They had all day! It's like people who say goodbye at the door for an hour.")],
  ],
  rout: [
    [D("At some point, you just say, good game, and go get a sandwich."), B("What point is that?"), D("For me? The beginning.")],
    [B("That's okay! I once lost a race to a parked car."), D("How did you lose to a parked car?"), B("The car had a head start.")],
    [D("The nice thing to do is look away. That's what I do when you miss the couch.")],
  ],
  extra: [
    [D("Extra time! Nobody asked me. I had plans."), B("What plans?"), D("Lying down, but over there.")],
    [B("Free extra sports! I'm calling my lawyer to say thank you."), D("You don't have a lawyer."), B("Then who have I been sending my bones to?")],
    [D("They tied, so they play more. When I tie something, they just buy new shoelaces.")],
  ],
  shutout: [
    [D("Zero. You know who else got zero? Me. Last night. I asked for chicken, with my eyes, for an hour.")],
    [B("Zero is my favorite number! It's the only one shaped like a donut."), D("That's... actually a good reason.")],
  ],
  comeback: [
    [B("I knew they'd come back! I always come back!"), D("You come back because I'm holding cheese."), B("And who's to say they weren't?")],
    [D("They were losing, and then they weren't. Pick one! I'd already written a sad face on the wall.")],
    [B("Never give up! That's my motto!"), D("Your motto is on your collar. It says, please call this number."), B("And never give up!")],
  ],
  star: [
    n => [B(`That's it. From now on, I want to be called ${n}.`), D("You don't even come when we call you Bluey.")],
    n => [D(`I'd like ${n} to throw my ball. Not every day. I don't want it to get weird.`)],
    () => [D("All those points, and they give them a trophy. You can't eat a trophy."), B("Not with that attitude!")],
    () => [B("I do that well at things too, you know."), D("Name one thing."), B("Sleeping! Undefeated!")],
    () => [D("You know who never gets a parade? Me. I ate a whole head of lettuce once. Nothing. Not even a balloon.")],
    () => [B("I'd ask for an autograph, but I'd eat it."), D("At least you know who you are.")],
    () => [D("Somebody's getting the good treats tonight. Not the round ones. The ones from the high shelf.")],
  ],
  play: [
    [B("I saw it coming!"), D("You were facing the plant."), B("The plant saw it coming!")],
    [D("Play it again. I was busy judging someone.")],
    [B("I do that move all the time! In my sleep! My legs go and everything!"), D("That, I can confirm.")],
    [D("Okay. I'll say it. I lifted my head for that. Both ears. That's a rave review.")],
    [B("That was the greatest thing I've ever seen!"), D("You said that about the vacuum."), B("Because it ate a whole sock, Darla!")],
  ],
  sign: [
    [D("And that's that. Is it dinner? It feels like dinner."), B("It's morning."), D("That's not what I asked.")],
    [B("What did we learn today?"), D("Nothing."), B("Same as always! What a show!")],
  ],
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
      say('pal', `And I'm ${HOSTS.pal}. I was told... there would be leftovers.`),
      say('lead', "We've got real basketball and football highlights! Let's go fetch 'em!", { pop: true }),
    ] },
    full: new Map(games.map(g => [g.id, writeGame(g, pick)])),
    rapidOpen: say('lead', "Zoomies time! All the other scores, super fast!", { pop: true }),
    rapid: new Map(games.map(g => {
      const f = facts(g);
      return [g.id, say('lead', f.tie ? `${cap(the(g.away))} and ${the(g.home)} tie at ${f.win.score}.`
        : `${cap(the(f.win))} ${f.win.score}, ${the(f.lose)} ${f.lose.score}${how(g, f)}.`, { game: g })];
    })),
    quips: ["Who's reading these, a squirrel?", "I had a question about the first one.", "Fine. Nobody ask how I'm doing.", "This is how you eat, too."].map(t => say('pal', t)),
    close: { id: 'close', title: 'Sign-off', beats: [
      say('lead', `We licked the bowl clean! I'm ${HOSTS.lead}. Go play outside, and chase something fun!`, { pop: true }),
      say('pal', `I'm ${HOSTS.pal}. If anyone is missing a sandwich, I have a few theories, and none of them are me.`),
    ] },
  };
}

/** Every line that needs a recording. */
export const allLines = e => [...e.open.beats, ...[...e.full.values()].flatMap(s => s.beats), e.rapidOpen, ...e.rapid.values(), ...e.quips, ...e.close.beats].filter(b => b.text);

/** Lines that never change, so they're recorded once and kept. */
export function keptLines() {
  const e = writeEdition([], ''), name = '\u0000';
  const jokes = Object.values(JOKES).flat().map(j => (typeof j === 'function' ? j(name) : j)).flat().map(([who, text]) => say(who, text));
  return [...allLines(e), ...[...ROLL, ...Object.values(LEARN)].map(t => say('lead', t)), ...jokes].filter(b => !b.text.includes(name));
}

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
  const joke = (lines, extra) => lines.map(([who, text]) => at(who, text, extra));
  const beats = [];
  const name = t => (t.rank ? `number ${t.rank} ${t.short}` : the(t));
  const event = g.event && g.event.length < 60 ? ` It's the ${g.event.replace(/^the /i, '')}!` : '';
  beats.push(at('lead', `${pick(OPENERS)}${event} ${cap(name(g.away))} ${event ? 'against' : 'visiting'} ${name(g.home)}!`, { thru: 0 }));
  if (g.videoId) beats.push(at('lead', pick(ROLL), { thru: 0 }), { tape: true, who: 'lead', text: '', game: g, thru: 0 });
  beats.push(...joke(pick(JOKES[g.sport]), { thru: 0 }));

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
    if (mood) beats.push(...joke(pick(JOKES[mood])));
  }
  if (g.play) {
    const p = g.play;
    beats.push(at('lead', `${pick(BIG)} ${p.when}, ${p.who} ${p.what}!${p.lead ? ` That put ${the(win)} ahead for good!` : ''}`), ...joke(pick(JOKES.play)));
  }
  if (win.star && !f.tie) {
    beats.push(at('lead', `${win.star.name} led the way with ${win.star.text}!${lose.star ? ` ${lose.star.name} had ${lose.star.text} for ${the(lose)}.` : ''}`, { star: win }));
    beats.push(...joke(pick(JOKES.star)(win.star.name)));
  } else if (!f.tie && !mood) beats.push(...joke(pick(JOKES.sign)));
  return { id: g.id, title: `${g.away.short} at ${g.home.short}`, game: g, beats };
}

const OPENERS = [
  "Fresh in the bowl!", "Sniff sniff! I smell a good one!", "Ooh, this one's still warm!", "Alright, I've got a plan! It's this game!",
  "Dinner bell!", "Look what I dug up!", "Everybody stay calm! I'm not going to!", "This one fell right off the table!",
];
const BIG = ["Ears up for the big play!", "Here's the biggest treat!", "Did you catch this one?"];
const ROLL = ["Let's watch it for real!", "Roll the real highlights!", "Sit! Stay! Watch this!", "Don't take my word for it. I'm a dog!"];
