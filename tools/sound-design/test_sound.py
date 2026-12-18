import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
import soundfile as sf

from mix import EARSHOT, mix, RATE
from openverse import candidate, search, TERMS


def item(code="cc0"):
    version = "1.0" if code == "cc0" else "4.0"
    return dict(id="a1111111-b222-4333-8444-555555555555", provider="freesound", source="freesound",
                creator="Fixture", title="Click", license=code, license_version=version,
                license_url=TERMS[code][version], foreign_landing_url="https://freesound.org/people/Fixture/sounds/123/")


class Lookup(unittest.TestCase):
    @patch("openverse.HTTPSConnection")
    def test_anonymous_page(self, connection):
        client = connection.return_value
        response = client.getresponse.return_value
        response.status = 200
        response.headers.get_content_type.return_value = "application/json"
        response.read.return_value = json.dumps({"results": [dict(item(), url="unused"), item("by")]}).encode()
        self.assertEqual(search("click"), [item()])
        self.assertEqual(client.request.call_args.args, ("GET", "/v1/audio/?q=click&source=freesound&license=cc0&page_size=3"))
        self.assertEqual(search("click", True), [item("by")])
        self.assertEqual(client.request.call_count, 2)

    @patch("openverse.HTTPSConnection")
    def test_quota_no_retry(self, connection):
        client = connection.return_value
        client.getresponse.return_value.status = 429
        with self.assertRaisesRegex(ValueError, "429"):
            search("click")
        with self.assertRaises(ValueError):
            search("private text")
        client.request.assert_called_once()

    def test_conflicts(self):
        for bad in (dict(license="by-nc"), dict(license_url=TERMS["by"]["4.0"]), dict(license_version=None),
                    dict(attribution="CC BY 4.0 " + TERMS["cc0"]["1.0"]), dict(creator="unknown"),
                    dict(provider="jamendo"), dict(source="wikimedia_audio"), dict(category="music"),
                    dict(foreign_landing_url="https://freesound.org.example/people/Test/sounds/123"),
                    dict(restrictions="NC"), dict(title="Non-commercial"), dict(description="All rights reserved"),
                    dict(genres=["rock"]), dict(attribution=None)):
            with self.subTest(bad=bad):
                self.assertIsNone(candidate({**item(), **bad}, "cc0"))


class Mixer(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        sf.write(self.root / "n.wav", np.full(RATE // 2, 0.125), RATE // 2)
        sf.write(self.root / "m.wav", np.tile([0.0625, -0.0625], (RATE, 1)), RATE)
        sf.write(self.root / "tap.wav", np.full(480, 0.25), RATE, subtype="PCM_24")
        digest = hashlib.sha256((self.root / "tap.wav").read_bytes()).hexdigest()
        self.cue = dict(file="tap.wav", frame=6, gainDb=0, kind="own", verified=True,
                        sha256=digest, origin="Sentetik test darbesi")
        self.plan = dict(narration="n.wav", music="m.wav", fps=24, cues=[self.cue])

    def run_mix(self):
        (self.root / "plan.json").write_text(json.dumps(self.plan), encoding="utf-8")
        return mix(self.root, "plan.json")

    def test_off_and_timing(self):
        snapshot = {p: p.read_bytes() for p in self.root.iterdir()}
        self.assertIsNone(mix(self.root))
        self.assertEqual(snapshot, {p: p.read_bytes() for p in self.root.iterdir()})
        self.plan["cues"].append(dict(self.cue, seconds=0.5, kind="earshot", commit=EARSHOT))
        del self.plan["cues"][1]["frame"]
        out = self.run_mix()
        track, rate = sf.read(out / "sfx.wav")
        self.assertEqual((track.shape, rate), ((RATE, 2), RATE))
        expected = np.zeros_like(track)
        expected[12000:12480] = expected[24000:24480] = 0.25
        np.testing.assert_array_equal(track, expected)
        master = sf.read(out / "mix.wav")[0]
        np.testing.assert_allclose(master[12000], [0.4375, 0.3125], atol=1e-6)
        self.assertEqual(snapshot, {p: p.read_bytes() for p in snapshot})
        with self.assertRaises(FileExistsError):
            self.run_mix()

    def test_replaced_file_and_ambiguous_json(self):
        sf.write(self.root / "tap.wav", np.full(200, 0.1), RATE)
        with self.assertRaisesRegex(ValueError, "özeti"):
            self.run_mix()
        (self.root / "plan.json").write_text('{"fps":24,"fps":30}', encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "JSON"):
            mix(self.root, "plan.json")
        self.assertFalse((self.root / "sfx-output").exists())

    def test_invalid_cues(self):
        for bad in (dict(frame=-1), dict(frame=24), dict(seconds=0.1), dict(gainDb=1),
                    dict(sha256="0" * 64), dict(verified=False), dict(file="../n.wav"),
                    dict(file="https://example.org/test.wav"), dict(kind="unknown"), dict(kind="earshot", commit="wrong")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.plan["cues"] = [{**self.cue, **bad}]
                self.run_mix()
        self.assertFalse((self.root / "sfx-output").exists())

    def test_no_clipping_or_duplicate_stems(self):
        self.plan["cues"] *= 4
        with self.assertRaisesRegex(ValueError, "taşması"):
            self.run_mix()
        self.plan["music"] = "n.wav"
        with self.assertRaisesRegex(ValueError, "ayrı"):
            self.run_mix()

    def review(self, code):
        src = item(code)
        del self.cue["origin"]
        self.cue.update(kind="openverse", source=src, review=dict(
            page=src["foreign_landing_url"], title=src["title"], creator=src["creator"], licenseUrl=src["license_url"],
            conflictFree=True, isSfx=True, changes="Başı kesildi"))

    def test_by_requires_credit(self):
        self.review("by")
        with self.assertRaisesRegex(ValueError, "atıf"):
            self.run_mix()
        self.cue["review"]["acceptCredit"] = True
        report = json.loads((self.run_mix() / "report.json").read_text(encoding="utf-8"))
        for part in ("Fixture", "Click", "CC BY 4.0", item("by")["license_url"],
                     item()["foreign_landing_url"], "Başı kesildi"):
            self.assertIn(part, report["credits"][0])

    def test_cc0_still_needs_review(self):
        self.review("cc0")
        self.cue["review"]["isSfx"] = False
        with self.assertRaises(ValueError):
            self.run_mix()
        self.cue["review"]["isSfx"] = True
        self.cue["review"]["licenseUrl"] = TERMS["by"]["4.0"]
        with self.assertRaises(ValueError):
            self.run_mix()
        self.cue["review"]["licenseUrl"] = TERMS["cc0"]["1.0"]
        report = json.loads((self.run_mix() / "report.json").read_text(encoding="utf-8"))
        self.assertEqual(report["credits"], [])
        self.assertEqual(report["cues"][0]["source"], item())


if __name__ == "__main__":
    unittest.main()
