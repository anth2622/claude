"""Records the show's lines with Kokoro, an open-source voice model.
Usage: python server/record-leftovers.py MODEL.onnx VOICES.bin   (needs ffmpeg, pip install kokoro-onnx soundfile)"""
import json, re, subprocess, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from kokoro_onnx import Kokoro
from kokoro_onnx.tokenizer import Tokenizer

HERE = Path(__file__).resolve().parent
APP = HERE.parent / 'app/leftovers'
# voice, speaking speed, pitch: the lead is quick and bright, the pal is slow and deep
CAST = {'lead': ('am_puck', 1.0, 1.13), 'pal': ('am_onyx', 1.02, 0.88)}
tokenizer = Tokenizer()
plain = lambda s: unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode()
NAMES = dict(l.split('=', 1) for l in (HERE / 'leftovers-names.txt').read_text().splitlines() if '=' in l and not l.startswith('#'))
FIND = re.compile(r"(?<![\w'])(" + '|'.join(re.escape(n) for n in sorted(NAMES, key=len, reverse=True)) + r")(?![\w-])(?!'(?!s\b)\w)")

def sounds(text):
    """The line as phonemes, with names from the guide said the right way."""
    parts = FIND.split(plain(text.replace('Goooood', 'Good')))
    out = ''
    for i, part in enumerate(parts):
        if i % 2: out += NAMES[part]
        elif part.startswith("'s"): out += 'z' + sounds_plain(part[2:])
        else: out += sounds_plain(part)
    return re.sub(r'\s+([,.!?])', r'\1', re.sub(r' +', ' ', out)).strip()

def sounds_plain(part):
    if not re.search(r'\w', part): return part
    lead, tail = re.match(r'\s*', part)[0], re.search(r'\s*$', part)[0]
    return lead + tokenizer.phonemize(part.strip(), 'en-us') + tail

def main():
    kokoro = Kokoro(sys.argv[1], sys.argv[2])
    out = APP / 'audio'
    out.mkdir(exist_ok=True)

    def save(line, samples, rate, pitch):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
                        '-af', f'asetrate={int(rate * pitch)},aresample=24000,loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-b:a', '56k',
                        str(out / f"{line['id']}.mp3")], input=samples.astype('float32').tobytes(), check=True)

    lines = json.loads((APP / 'lines.json').read_text())
    with ThreadPoolExecutor(2) as pool:
        jobs = []
        for line in lines:
            voice, speed, pitch = CAST[line['who']]
            samples, rate = kokoro.create(sounds(line['text']), voice=voice, speed=speed, is_phonemes=True)
            jobs.append(pool.submit(save, line, samples, rate, pitch))
        for job in jobs: job.result()
    print(len(lines), 'lines recorded')

if __name__ == '__main__': main()
