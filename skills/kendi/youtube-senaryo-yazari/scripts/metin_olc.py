#!/usr/bin/env python3
"""Senaryo / transkript ölçüm aracı (youtube-senaryo-yazari skill'i için).

Kullanım örnekleri:
  # Yazılan metni ölç, hedefe ve referanslarla örtüşmeye bak
  python metin_olc.py metin.txt --hedef 9000 --cpm 900 --referans ref1.txt ref2.txt

  # Referans transkriptin karakter/dakika değerini çıkar (konuşma süresi 10:42)
  python metin_olc.py ref1.txt --sure 10:42

  # JSON çıktı
  python metin_olc.py metin.txt --json

Yalnızca standart kütüphane kullanır.
"""
import argparse
import json
import re
import sys
from collections import Counter

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ETIKET_RE = re.compile(r"\[(?:music|müzik|applause|alkış|laughter|kahkaha|[^\]]{0,20})\]", re.I)
ZAMAN_RE = re.compile(r"^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d+)?\s*(?:-->.*)?$")
SRT_NO_RE = re.compile(r"^\s*\d+\s*$")
KELIME_RE = re.compile(r"[\w'’-]+", re.UNICODE)
CUMLE_RE = re.compile(r"[^.!?…]+(?:[.!?…]+|$)", re.UNICODE)


def oku(yol):
    with open(yol, encoding="utf-8-sig", errors="replace") as f:
        return f.read()


def temizle(metin):
    """SRT numaralarını, zaman damgalarını ve [Music] tipi etiketleri atar."""
    satirlar = []
    for s in metin.splitlines():
        if ZAMAN_RE.match(s) or SRT_NO_RE.match(s):
            continue
        s = ETIKET_RE.sub("", s).replace(">>", "").strip()
        satirlar.append(s)
    metin = "\n".join(satirlar)
    metin = re.sub(r"[ \t]+", " ", metin)
    metin = re.sub(r"\n{3,}", "\n\n", metin)
    return metin.strip()


def kucuk(s):
    return s.replace("İ", "i").replace("I", "ı").lower().replace("̇", "")


def kelimeler(s):
    return [kucuk(k) for k in KELIME_RE.findall(s)]


def cumleler(metin):
    duz = re.sub(r"\s+", " ", metin)
    return [c.strip() for c in CUMLE_RE.findall(duz) if KELIME_RE.search(c)]


def sure_dk(s):
    parca = [float(p) for p in s.split(":")]
    sn = 0.0
    for p in parca:
        sn = sn * 60 + p
    return sn / 60.0


def dk_sn(dk):
    toplam = int(round(dk * 60))
    return f"{toplam // 60}:{toplam % 60:02d}"


def ngramlar(kel, n):
    return {tuple(kel[i:i + n]) for i in range(len(kel) - n + 1)}


def ortak_diziler(metin_kel, ref_kel, n):
    """Metin ile referans arasında n+ kelimelik ortak dizileri birleştirerek döndürür."""
    ref_set = ngramlar(ref_kel, n)
    bulunan = []
    i = 0
    while i <= len(metin_kel) - n:
        if tuple(metin_kel[i:i + n]) in ref_set:
            j = i + n
            while j < len(metin_kel) and tuple(metin_kel[j - n + 1:j + 1]) in ref_set:
                j += 1
            bulunan.append(" ".join(metin_kel[i:j]))
            i = j
        else:
            i += 1
    return bulunan


def olc(metin, args):
    m = temizle(metin)
    kel = kelimeler(m)
    cum = cumleler(m)
    cum_uz = [len(KELIME_RE.findall(c)) for c in cum] or [0]
    paragraflar = [p for p in re.split(r"\n\s*\n", m) if p.strip()]

    sonuc = {
        "karakter_bosluklu": len(re.sub(r"\s+", " ", m)),
        "karakter_bosluksuz": len(re.sub(r"\s", "", m)),
        "kelime": len(kel),
        "cumle": len(cum),
        "paragraf": len(paragraflar),
        "ort_kelime_cumle": round(sum(cum_uz) / max(len(cum), 1), 1),
        "kisa_cumle_yuzde_le6": round(100 * sum(1 for x in cum_uz if x <= 6) / max(len(cum), 1), 1),
        "uzun_cumle_yuzde_ge20": round(100 * sum(1 for x in cum_uz if x >= 20) / max(len(cum), 1), 1),
        "soru_yuzde": round(100 * sum(1 for c in cum if c.rstrip().endswith("?")) / max(len(cum), 1), 1),
        "ort_cumle_paragraf": round(len(cum) / max(len(paragraflar), 1), 1),
    }
    kar = sonuc["karakter_bosluklu"]

    if args.sure:
        dk = sure_dk(args.sure)
        sonuc["konusma_suresi"] = args.sure
        sonuc["karakter_dk"] = round(kar / dk) if dk else None
        sonuc["kelime_dk"] = round(len(kel) / dk) if dk else None

    if args.cpm:
        sonuc["tahmini_sure"] = dk_sn(kar / args.cpm)
        sonuc["ilk_20sn_karakter_butcesi"] = round(args.cpm / 3)

    if args.hedef:
        sapma = 100 * (kar - args.hedef) / args.hedef
        sonuc["hedef"] = args.hedef
        sonuc["hedef_sapma_yuzde"] = round(sapma, 1)
        sonuc["hedef_durum"] = "UYGUN" if abs(sapma) <= args.tolerans else "DÜZELT"

    # Tekrar eden 3-4 kelimelik ifadeler
    tekrar = Counter()
    for n in (4, 3):
        for i in range(len(kel) - n + 1):
            tekrar[" ".join(kel[i:i + n])] += 1
    sonuc["tekrar_eden_ifadeler"] = [
        {"ifade": k, "adet": v} for k, v in tekrar.most_common(40) if v >= 3
    ][:15]

    # Art arda aynı kelimeyle başlayan cümleler (3 ve üzeri)
    seri, onceki, uzunluk = [], None, 0
    for c in cum:
        ilk = kelimeler(c)[:1]
        ilk = ilk[0] if ilk else ""
        if ilk and ilk == onceki:
            uzunluk += 1
        else:
            if uzunluk >= 3:
                seri.append({"kelime": onceki, "art_arda": uzunluk})
            onceki, uzunluk = ilk, 1
    if uzunluk >= 3:
        seri.append({"kelime": onceki, "art_arda": uzunluk})
    sonuc["ayni_baslangic_serileri"] = seri

    # Seslendirme engelleri
    engeller = []
    if re.search(r"[()\[\]{}]", metin):
        engeller.append("parantez/köşeli parantez var")
    if re.search(r"[#*_•|<>]|^\s*[-–]\s", m, re.M):
        engeller.append("biçim işareti/madde işareti var")
    if re.search(r"\b(vb|vs|örn|Dr|Prof|bkz|yy)\.", m):
        engeller.append("kısaltma var")
    sonuc["seslendirme_uyarilari"] = engeller

    # Referans örtüşmesi
    if args.referans:
        ort = []
        for yol in args.referans:
            ref_kel = kelimeler(temizle(oku(yol)))
            for d in ortak_diziler(kel, ref_kel, args.ngram):
                ort.append({"referans": yol, "dizi": d, "kelime": len(d.split())})
        sonuc["referans_ortak_diziler"] = ort
        sonuc["ozgunluk_durum"] = "UYGUN" if not ort else "DÜZELT"

    return sonuc


def yazdir(s):
    satir = lambda a, b: print(f"  {a:<32} {b}")
    print("=== METİN ÖLÇÜMÜ ===")
    satir("Karakter (boşluklu)", s["karakter_bosluklu"])
    satir("Karakter (boşluksuz)", s["karakter_bosluksuz"])
    satir("Kelime / Cümle / Paragraf", f'{s["kelime"]} / {s["cumle"]} / {s["paragraf"]}')
    satir("Ort. kelime/cümle", s["ort_kelime_cumle"])
    satir("Kısa cümle % (≤6)", s["kisa_cumle_yuzde_le6"])
    satir("Uzun cümle % (≥20)", s["uzun_cumle_yuzde_ge20"])
    satir("Soru cümlesi %", s["soru_yuzde"])
    satir("Ort. cümle/paragraf", s["ort_cumle_paragraf"])
    if "karakter_dk" in s:
        satir("Konuşma süresi", s["konusma_suresi"])
        satir("Karakter/dk", s["karakter_dk"])
        satir("Kelime/dk", s["kelime_dk"])
    if "tahmini_sure" in s:
        satir("Tahmini süre", s["tahmini_sure"])
        satir("İlk 20 sn bütçesi (karakter)", s["ilk_20sn_karakter_butcesi"])
    if "hedef" in s:
        satir("Hedef / sapma", f'{s["hedef"]} / %{s["hedef_sapma_yuzde"]} → {s["hedef_durum"]}')
    if s["tekrar_eden_ifadeler"]:
        print("\n--- 3+ kez tekrar eden ifadeler ---")
        for t in s["tekrar_eden_ifadeler"]:
            print(f'  {t["adet"]}× "{t["ifade"]}"')
    if s["ayni_baslangic_serileri"]:
        print("\n--- Art arda aynı kelimeyle başlayan cümleler ---")
        for t in s["ayni_baslangic_serileri"]:
            print(f'  "{t["kelime"]}" × {t["art_arda"]}')
    if s["seslendirme_uyarilari"]:
        print("\n--- Seslendirme uyarıları ---")
        for t in s["seslendirme_uyarilari"]:
            print("  " + t)
    if "referans_ortak_diziler" in s:
        print(f'\n--- Referanslarla ortak diziler → {s["ozgunluk_durum"]} ---')
        for t in s["referans_ortak_diziler"]:
            print(f'  [{t["kelime"]} kelime] {t["referans"]}: "{t["dizi"]}"')


def main():
    p = argparse.ArgumentParser(description="Senaryo/transkript ölçüm aracı")
    p.add_argument("dosya", nargs="?", help="Metin dosyası (yoksa stdin)")
    p.add_argument("--sure", help="Konuşma süresi (dk:sn veya sa:dk:sn) → karakter/dk hesaplanır")
    p.add_argument("--cpm", type=float, help="Seslendirme hızı (karakter/dk) → tahmini süre")
    p.add_argument("--hedef", type=int, help="Hedef karakter sayısı (boşluklu)")
    p.add_argument("--tolerans", type=float, default=5.0, help="Hedef toleransı %% (varsayılan 5)")
    p.add_argument("--referans", nargs="*", help="Örtüşme kontrolü için referans transkriptler")
    p.add_argument("--ngram", type=int, default=6, help="Ortak dizi eşiği, kelime (varsayılan 6)")
    p.add_argument("--json", action="store_true", help="JSON çıktı")
    args = p.parse_args()

    metin = oku(args.dosya) if args.dosya else sys.stdin.read()
    sonuc = olc(metin, args)
    if args.json:
        print(json.dumps(sonuc, ensure_ascii=False, indent=2))
    else:
        yazdir(sonuc)


if __name__ == "__main__":
    main()
