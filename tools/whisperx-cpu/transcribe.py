"""Tek anlatıcılı, kısa İngilizce PCM WAV için çevrimdışı CPU denemesi."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import wave

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LOCAL = ROOT / ".local"
MODEL = LOCAL / "tiny.en"


def prepare(runtime):
    if Path(sys.prefix).resolve() != (ROOT / ".venv").resolve():
        raise SystemExit("Bu çalışma alanındaki .venv gerekli.")
    pin = json.loads((HERE / "model.json").read_text())
    vad = ROOT / ".venv/Lib/site-packages/whisperx/assets/pytorch_model.bin"
    if not vad.is_file() or hashlib.sha256(vad.read_bytes()).hexdigest() != pin["vad_sha256"]:
        raise SystemExit("WhisperX konuşma algılama modeli eksik veya değişmiş.")
    for name, digest in pin["files"].items():
        path = MODEL / name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise SystemExit(f"Model eksik veya değişmiş: {name}")
    dlls = runtime.resolve() / "node_modules/@remotion/compositor-win32-x64-msvc"
    if not (dlls / "avcodec-61.dll").is_file():
        raise SystemExit("Yerel Remotion FFmpeg kitaplıkları bulunamadı.")
    for key in ("HF_TOKEN", "HUGGING_FACE_HUB_TOKEN", "PYANNOTEAI_API_KEY"):
        os.environ.pop(key, None)
    os.environ.update(
        HF_HUB_OFFLINE="1", HF_HUB_DISABLE_IMPLICIT_TOKEN="1", TRANSFORMERS_OFFLINE="1",
        HF_HUB_DISABLE_TELEMETRY="1", PYANNOTE_METRICS_ENABLED="0", OTEL_SDK_DISABLED="true",
        HF_HOME=str(LOCAL / "hf"), TORCH_HOME=str(LOCAL / "torch"),
        MPLCONFIGDIR=str(LOCAL / "mpl"), XDG_CACHE_HOME=str(LOCAL / "cache"),
        PATH=str(dlls) + os.pathsep + os.environ.get("PATH", ""),
    )
    # Python ağ denemelerini de reddet. İşletim sistemi güvenlik duvarı değildir.
    def offline(event, args):
        if event in {"socket.connect", "socket.getaddrinfo", "socket.sendto"}:
            raise PermissionError("Çevrimdışı çalışma")
    sys.addaudithook(offline)
    return os.add_dll_directory(str(dlls))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("runtime", type=Path)
    parser.add_argument("wav", type=Path)
    parser.add_argument("--sample", action="store_true", help="Sentetik cümleyi denetle")
    args = parser.parse_args()
    if args.wav.drive.startswith("\\\\") or not args.wav.is_file() or args.wav.resolve().drive.startswith("\\\\"):
        parser.error("Yerel bir WAV dosyası gerekli.")
    with wave.open(str(args.wav), "rb") as src:
        if src.getparams()[:3] != (1, 2, 16000) or not 0 < src.getnframes() <= 16000 * 60:
            parser.error("En çok 60 saniye, tek kanal, 16 bit, 16 kHz PCM WAV gerekli.")
        data = src.readframes(src.getnframes())
        if len(data) != 2 * src.getnframes():
            parser.error("WAV verisi eksik.")
    with prepare(args.runtime):
        import numpy as np
        import torch
        import whisperx
        from faster_whisper import WhisperModel
        from whisperx.vads.pyannote import Pyannote

        if torch.version.cuda is not None:
            raise RuntimeError("CPU sürümü gerekli.")
        torch.set_num_threads(2)
        audio = np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768
        pipeline = whisperx.load_model(str(MODEL), device="cpu", compute_type="int8",
                                       language="en", local_files_only=True, threads=2,
                                       vad_method="pyannote")
        if not isinstance(pipeline.model, WhisperModel) or not isinstance(pipeline.vad_model, Pyannote):
            raise RuntimeError("Beklenmeyen konuşma modeli veya algılayıcı.")
        result = pipeline.transcribe(audio, batch_size=1, language="en")
        segments = result["segments"]
        if not segments or not any(s["text"].strip() for s in segments):
            raise RuntimeError("Konuşma bulunamadı.")
        for s in segments:
            if "speaker" in s or not 0 <= s["start"] < s["end"] <= len(audio) / 16000 + 0.05:
                raise RuntimeError("Beklenmeyen konuşmacı etiketi veya segment sınırı.")
            print(f'{s["start"]:.3f} - {s["end"]:.3f}  {s["text"].strip()}')
        if args.sample:
            words = set(re.findall("[a-z]+", " ".join(s["text"] for s in segments).lower()))
            if not {"fox", "dog", "video", "test"} <= words:
                raise RuntimeError("Sentetik örnek beklenen sözcükleri içermiyor.")


if __name__ == "__main__":
    main()
