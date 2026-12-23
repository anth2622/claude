// StubHub's official API gives apps one price per game: the lowest. It has no individual listings.
// Used by server/knicks-tickets.mjs; the app reads what that saved.
import { dayOf } from './core.js';


export async function getToken(id, secret) {
  const r = await fetch('https://account.stubhub.com/oauth2/token', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Basic ${btoa(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=read%3Aevents',
  });
  if (!r.ok) throw new Error(`StubHub refused the API keys (${r.status})`);
  return (await r.json()).access_token;
}

export async function searchKnicks(token) {
  const events = [];
  for (let page = 1; page <= 20; page++) {
    const q = new URLSearchParams({ q: 'New York Knicks', country_code: 'US', exclude_parking_passes: 'true', page, page_size: 100 });
    const r = await fetch(`https://api.stubhub.net/catalog/events/search?${q}`, { signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${token}`, Accept: 'application/hal+json' } });
    if (!r.ok) throw new Error(`StubHub's event search failed (${r.status})`);
    const data = await r.json();
    events.push(...(data._embedded?.items || []));
    if (!data._links?.next) break;
  }
  return events;
}

// Pairs each home game with its StubHub event: at the Garden, with the Knicks in the name, starting within 3 hours.
export function matchLows(games, events, at = Date.now()) {
  const out = {};
  for (const g of games) {
    const e = events.filter(e => /madison square garden/i.test(e._embedded?.venue?.name || '') && /knicks/i.test(e.name) && !/parking/i.test(e.name)
      && Math.abs(Date.parse(e.start_date) - g.date) <= 3 * 36e5 && e.min_ticket_price?.amount > 0 && e.min_ticket_price.currency_code === 'USD')
      .sort((a, b) => a.min_ticket_price.amount - b.min_ticket_price.amount)[0];
    if (e) out[g.id] = { at, low: e.min_ticket_price.amount, url: e._links?.['event:webpage']?.href };
  }
  return out;
}

// { gameId: [{ at, low, url }] }, the latest check per day.
export function mergeLows(saved, found) {
  const out = { ...saved };
  for (const [id, x] of Object.entries(found)) out[id] = [...(out[id] || []).filter(o => dayOf(o.at) !== dayOf(x.at)), x];
  return out;
}
