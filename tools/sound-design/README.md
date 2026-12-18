# Video Skill Creator · İsteğe bağlı ses efektleri

Bu araçlar Zivora için yazıldı. Mevcut video komutu, Kokoro, anlatım metni ve altyazılar değişmez. İş klasörünü deponun dışında tut. Aşağıdaki PowerShell örneklerinde `$ear` kurulu `earshot-local` klasörünü, `$is` yeni bir yerel iş klasörünü gösterir. Komutları depo kökünde çalıştır.

## 1. Efekti seç

Önce kendi kaydını veya üretilen bir efekti kullan. Yeni bir dosya adı seç. Earshot aynı adı tekrar kullanırsan dosyanın üzerine yazabilir.

```powershell
$py = Join-Path $ear '.venv\Scripts\python.exe'
$ses = '.\tools\sound-design'
git -C $ear rev-parse HEAD
& "$ear\.venv\Scripts\earshot.exe" make --sound success/rise --theme digital --pitch 690 --dur 0.42 --seed 4901 --mono -o "$is\rise.wav"
(Get-FileHash -Algorithm SHA256 "$is\rise.wav").Hash.ToLowerInvariant()
```

Git özeti aşağıdaki `commit` ile eşleşmeli. Bu örnek temel Earshot kurulumunu kullanır. Dinleme modeli, isteğe bağlı eklenti veya internet gerekmez.

### İsteğe bağlı Openverse araması

```powershell
& $py -B "$ses\openverse.py" whoosh
& $py -B "$ses\openverse.py" click --by
```

İlk komut yalnız Freesound ve CC0 1.0 arar. İkinci komut ayrı bir CC BY 3.0 veya 4.0 aramasıdır. Her çalıştırmada Openverse’e tek bir genel sözcük gönderilir. İzinli kelimeleri `--help` gösterir. Tek sayfadan en fazla üç aday gelir. Anahtar, çerez, otomatik dosya indirme, yönlendirme ve kota aşma yoktur. Openverse birçok koleksiyonu tarar. Wikimedia ve Jamendo sonuçları alınmaz.

1. Adayın `foreign_landing_url` sayfasını aç. Eser adını, üreticiyi, lisans türünü ve sürümünü özgün sayfadan karşılaştır. Gerçekten ses efekti olduğunu, açıklama ve ek koşulların çelişmediğini kontrol et. Belirsiz, NC, ND, SA veya ek izne tabi kayıtları ele.
2. Giriş, kota veya erişim engeli varsa yalnız aday olarak tut. Önizlemeyi kullanma. Yerel kayda veya Earshot’a dön.
3. İzinli yerel WAV için dosya özetini al. Adayı `source` içinde aynen sakla. Kaynak kontrolü insan tarafından yapılır. Betik beyanı ve dosya özetini denetler. Hakların varlığını kendisi kanıtlayamaz.

## 2. Zamanı ve kaynağı kaydet

İş klasörüne aynı uzunlukta, başlangıçları hizalı, seviyeleri önceden ayarlanmış `n.wav` (kuru anlatım) ve `m.wav` (müzik) koy. İkisini içeren eski miksi girdi olarak verme. Aşağıdaki UTF-8 `plan.json` örneğinde özeti kendi dosyanın küçük harfli SHA-256 değeriyle değiştir. Yalnız haklar ve dosya doğrulandıktan sonra `verified` değerini aç.

```json
{
  "narration": "n.wav", "music": "m.wav", "fps": 24,
  "cues": [{
    "kind": "earshot", "file": "rise.wav", "frame": 12, "gainDb": -12,
    "origin": "success/rise digital 690Hz 0.42s seed 4901 mono",
    "commit": "7a7f7c5c70d4a763a1eca4b3666af7c77e313f97",
    "sha256": "DOSYANIN_ÖZETİ", "verified": false
  }]
}
```

- **Zaman** için sıfırdan başlayan `frame` veya `seconds` kullan. İkisini birlikte verme. 24 fps’de `"frame": 12` ile `"seconds": 0.5` aynıdır. Başlangıç en yakın 48 kHz örneğine yuvarlanır. Varsayılan seviye −12 dB, aralık −60 ile 0 dB’dir.
- **Kendi kaydında** `kind` değerini `own` yap, `commit` alanını çıkar. `origin` içine kayıt ve hak bilgisini yaz. Dışarıdan alınan klibi kendi kaydın olarak işaretleme.
- **Openverse adayında** `kind` değerini `openverse` yap. `origin` ve `commit` yerine `source` ile `review` ekle. `source` arama çıktısındaki tek bir `results` nesnesidir. `review` içinde özgün sayfadan okunan `page`, `title`, `creator`, `licenseUrl` ile yapılan değişikliği belirten `changes` bulunur. Kontrol olumluysa `isSfx` ve `conflictFree` değerlerini `true` yap. CC BY için ayrıca `acceptCredit: true` gerekir. Örnek alanları [testte](test_sound.py) görebilirsin.

## 3. Miks ve kontrol

```powershell
& $py -B "$ses\mix.py" $is
& $py -B "$ses\mix.py" $is --sfx plan.json
& $py -B "$ses\test_sound.py" -v
```

İlk komut efektleri kapalı tutar ve dosya yazmaz. İkinci komut yeni `sfx-output` klasöründe ayrı `sfx.wav`, toplam `mix.wav` ve `report.json` üretir. WAV’lar 48 kHz, stereo, 24 bit PCM’dir. Rapor zamanları, seviye değişikliklerini, kaynakları ve özetleri saklar. CC0 kaydı da raporda kalır. CC BY kullanıldıysa `credits` satırlarını yayın açıklamasına ekle ve kaynak sayfasında istenen ek bildirimleri denetle. Üçüncü komut çevrimdışı testleri çalıştırır.

Girdiler aynı klasördeki bağımsız WAV dosyaları olmalı. Mono/stereo, PCM 16/24/32 bit veya 32 bit kayan nokta, 8–96 kHz desteklenir. Bu kısa denemede sınırlar 120 saniye, efekt başına 15 saniye, 32 efekt ve tam sayı 1–120 fps’dir. Süreyi aşan efekt, taşma ve mevcut çıktı klasörü reddedilir. Otomatik normalleştirme, video içine gömme veya kaynağı yeniden yazma yoktur. Tekrar için yeni iş klasörü kullan.

## Yerel doğrulama · 18 Aralık 2026

- Windows’ta Python 3.14.2 ve Earshot ortamındaki NumPy 2.5.5, SoundFile 0.14.0, soxr 1.2.0 kullanıldı. Dokuz çevrimdışı test geçti. Sayfa sınırı, kota, lisans çelişkileri, atıf, değişen dosya, zamanlama, taşma ve kapalı durum denetlendi.
- Earshot denemesinde 20.160 örnek, 48 kHz mono, 0,42 s, tepe 0,7374 ve RMS 0,1517 ölçüldü. 24 ve 44,1 kHz iki sentetik kanalın iki saniyelik miksinde efekt 24.000’inci örnekte başladı. Efekt dışında SFX kanalı sessiz kaldı. Miksin tepesi 0,2167 idi.
- Canlı aramada `whoosh` için üç CC0 ve ayrı `click --by` için üç CC BY adayı döndü. [Deep Whoosh #1](https://freesound.org/people/Kinoton/sounds/351256/) sayfasında Kinoton, CC0 ve indirme için giriş gereği görüldü. Dosya alınmadı. CC BY yayımlama satırı sentetik kayıtla sınandı. Hiçbir dış kayıt yayına seçilmedi.

### VoiceStudio ile gerçek konuşma denemesi

Windows x64 0.6.1 masaüstü kurucusu paket klasörlerini taşırken Windows hata 32 ile durdu. Sürdür işleminde Starlette eksikti. Uygulamanın kilit dosyası, yerel önbellek ve SHA-256 kontrollü paketlerle aynı sanal ortam tamamlandı. `uv pip check` 216 paketi uyumlu buldu. **Masaüstü ilk kurulum ekranı bitmedi.** CLI durum sorgusu çalışan servis göstermedi. Masaüstünden veya `speak` komutuyla üretim doğrulanmadı.

- Uygulamanın `runtime/project/.venv` ortamında, kurucuyla aynı SHA-256 değerini taşıyan `backend/services/tts_backend.py` kullanıldı. Model dosyaları ayrı deneme klasöründe tutuldu. [Kaynak ve sürüm kaydı](../../KAYNAKLAR.md) incelendi. Mini 0.8 yapılandırması, hazır ses dosyası ve ONNX ağırlıkları sabit kaynak sürümüyle karşılaştırıldı. Model lisans kontrolü ek kabul istemedi.
- Çevrimdışı yerel işlemde `ensure_engine_licence` kontrolünden sonra `get_engine_instance_for("kittentts")` ile alınan `KittenTTSBackend` çalıştı. `generate` girdisi “A soft light fills the room.”, dil `en`, hız 1, ses Jasper (`expr-voice-2-m`) idi. Dönüş örnekleri SoundFile ile 24 bit PCM olarak yazıldı. Kişisel ses, klonlama, çevrimiçi TTS veya varsayılan motor değişikliği kullanılmadı.
- `jasper.wav` dosyasında 24 kHz mono, 60.400 örnek, 2,5167 s, tepe 0,7211 ve RMS 0,0943 ölçüldü. Tam ölçeğe ulaşan örnek yoktu. İşitsel kalite ve ticari yayın hakkı değerlendirilmedi.
- Aynı konuşma, sentetik müzik ve −20 dB Earshot efekti ile ikinci test yapıldı. Efekt 0,25 saniyede başladı. 48 kHz stereo miks 120.800 örnek çerçevesi sürdü. Tepe 0,7135, üç kanal toplamından en büyük örnek farkı 0,00000012 idi. Girdi özetleri değişmedi.
