"""Records the show's lines with Chatterbox, an open-source expressive voice model, checking every take by listening back.
Usage: python server/record-leftovers.py LINES.json OUT_DIR MODEL_DIR LISTENER_DIR [SHARD/SHARDS]
Needs ffmpeg, chatterbox-tts, faster-whisper. The starting voices in leftovers-voices/ are synthetic: nobody's real voice is copied."""
import json, re, subprocess, sys, tempfile, unicodedata
from difflib import SequenceMatcher
from pathlib import Path

HERE = Path(__file__).resolve().parent
CAST = {  # how each dog performs, then the pitch finish
    'lead': (dict(exaggeration=.7, cfg_weight=.45, temperature=.75), 'rubberband=pitch=1.2:formant=preserved'),
    'pal': (dict(exaggeration=.95, cfg_weight=.35, temperature=.8), 'rubberband=pitch=0.93:formant=shifted'),
}
GOOD, POOR, TAKES = .93, .7, 4
plain = lambda s: unicodedata.normalize('NFD', s.replace('’', "'")).encode('ascii', 'ignore').decode()
NAMES = dict(l.split('=', 1) for l in (HERE / 'leftovers-names.txt').read_text().splitlines() if '=' in l and not l.startswith('#'))
FIND = re.compile(r"(?<![\w'])(" + '|'.join(re.escape(n) for n in sorted(NAMES, key=len, reverse=True)) + r")(?![\w-])(?!'(?!s\b)\w)")

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split()
def number(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('-' + ONES[n % 10] if n % 10 else '')
    if n < 1000 or 1100 <= n < 2000 or 2010 <= n < 2100: # as people say scores and years: one fifteen, nineteen seventy
        rest = n % 100
        return number(n // 100) + ' ' + ('hundred' if not rest else 'oh ' + ONES[rest] if rest < 10 else number(rest))
    return ' '.join(number(int(d)) for d in str(n)) if n >= 10000 else f'{number(n // 1000)} thousand' + (f' {number(n % 1000)}' if n % 1000 else '')

def words(text):
    text = re.sub(r'\bGo{3,}d\b', 'Good', plain(text))
    text = re.sub(r'(?<=\d),(?=\d{3})', '', text)
    return re.sub(r'\d+', lambda m: number(int(m[0])), text)

# Sounds to spelling, so the voice model can read a name it doesn't know.
SPELL = [('juː', 'yoo'), ('tʃ', 'ch'), ('dʒ', 'j'), ('eɪ', 'ay'), ('aɪ', 'eye'), ('aʊ', 'ow'), ('oʊ', 'oh'), ('ɔɪ', 'oy'), ('ɑːɹ', 'ar'), ('ɔːɹ', 'or'),
         ('ɛɹ', 'air'), ('iː', 'ee'), ('uː', 'oo'), ('ɑː', 'ah'), ('ɔː', 'aw'), ('ɜː', 'ur'), ('ɚ', 'er'), ('ʃ', 'sh'), ('ʒ', 'zh'), ('θ', 'th'), ('ð', 'th'),
         ('ŋ', 'ng'), ('ɹ', 'r'), ('ɡ', 'g'), ('j', 'y'), ('ɛ', 'e'), ('æ', 'a'), ('ʌ', 'u'), ('ə', 'uh'), ('ɪ', 'i'), ('ʊ', 'u'), ('i', 'ee'), ('ɐ', 'uh')]
def spell(ipa):
    out, i, s = '', 0, re.sub('[ˈˌ]', '', ipa)
    while i < len(s):
        for a, b in SPELL:
            if s.startswith(a, i): out += b; i += len(a); break
        else: out += s[i]; i += 1
    return ' '.join(w.capitalize() for w in out.split())
SAID = dict(l.split('=', 1) for l in (HERE / 'leftovers-spelling.txt').read_text().splitlines() if '=' in l and not l.startswith('#'))

def script(text, take):
    """What the voice reads. Each new take writes the names another way: as one word, as usual, then in-pieces."""
    def name(m):
        s = SAID.get(m[0]) or spell(NAMES[m[0]])
        if NAMES[m[0]] and m[0] in ('Jr.', 'Sr.', 'II', 'III', 'IV'): return s
        return [' '.join(w[0] + w[1:].replace('-', '').lower() for w in s.split()), m[0], s, m[0]][take % 4]
    return words(FIND.sub(name, plain(text)))

def closest(name, line):
    """How well the best-matching stretch of the line fits one name's sounds."""
    n = len(name)
    return max((SequenceMatcher(None, name, line[i:i + w], autojunk=False).ratio() for w in (n - 1, n, n + 1) for i in range(max(1, len(line) - w + 1))), default=0)

def heard(text):
    """Tidies what the listener wrote: 1-15-1-06 is one fifteen, one oh six."""
    text = re.sub(r'(\d)[-:.](?=\d)', r'\1 ', plain(text))
    text = re.sub(r'\b0(\d)\b', lambda m: 'oh ' + ONES[int(m[1])], text)
    return words(text)

def main():
    lines_file, out, model_dir, listener_dir = map(Path, sys.argv[1:5])
    k, n = map(int, (sys.argv[5] if len(sys.argv) > 5 else '0/1').split('/'))
    import numpy as np, soundfile as sf, torch
    from chatterbox.tts import ChatterboxTTS
    from faster_whisper import WhisperModel
    from phonemizer.backend import EspeakBackend
    from espeakng_loader import get_library_path, get_data_path
    from phonemizer.backend.espeak.wrapper import EspeakWrapper
    EspeakWrapper.set_library(get_library_path()); EspeakWrapper.set_data_path(get_data_path())
    espeak = EspeakBackend('en-us', with_stress=False)
    def sounds(text, names):
        """The line as bare sounds, for comparing what was meant with what was heard."""
        parts = FIND.split(text) if names else [text]
        s = ' '.join(NAMES[p] if i % 2 else (espeak.phonemize([p])[0] if re.search(r'\w', p) else '') for i, p in enumerate(parts))
        s = re.sub(r"[^\w]|[ˈˌː]", '', s)
        for a, b in [('ɚ', 'əɹ'), ('ɾ', 't'), ('ɐ', 'ə'), ('ᵻ', 'ɪ'), ('ɔ', 'ɑ'), ('ʌ', 'ə'), ('ɜɹ', 'əɹ'), ('ɜ', 'əɹ')]: s = s.replace(a, b)
        return s

    voice = ChatterboxTTS.from_local(model_dir, 'cpu')
    listener = WhisperModel(str(listener_dir), device='cpu', compute_type='int8')
    out.mkdir(parents=True, exist_ok=True)

    def finish(wav, who, path):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(voice.sr), '-ac', '1', '-i', '-', '-af',
                        CAST[who][1] + ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,'
                        'loudnorm=I=-16:TP=-1.5,apad=pad_dur=0.12', '-ar', '24000', '-b:a', '64k', str(path)], input=wav.astype('float32').tobytes(), check=True)
    def listen(wav):
        with tempfile.NamedTemporaryFile(suffix='.wav') as f:
            sf.write(f.name, wav, voice.sr)
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f.name, '-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        return ' '.join(s.text.strip() for s in listener.transcribe(np.frombuffer(raw, 'float32'), language='en', beam_size=3)[0])

    todo = [l for l in json.loads(lines_file.read_text())][k::n]
    scores = {}
    for line in todo:
        want, best = sounds(words(line['text']), True), (-1, None, '')
        named = [sounds(n, True) for n in {*FIND.findall(plain(line['text'])), *(w for p in line.get('names', []) for w in plain(p).split())} - {'Bluey', 'Darla', 'II', 'III', 'IV'}]
        for take in range(TAKES):
            torch.manual_seed(5 + take)
            wav = voice.generate(script(line['text'], take), audio_prompt_path=str(HERE / f"leftovers-voices/{line['who']}.flac"), **CAST[line['who']][0]).squeeze().numpy()
            got = listen(wav)
            score = max(SequenceMatcher(None, want, sounds(heard(got), names), autojunk=False).ratio() for names in (True, False))
            said = min((max(closest(n, sounds(heard(got), names)) for names in (True, False)) for n in named), default=1)
            if said < .75: score -= .05 + (.75 - said) / 2 # one wrong name matters more than its few sounds
            if score > best[0]: best = (score, wav, got)
            if score >= GOOD and said >= .75: break
        scores[line['id']] = best[0]
        note = '' if best[0] >= GOOD else '  CHECK' if best[0] >= POOR else '  LEFT OUT'
        print(f"{best[0]:.2f} take {take + 1} | {line['text']} | {best[2]}{note}", flush=True)
        if best[0] >= POOR: finish(best[1], line['who'], out / f"{line['id']}.mp3") # a garbled line plays as a caption instead
    print(sum(s >= GOOD for s in scores.values()), 'of', len(todo), 'lines clear')

if __name__ == '__main__': main()
