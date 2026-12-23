// Knicks home games at the Garden, from ESPN's public schedule.
const URL_ = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/ny/schedule';

export function homeGames(data) {
  return (data.events || []).map(e => {
    const c = e.competitions?.[0];
    const them = c?.competitors?.find(t => t.homeAway === 'away')?.team;
    const home = c?.competitors?.find(t => t.homeAway === 'home')?.team;
    if (home?.abbreviation !== 'NY' || !them || c.neutralSite || c.venue?.fullName !== 'Madison Square Garden') return null;
    return { id: e.id, date: Date.parse(e.date), opponent: them.displayName, short: them.shortDisplayName, timeKnown: e.timeValid !== false };
  }).filter(Boolean).sort((a, b) => a.date - b.date);
}

export async function loadSchedule() {
  const get = async q => {
    const r = await fetch(URL_ + q, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`ESPN answered ${r.status}`);
    return homeGames(await r.json());
  };
  // The playoffs are a separate schedule, and empty until they're set.
  const [regular, playoffs] = await Promise.all([get('?seasontype=2'), get('?seasontype=3').catch(() => [])]);
  return [...regular, ...playoffs];
}
