"""Looks on Openverse for free photos of Chef Shelf recipes that still have a drawing.

  python3 server/find-photos.py search OUT     search until today's limit is used up, save small pictures and a numbered sheet to OUT
  python3 server/find-photos.py add OUT id=n   use picture n for that recipe (look at it first)

Without an account Openverse allows about 10 searches a day, shared, so each search covers a few dishes. photo-search.json
remembers what has been searched. When every dish has had a turn it says so and does nothing more.
"""
import io, json, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP, STATE = ROOT / 'app/chef-shelf', ROOT / 'server/photo-search.json'
UA = {'User-Agent': 'ChefShelfPhotos/1.0 (https://anth2622.github.io/claude/chef-shelf/)'}
WORDS = {  # what people call the dish, when that isn't the recipe's title
    'halal-cart-chicken': 'halal chicken rice', 'beef-oyster-sauce': 'beef oyster sauce', 'cantonese-steamed-fish': 'chinese steamed fish',
    'chinese-almond-cookies': 'almond cookies', 'dry-fried-green-beans': 'sichuan green beans', 'forty-clove-chicken': '40 clove chicken',
    'collard-greens': 'collard greens', 'barbecue-shrimp': 'new orleans shrimp', 'kefta-tagine': 'kefta tagine', 'sunday-gravy': 'sunday gravy',
    'stuffed-shells': 'stuffed shells', 'beef-braciole': 'braciole', 'linguine-red-clam-sauce': 'linguine clams', 'antipasto-salad': 'antipasto salad',
    'ricotta-cookies': 'ricotta cookies', 'spinach-ricotta-ravioli': 'spinach ravioli', 'broccoli-rabe-garlic': 'broccoli rabe',
    'brasato-al-barolo': 'brasato', 'coffee-granita': 'coffee granita', 'oven-beef-brisket': 'beef brisket onions', 'beef-enchilada-casserole': 'enchilada casserole',
    'hot-roast-beef-sandwiches': 'hot roast beef sandwich', 'corn-chip-chili-pie': 'frito pie', 'king-ranch-chicken': 'king ranch chicken',
    'southern-smothered-chicken': 'smothered chicken', 'chicken-rice-casserole': 'chicken rice casserole', 'ham-cheese-sliders': 'ham cheese sliders',
    'chicken-etouffee': 'chicken etouffee', 'loaded-baked-potato-soup': 'potato soup bacon', 'scalloped-potatoes': 'scalloped potatoes',
    'sweet-potato-casserole': 'sweet potato casserole pecan', 'honey-glazed-carrots': 'glazed carrots', 'southern-green-beans': 'green beans bacon',
    'skillet-creamed-corn': 'creamed corn', 'haricots-verts-amandine': 'green beans almondine', 'squash-casserole': 'squash casserole',
    'pepper-steak': 'pepper steak', 'vegetable-sambar': 'sambar', 'spiral-burek': 'burek', 'jamaican-oxtail': 'jamaican oxtail', 'zucchini-bread': 'zucchini bread',
}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()


def without_photos():
    js = (f"const {{RECIPES}}=await import('{APP}/library.js');const {{PHOTOS}}=await import('{APP}/photos.js');"
          "console.log(JSON.stringify(RECIPES.filter(r=>!PHOTOS[r.id]).map(r=>[r.id,r.title])))")
    return dict(json.loads(subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, check=True).stdout))


def phrase(words):
    parts = words.split()
    return f'"{words}"' if len(parts) == 2 else words if len(parts) == 1 else '(' + ' + '.join(parts) + ')'


def search(out):
    from PIL import Image, ImageDraw, ImageOps
    out.mkdir(parents=True, exist_ok=True)
    state = json.loads(STATE.read_text()) if STATE.exists() else {'searched': []}
    missing = without_photos()
    todo = [i for i in missing if i not in state['searched']]
    found = json.loads((out / 'found.json').read_text()) if (out / 'found.json').exists() else []
    while todo:
        ids, todo = todo[:4], todo[4:]
        q = '|'.join(phrase(WORDS.get(i, re.sub(r'[^\w\s-]', '', missing[i]).lower())) for i in ids)
        try:
            page = json.loads(get('https://api.openverse.org/v1/images/?' + urllib.parse.urlencode(
                {'q': q, 'page_size': 20, 'license_type': 'commercial,modification', 'source': 'flickr'})))
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            print('Limit reached. Try again in', round(int(e.headers.get('retry-after') or 0) / 3600, 1), 'hours.')
            todo = ids + todo
            break
        for r in page['results']:
            try:
                Image.open(io.BytesIO(get(r['url']))).convert('RGB').save(out / f'{len(found)}.jpg', quality=92)
            except (OSError, urllib.error.URLError):
                continue
            found.append({k: r.get(k) for k in ('title', 'creator', 'license', 'license_version', 'license_url', 'foreign_landing_url')} | {'for': ids})
            time.sleep(1)
        state['searched'] += ids
        (out / 'found.json').write_text(json.dumps(found))
        STATE.write_text(json.dumps(state, indent=1) + '\n')
        print(len(page['results']), 'for', ', '.join(ids))
        time.sleep(3)
    print(len(missing), 'recipes have a drawing;', len(todo), 'of them still to search.', '' if todo else 'EVERY DISH SEARCHED')
    for s in range(0, len(found), 24):
        sheet = Image.new('RGB', (1500, 800), 'white')
        for n, r in enumerate(found[s:s + 24]):
            at = (n % 6 * 250, n // 6 * 200)
            sheet.paste(ImageOps.fit(Image.open(out / f'{s + n}.jpg'), (246, 175)), (at[0], at[1] + 20))
            ImageDraw.Draw(sheet).text((at[0] + 3, at[1] + 4), f"{s + n} {(r['title'] or '')[:34]}".encode('latin-1', 'replace').decode('latin-1'), fill='black')
        sheet.save(out / f'sheet{s // 24 + 1}.png')
    print(len(found), 'pictures in', out)


def add(out, picks):
    from PIL import Image, ImageOps
    found, js = json.loads((out / 'found.json').read_text()), (APP / 'photos.js').read_text()
    for pick in picks:
        i, n = pick.split('=')
        r = found[int(n)]
        assert i in without_photos(), i + ' already has a photo, or is not a recipe'
        code = r['license'].lower()
        assert code in ('by', 'by-sa', 'cc0', 'pdm'), code
        licence = {'cc0': 'CC0', 'pdm': 'Public domain'}.get(code) or f"CC {code.upper()} {r['license_version']}"
        ImageOps.fit(Image.open(out / f'{n}.jpg'), (640, 453), Image.LANCZOS).save(APP / f'photos/{i}.webp', quality=72, method=6)
        row = [r['title'] or 'Untitled', r['creator'] or 'Unknown author', licence, r['license_url'] or '', r['foreign_landing_url']]
        js = js.rstrip().removesuffix('};') + f'  {json.dumps(i)}: {json.dumps(row, ensure_ascii=False)},\n}};\n'
        (APP / 'photos.js').write_text(js)
        print('added', i)


if __name__ == '__main__':
    search(Path(sys.argv[2])) if sys.argv[1] == 'search' else add(Path(sys.argv[2]), sys.argv[3:])
