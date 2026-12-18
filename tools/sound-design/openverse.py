"""Video Skill Creator için tek sayfalık, anonim ses adayı araması."""
import argparse
import json
import re
import sys
from http.client import HTTPException, HTTPSConnection
from urllib.parse import urlencode

TERMS = {
    "cc0": {"1.0": "https://creativecommons.org/publicdomain/zero/1.0/"},
    "by": {v: f"https://creativecommons.org/licenses/by/{v}/" for v in ("3.0", "4.0")},
}
PAGE = re.compile(r"https://freesound\.org/people/[\w-][\w.-]*/sounds/[1-9]\d*/?")
WORDS = "whoosh click bell chime wind rain thunder footsteps door knock splash camera shutter pop impact tap transition".split()
LIMIT = 512 * 1024


def plain(s):
    return (isinstance(s, str) and 0 < len(s) <= 240 and s.isprintable()
            and s == s.strip() and not re.search(r"[<>@]|https?://|(?:token|key)=", s, re.I)
            and s.lower() not in ("unknown", "anonymous", "n/a", "?", "-"))


def candidate(row, wanted):
    """Aday ve miks sırasında aynı denetimi yap. Yalnız izin verilen alanları taşı."""
    if not isinstance(row, dict) or wanted not in TERMS:
        return None
    version = row.get("license_version")
    url = TERMS[wanted].get(version) if isinstance(version, str) else None
    page = row.get("foreign_landing_url")
    uid = row.get("id")
    if not (url and row.get("license") == wanted and row.get("license_url") == url
            and row.get("provider") == row.get("source") == "freesound"
            and isinstance(page, str) and PAGE.fullmatch(page)
            and isinstance(uid, str) and re.fullmatch(r"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}", uid)
            and plain(row.get("creator")) and plain(row.get("title"))
            and row.get("category") in (None, "", "sound_effect") and not row.get("genres")
            and not any(row.get(k) for k in ("mature", "restrictions", "editorial_only"))):
        return None
    notice = row.get("attribution", "")
    if not isinstance(notice, str):
        return None
    if re.search(r"non.?commercial|no.?deriv|share.?alike|all rights reserved|\b(?:NC|ND|SA)\b",
                 notice + " " + row["title"] + " " + str(row.get("description", "")), re.I):
        return None
    if notice and (url not in notice or any(link != url for link in
            re.findall(r"https?://creativecommons\.org/[\w./-]+/", notice))):
        return None
    if any(label.upper() != ("CC0" if wanted == "cc0" else "CC BY") or v != version
           for label, v in re.findall(r"\b(CC0|CC BY) (\d\.\d)", notice, re.I)):
        return None
    return {k: row[k] for k in ("id", "title", "creator", "source", "provider",
                                 "foreign_landing_url", "license", "license_version", "license_url")}


def search(word, by=False):
    if word not in WORDS:
        raise ValueError("Listeden genel bir ses adı seçin.")
    wanted = "by" if by else "cc0"
    params = urlencode(dict(q=word, source="freesound", license=wanted, page_size=3))
    conn = HTTPSConnection("api.openverse.org", timeout=15)
    try:
        conn.request("GET", "/v1/audio/?" + params, headers={
            "Accept": "application/json", "User-Agent": "Video-Skill-Creator/1.0"})
        response = conn.getresponse()
        if response.status != 200 or response.headers.get_content_type() != "application/json":
            raise ValueError(f"Openverse HTTP {response.status}. Yerel veya üretilmiş efekt kullanın.")
        data = response.read(LIMIT + 1)
        if len(data) > LIMIT:
            raise ValueError("Yanıt çok büyük.")
        body = json.loads(data)
        if not isinstance(body, dict) or not isinstance(body.get("results"), list):
            raise ValueError("Beklenmeyen Openverse yanıtı.")
        return [c for row in body["results"][:3] if (c := candidate(row, wanted))]
    finally:
        conn.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("word", choices=WORDS)
    parser.add_argument("--by", action="store_true", help="Ayrı CC BY araması. Atıf ve inceleme zorunlu.")
    args = parser.parse_args()
    try:
        print(json.dumps({"status": "candidate", "credit_required": args.by,
                          "results": search(args.word, args.by)}, indent=2))
    except (HTTPException, OSError, ValueError) as exc:
        sys.exit(str(exc))
