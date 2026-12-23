// Reads the salary CSV that DraftKings lets you export, as a stand-in for its live player pool.

// Roster spots per contest, copied from DraftKings' own rules feed (the file doesn't include them).
const CLASSIC = {
  NBA: ['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F', 'UTIL'],
  NFL: ['QB', 'RB', 'RB', 'WR', 'WR', 'WR', 'TE', 'FLEX', 'DST'],
  NHL: ['C', 'C', 'W', 'W', 'W', 'D', 'D', 'G', 'UTIL'],
  CFB: ['QB', 'RB', 'RB', 'WR', 'WR', 'WR', 'FLEX', 'S-FLEX'],
  CBB: ['G', 'G', 'G', 'F', 'F', 'F', 'UTIL', 'UTIL'],
  SOC: ['F', 'F', 'M', 'M', 'D', 'D', 'GK', 'UTIL'],
  MLB: ['P', 'P', 'C', '1B', '2B', '3B', 'SS', 'OF', 'OF', 'OF'],
};
const MIN_TEAMS = { NHL: 3, SOC: 3 };

function parseCsv(text) {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(line =>
    [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].slice(0, line.length ? undefined : 0)
      .map(m => m[1].replace(/^"|"$/g, '').replace(/""/g, '"').trim()));
}

function sportOf(positions) {
  const has = (...x) => x.some(p => positions.has(p));
  if (has('GK')) return 'SOC';
  if (has('SP', 'RP', 'SS', 'OF', '1B')) return 'MLB';
  if (has('DST')) return 'NFL';
  if (has('QB')) return 'CFB';
  if (has('LW', 'RW', 'W', 'D')) return 'NHL';
  if (has('PG', 'SG', 'SF', 'PF')) return 'NBA';
  if (has('G') && has('F')) return 'CBB';
  return null;
}

/** "12/23/2026 07:30PM ET" -> ISO time */
export function easternTime(s) {
  const m = /(\d+)\/(\d+)\/(\d+) (\d+):(\d+)([AP])M/.exec(s);
  if (!m) return null;
  const [, mo, d, y, h, mi, ap] = m;
  const wall = Date.UTC(y, mo - 1, d, (h % 12) + (ap === 'P' ? 12 : 0), mi);
  // Try both Eastern offsets and keep the one that reads back as the same hour.
  for (const off of [5, 4]) {
    const t = new Date(wall + off * 36e5);
    const hour = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(t);
    if (hour === new Date(wall).getUTCHours()) return t.toISOString();
  }
  return new Date(wall + 5 * 36e5).toISOString();
}

export function slateFromFile(text) {
  const [head, ...rows] = parseCsv(text);
  const need = ['Position', 'Name', 'ID', 'Roster Position', 'Salary', 'Game Info', 'TeamAbbrev', 'AvgPointsPerGame'];
  if (!head || need.some(k => !head.includes(k))) throw new Error("That isn't a DraftKings salary file. Look for Export to CSV where you pick players.");
  const recs = rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i] ?? '']))).filter(r => r.ID && +r.Salary);
  const rosterSpots = new Set(recs.flatMap(r => r['Roster Position'].split('/')));
  const showdown = rosterSpots.has('CPT');
  const sport = sportOf(new Set(recs.flatMap(r => r.Position.split('/'))));
  const names = showdown ? ['CPT', ...Array(5).fill(rosterSpots.has('FLEX') ? 'FLEX' : 'UTIL')] : CLASSIC[sport];
  if (!sport || !names || names.some(n => !rosterSpots.has(n))) throw new Error('Lineup Lab only supports Classic and Showdown salary files.');

  const slots = [];
  for (const n of names) {
    const hit = slots.find(s => s.name === n);
    if (hit) hit.count++; else slots.push({ id: n, name: n, count: 1, mult: n === 'CPT' ? 1.5 : 1 });
  }
  const players = new Map();
  for (const r of recs) {
    const id = `${r.Name}|${r.TeamAbbrev}|${r.Position}`;
    const game = r['Game Info'].replace(/ \d+\/.*$/, '');
    const start = easternTime(r['Game Info']);
    if (!start) continue; // postponed or already under way
    const [away, homeTeam] = game.split(/@| vs\.? /).map(x => x.trim());
    if (!players.has(id)) {
      players.set(id, {
        id, name: r.Name, pos: r.Position, team: r.TeamAbbrev, opp: r.TeamAbbrev === homeTeam ? away : homeTeam || '',
        home: r.TeamAbbrev === homeTeam, game, gameName: game, start, dkStatus: r.Status || '', disabled: false,
        fppg: parseFloat(r.AvgPointsPerGame) || 0, oppRank: null, oppQuality: null,
        confirmedStart: sport === 'NHL' && r.Position === 'G' ? !!r.Starting : null, salary: 0, options: [],
      });
    }
    const p = players.get(id);
    for (const spot of r['Roster Position'].split('/')) {
      const slot = slots.findIndex(s => s.name === spot);
      if (slot < 0) continue;
      p.options.push({ slot, salary: +r.Salary, draftableId: +r.ID });
      if (slots[slot].mult === 1) p.salary = +r.Salary;
    }
  }
  const list = [...players.values()];
  if (!list.length) throw new Error('Every game in that file has started or been postponed.');
  const games = [...new Set(list.map(p => p.game))];
  const start = list.map(p => p.start).sort()[0];
  return {
    id: `file-${recs[0].ID}`, file: text, sport, showdown, type: showdown ? 'Showdown' : 'Classic',
    label: showdown ? games[0] : `${games.length} games`, start, games,
    slots, order: names.map(n => slots.findIndex(s => s.name === n)), cap: 50000,
    matchups: games.map(g => ({ start: list.find(p => p.game === g).start, teams: g.split(/@| vs\.? /).map(x => ({ abbr: x.trim() })) })),
    minGames: showdown ? 1 : 2, minTeams: showdown ? 2 : MIN_TEAMS[sport] || 2, players: list,
  };
}
