// Made-up prices, so the app can be tried before any real ones are in. Never saved or mixed with real checks.
export function sampleHistory(game, days = 10) {
  let seed = [...game.id].reduce((s, c) => s * 31 + c.charCodeAt(0) >>> 0, 7);
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const heat = 0.7 + rnd() * 1.3;
  let next = 1;
  const make = () => {
    const level = pick(['1', '1', '2', '2', '2', '3', '3']);
    const section = level === '1' ? 101 + Math.floor(rnd() * 20) : level === '2' ? 201 + Math.floor(rnd() * 27) : pick([310, 311, 312, 313, 314, 315, 316, 324, 325, 327, 328]);
    const row = level === '3' ? pick(['1', '2', 'BS']) : String(1 + Math.floor(rnd() * 20));
    const base = { 1: 330, 2: 125, 3: 165 }[level];
    return { id: `${game.id}-${next++}`, section: String(section), row, qty: pick([1, 2, 2, 2, 4]), price: Math.round(base * heat * (0.85 + rnd() * 0.7)) };
  };
  let listings = Array.from({ length: 70 }, make);
  const out = [];
  for (let d = days - 1; d >= 0; d--) {
    out.push({ gameId: game.id, at: Date.now() - d * 864e5, source: 'sample', complete: true, listings });
    const drift = 1 + (rnd() - 0.54) * 0.08;
    listings = listings.filter(() => rnd() > 0.07).map(l => rnd() < 0.3 ? { ...l, price: Math.round(l.price * drift * (0.94 + rnd() * 0.12)) } : l);
    listings.push(...Array.from({ length: Math.floor(rnd() * 10) }, make));
  }
  return out;
}
