"""Records Bluey's lines with Kokoro, a small open-source voice model. Darla's are in record-leftovers.py.
Usage: python server/record-bluey.py LINES.json OUT_DIR MODEL.onnx VOICES.bin   (needs ffmpeg, pip install kokoro-onnx)"""
import importlib, json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
shared = importlib.import_module('record-leftovers')
VOICE, SPEED, PITCH = 'am_puck', 1.0, 1.13 # a little higher and quicker than the model's own voice

def sounds(text, phonemize):
    """The line as phonemes, with names said the way leftovers-names.txt gives them."""
    def speak(part):
        if not re.search(r'\w', part): return part
        return re.match(r'\s*', part)[0] + phonemize(part.strip()) + re.search(r'\s*$', part)[0]
    out = ''
    for i, part in enumerate(shared.FIND.split(shared.plain(text))):
        if i % 2: out += shared.NAMES[part]
        elif part.startswith("'s"): out += 'z' + speak(shared.words(part[2:]))
        else: out += speak(shared.words(part))
    return re.sub(r'\s+([,.!?])', r'\1', re.sub(r' +', ' ', out)).strip()

def main():
    from kokoro_onnx import Kokoro
    from kokoro_onnx.tokenizer import Tokenizer
    lines_file, out, model, voices = sys.argv[1:5]
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    kokoro, tokenizer = Kokoro(model, voices), Tokenizer()
    def save(line, samples, rate):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-af',
                        f'asetrate={int(rate * PITCH)},aresample=24000,loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-b:a', '64k',
                        str(out / f"{line['id']}.mp3")], input=samples.astype('float32').tobytes(), check=True)
    lines = [l for l in json.loads(Path(lines_file).read_text()) if l['who'] == 'lead']
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(save, line, *kokoro.create(sounds(line['text'], lambda t: tokenizer.phonemize(t, 'en-us')), voice=VOICE, speed=SPEED, is_phonemes=True)) for line in lines]
        for job in jobs: job.result()
    print(len(lines), 'Bluey lines recorded')

if __name__ == '__main__': main()
