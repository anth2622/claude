// Where to watch, from TMDB (themoviedb.org). Its streaming data comes from JustWatch.
// key: a TMDB "API Key" (32 characters) or an "API Read Access Token" (starts with eyJ).
const API = 'https://api.themoviedb.org/3';
const plain = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function makeTmdb({ key, region = 'US', fetch = globalThis.fetch.bind(globalThis) }) {
  const token = key.startsWith('eyJ'), cache = new Map();
  async function get(path, params = {}) {
    const q = new URLSearchParams({ ...params, ...(token ? {} : { api_key: key }) });
    const opts = token ? { headers: { Authorization: `Bearer ${key}` } } : {};
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${API}${path}?${q}`, opts);
      if (res.ok) return res.json();
      if (res.status === 404) return null;
      if (res.status === 429 && attempt < 3) { await new Promise(r => setTimeout(r, 1000 * (attempt + 1))); continue; }
      throw Object.assign(new Error(res.status === 401 ? 'TMDB did not accept that key.' : `TMDB answered with error ${res.status}.`), { status: res.status });
    }
  }
  const tidy = list => (list || []).map(p => ({ id: p.provider_id, name: p.provider_name }));
  const unique = list => [...new Map(list.map(p => [p.id, p])).values()];

  async function find(film) {
    if (film.tmdb) return film.tmdb;
    const r = await get('/search/movie', { query: film.title, ...(film.year ? { year: film.year } : {}) });
    const same = (r?.results || []).filter(x => plain(x.title) === plain(film.title) || plain(x.original_title || '') === plain(film.title));
    return same.find(x => !film.year || Math.abs(parseInt(x.release_date) - film.year) <= 1)?.id || null;
  }
  async function load(film) {
    const id = await find(film);
    const m = id && await get(`/movie/${id}`, { append_to_response: 'watch/providers' });
    if (!m) return null;
    const w = m['watch/providers']?.results?.[region] || {};
    return {
      id: m.id, overview: m.overview || '', poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : '',
      stream: unique(tidy([...(w.flatrate || []), ...(w.free || []), ...(w.ads || [])])),
      rent: unique(tidy([...(w.rent || []), ...(w.buy || [])])),
    };
  }
  return {
    services: async () => (await get('/watch/providers/movie', { watch_region: region })).results
      .sort((a, b) => (a.display_priorities?.[region] ?? 999) - (b.display_priorities?.[region] ?? 999)).map(p => ({ id: p.provider_id, name: p.provider_name })),
    regions: async () => (await get('/watch/providers/regions')).results.map(r => ({ code: r.iso_3166_1, name: r.english_name })),
    details(film) {
      const k = `${film.title}|${film.year}`;
      if (!cache.has(k)) cache.set(k, load(film).catch(e => { cache.delete(k); throw e; }));
      return cache.get(k);
    },
  };
}

// The offers for a film on the chosen services.
export function bestOffers(details, chosen, rentals = false) {
  if (!details) return [];
  const mine = new Set(chosen);
  return [...details.stream, ...(rentals ? details.rent : [])].filter(p => mine.has(p.id));
}
