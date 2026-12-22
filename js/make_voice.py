import numpy as np
import soundfile as sf
from kokoro import KPipeline

LINES = [
    'Attention passengers. Emergency services have been informed.',
    'Please remain calm. Stay inside the train.',
    'Please stay away from the doors.',
    'Check both ends of the carriage.',
    'Do not turn off your torch.',
    'Passengers are reminded not to look behind them.',
    'There is someone in your compartment.',
]

pipe = KPipeline(lang_code='b')   # 'b' = British English, needed for the bm_ voices

for i, text in enumerate(LINES):
    chunks = []
    for _, _, audio in pipe(text, voice='bf_emma', speed=0.75):
        chunks.append(audio.numpy() if hasattr(audio, 'numpy') else audio)
    sf.write(f'ann{i}.wav', np.concatenate(chunks), 24000)
    print('made', f'ann{i}.wav')
    whisper = KPipeline(lang_code='a')
chunks = [audio.numpy() for _, _, audio in whisper(LINES[-1], voice='af_nicole', speed=0.8)]
sf.write('ann6.wav', np.concatenate(chunks), 24000)
print('made whisper ann6.wav')
