"""Records the show's lines with Kokoro, an open-source voice model.
Usage: python server/record-leftovers.py MODEL.onnx VOICES.bin   (needs ffmpeg, pip install kokoro-onnx soundfile)"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from kokoro_onnx import Kokoro

APP = Path(__file__).resolve().parent.parent / 'app/leftovers'
# voice, speaking speed, pitch: the lead is quick and bright, the pal is slow and deep
CAST = {'lead': ('am_puck', 1.0, 1.13), 'pal': ('am_onyx', 1.02, 0.88)}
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
        samples, rate = kokoro.create(line['text'].replace('Goooood', 'Good'), voice=voice, speed=speed, lang='en-us')
        jobs.append(pool.submit(save, line, samples, rate, pitch))
    for job in jobs: job.result()
print(len(lines), 'lines recorded')
