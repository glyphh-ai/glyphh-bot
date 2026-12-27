"""One offline utterance per invocation. Only text or audio crosses stdin/stdout."""
import sys
from pathlib import Path


def synthesize(library, voice, rate, pitch, pitch_range):
    import ctypes as c
    import io
    import wave

    engine = c.CDLL(library)
    # AUDIO_OUTPUT_SYNCHRONOUS keeps all sample callbacks on the calling thread.
    hz = engine.espeak_Initialize(2, 0, bytes(Path(library).parent), 0x8000)
    if hz <= 0 or engine.espeak_SetVoiceByName(voice.encode()) != 0:
        raise RuntimeError(f"Cannot load eSpeak NG voice {voice} or its data folder")
    if any(engine.espeak_SetParameter(param, int(value), 0) for param, value in ((1, rate), (3, pitch), (4, pitch_range))):
        raise RuntimeError("Invalid eSpeak NG settings")
    pcm = bytearray()

    @c.CFUNCTYPE(c.c_int, c.c_void_p, c.c_int, c.c_void_p)
    def collect(samples, count, events):
        if samples and count > 0:
            pcm.extend(c.string_at(samples, count * 2))
        return 0

    engine.espeak_SetSynthCallback(collect)
    text = sys.stdin.buffer.read()
    # UTF-8 plain text without an added end pause. Do not parse SSML.
    if engine.espeak_Synth(text, c.c_size_t(len(text) + 1), 0, 1, 0, 0x1, None, None) or not pcm:
        raise RuntimeError("eSpeak NG returned no audio")
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setparams((1, 2, hz, 0, "NONE", ""))
        wav.writeframes(pcm)
    sys.stdout.buffer.write(out.getvalue())


def transcribe(model_path, language):
    import numpy as np
    import onnxruntime
    onnxruntime.disable_telemetry_events()
    from faster_whisper import WhisperModel

    # A local directory and local_files_only prevent model downloads.
    folder = Path(model_path)
    for name in ("model.bin", "config.json", "tokenizer.json"):
        if not (folder / name).is_file():
            raise RuntimeError(f"Whisper model is missing {name}")
    model = WhisperModel(str(folder), device="cpu", compute_type="int8", local_files_only=True)
    pcm = np.frombuffer(sys.stdin.buffer.read(), dtype="<f4")
    segments, _ = model.transcribe(pcm, language=language or None, beam_size=3,
                                   condition_on_previous_text=False, vad_filter=True)
    print(" ".join(s.text.strip() for s in segments).strip())


if __name__ == "__main__":
    if sys.argv[1] == "tts":
        synthesize(*sys.argv[2:])
    elif sys.argv[1] == "stt":
        transcribe(*sys.argv[2:])
