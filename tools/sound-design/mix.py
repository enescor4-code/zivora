"""İsteğe bağlı, yerel WAV miksajı. Efekt kapalıyken hiçbir dosyaya dokunmaz."""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import re
import sys

from openverse import candidate, plain

RATE = 48000
EARSHOT = "7a7f7c5c70d4a763a1eca4b3666af7c77e313f97"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check_rights(cue, digest):
    kind = cue.get("kind")
    require(cue.get("verified") is True and cue.get("sha256") == digest,
            "Dosya özeti veya kullanım izni doğrulanmadı.")
    if kind in ("own", "earshot"):
        require(plain(cue.get("origin")) and not ({"source", "review"} & cue.keys()),
                "Özgün efekt için kaynak veya üretim tarifi gerekli.")
        if kind == "earshot":
            require(cue.get("commit") == EARSHOT, "Earshot sürümü doğrulanmalı.")
            return {"origin": cue["origin"], "commit": EARSHOT}
        return {"origin": cue["origin"]}
    source, review = cue.get("source"), cue.get("review")
    require(kind == "openverse" and isinstance(source, dict) and isinstance(review, dict)
            and isinstance(source.get("license"), str)
            and candidate(source, source["license"]) == source, "Geçersiz Freesound adayı.")
    require(review.get("page") == source["foreign_landing_url"]
            and review.get("creator") == source["creator"] and review.get("title") == source["title"]
            and review.get("licenseUrl") == source["license_url"]
            and review.get("isSfx") is True and review.get("conflictFree") is True
            and plain(review.get("changes")), "Özgün sayfa, haklar ve değişiklikler doğrulanmalı.")
    record = {"source": source, "changes": review["changes"], "upstreamVerified": True}
    if source["license"] == "by":
        require(review.get("acceptCredit") is True, "CC BY için açık atıf onayı gerekli.")
        record["credit"] = (f'“{source["title"]}” — {source["creator"]} (Freesound) '
                            f'{source["foreign_landing_url"]} · CC BY {source["license_version"]} '
                            f'{source["license_url"]} · {review["changes"]} · Zamanlama ve miks uygulandı.')
    return record


def start_sample(cue, fps):
    require(("frame" in cue) != ("seconds" in cue), "Yalnız frame veya seconds verin.")
    if "frame" in cue:
        frame = cue["frame"]
        require(type(frame) is int and 0 <= frame < fps * 120, "Kare geçersiz.")
        return round(frame * RATE / fps)
    seconds = cue["seconds"]
    require(type(seconds) in (int, float) and 0 <= seconds < 120, "Zaman geçersiz.")
    return round(seconds * RATE)


def mix(folder, plan_name=None):
    if plan_name is None:
        return None
    import numpy as np
    import soundfile as sf
    import soxr

    require(not str(folder).replace("\\", "/").startswith("//"), "Yerel çalışma klasörü gerekli.")
    root = Path(folder).resolve(strict=True)
    require(root.is_dir() and not root.is_relative_to(Path(__file__).resolve().parents[2]),
            "Depo dışında bir iş klasörü kullanın.")

    def read(name, suffix, limit):
        require(isinstance(name, str) and re.fullmatch(r"[\w -][\w .-]*" + re.escape(suffix), name, re.I)
                and not re.match(r"^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)", name, re.I), "Yalnız yerel dosya adı kullanın.")
        path = root / name
        require(not path.is_symlink() and path.resolve(strict=True).parent == root and path.is_file()
                and path.stat().st_nlink == 1 and path.stat().st_size <= limit, "Geçersiz dosya veya boyut.")
        return path.read_bytes()

    def audio(name, max_seconds):
        data = read(name, ".wav", 96_000_000)
        require(data[:4] == b"RIFF" and data[8:12] == b"WAVE", "WAV gerekli.")
        with sf.SoundFile(io.BytesIO(data)) as f:
            require(f.subtype in ("PCM_16", "PCM_24", "PCM_32", "FLOAT") and f.channels in (1, 2)
                    and 8000 <= f.samplerate <= 96000 and 0 < len(f) <= max_seconds * f.samplerate,
                    "WAV biçimi veya süresi geçersiz.")
            y = f.read(dtype="float32", always_2d=True)
            if f.samplerate != RATE:
                y = soxr.resample(y, f.samplerate, RATE)
        require(np.isfinite(y).all(), "WAV içinde geçersiz örnek.")
        return y, hashlib.sha256(data).hexdigest()

    def unique(pairs):
        obj = dict(pairs)
        require(len(obj) == len(pairs), "Yinelenen JSON alanı.")
        return obj

    plan = json.loads(read(plan_name, ".json", 128_000).decode("utf-8-sig"), object_pairs_hook=unique)
    require(isinstance(plan, dict) and set(plan) == {"fps", "narration", "music", "cues"},
            "Planda fps, narration, music ve cues gerekli.")
    fps, cues = plan["fps"], plan["cues"]
    require(type(fps) is int and 1 <= fps <= 120 and isinstance(cues, list)
            and 1 <= len(cues) <= 32, "FPS veya efekt sayısı geçersiz.")
    voice, vh = audio(plan["narration"], 120)
    music, mh = audio(plan["music"], 120)
    require(vh != mh and len(voice) == len(music) and not np.all(voice == music),
            "Aynı süreli iki ayrı kanal gerekli.")
    track = np.zeros((len(voice), 2), dtype="float32")
    records = []
    for cue in cues:
        require(isinstance(cue, dict) and set(cue) <= {"kind", "file", "frame", "seconds", "gainDb",
                "sha256", "verified", "origin", "source", "review", "commit"}, "Efekt alanlarını kontrol edin.")
        start, gain = start_sample(cue, fps), cue.get("gainDb", -12)
        require(type(gain) in (float, int) and -60 <= gain <= 0, "gainDb -60 ile 0 arasında olmalı.")
        effect, digest = audio(cue.get("file"), 15)
        require(digest not in (vh, mh) and start + len(effect) <= len(track) and np.any(effect),
                "Efekt sessiz, kanal ile aynı veya sürenin dışında.")
        provenance = check_rights(cue, digest)
        track[start:start + len(effect)] += effect * math.pow(10, gain / 20)
        timing = {key: cue[key] for key in ("frame", "seconds") if key in cue}
        records.append(dict(kind=cue["kind"], file=cue["file"], sha256=digest, startSample=start, **timing,
                            samples=len(effect), gainDb=gain, **provenance))
    master = voice + music + track
    require(np.max(np.abs(track)) >= 2**-23 and np.max(np.abs(track)) < 1
            and np.max(np.abs(master)) < 1,
            "Efekt kanalı sessiz veya ses taşması var. Giriş seviyelerini kontrol edin.")
    report = dict(rate=RATE, samples=len(track), fps=fps, narrationSha256=vh, musicSha256=mh,
                  cues=records, credits=list(dict.fromkeys(c["credit"] for c in records if "credit" in c)))
    out = root / "sfx-output"
    out.mkdir()  # Var olan çalışmayı asla yenileme.
    for name, signal in [("sfx.wav", track), ("mix.wav", master)]:
        with (out / name).open("xb") as file:
            sf.write(file, signal, RATE, format="WAV", subtype="PCM_24")
    with (out / "report.json").open("x", encoding="utf-8") as file:
        json.dump(report, file, ensure_ascii=False, indent=2)
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder")
    parser.add_argument("--sfx", metavar="PLAN.json")
    args = parser.parse_args()
    try:
        print(mix(args.folder, args.sfx) or "Efekt kapalı. Mevcut miks korundu.")
    except (OSError, ValueError, RuntimeError) as exc:
        sys.exit(str(exc))
