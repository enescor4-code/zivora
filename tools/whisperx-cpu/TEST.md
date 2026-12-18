# Zivora · İngilizce CPU denemesi

Varsayılan altyazı aracı Whisper.cpp olarak kalır. Bu isteğe bağlı deneme tek anlatıcılı kısa İngilizce kayıtta konuşmanın bulunduğu zaman aralığını ve metni verir. Bir dakikayı aşan ses, başka dil, kelime hizalama ve konuşmacı ayırma kapsam dışıdır. Metin konsola yazılır. Üretim dosyalarını bu depoya koyma.

## Mevcut ortamda yeniden sına

Windows PowerShell’i Zivora depo kökünde aç. Aşağıdaki `$rem` bu bilgisayardaki mevcut Remotion kurulumudur. Başka bir yerde yalnızca bu yolu uyarla. İlk kurulum için önce aşağıdaki **Yalıtım ve yeniden kurulum** bölümünü uygula.

```powershell
$ErrorActionPreference = 'Stop'
$rem = Read-Host "Yerel remotion-local klasörünün tam yolu"
$python = '.\.venv\Scripts\python.exe'
& $python -I -B -c "import sys, pathlib; p=pathlib.Path.cwd(); print(sys.base_prefix, sys.prefix, sys.version); sys.exit(0 if sys.version_info[:3]==(3,12,16) and pathlib.Path(sys.base_prefix).resolve()==p/'.local/cpython-3.12.16-20261124/python' and pathlib.Path(sys.prefix).resolve()==p/'.venv' else 1)"
if ($LASTEXITCODE) { throw 'Yerel Python yolu veya sürümü hatalı' }
& $python -I -m pip --isolated check
if ($LASTEXITCODE) { throw 'Eksik veya uyumsuz paket' }
Add-Type -AssemblyName System.Speech
$base = [IO.Path]::GetFullPath((Join-Path (Get-Location) '.local'))
[void][IO.Directory]::CreateDirectory($base)
$file = Join-Path $base ('test-' + [guid]::NewGuid().ToString('N') + '.wav')
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voice.SelectVoice('Microsoft Zira Desktop')
    $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,
        [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
        [System.Speech.AudioFormat.AudioChannel]::Mono)
    $voice.SetOutputToWaveFile($file, $format)
    $voice.Speak('The quick brown fox jumps over the lazy dog. This is a short video test.')
} finally {
    $voice.Dispose()
}
$file
& $python -I -X utf8 .\tools\whisperx-cpu\transcribe.py $rem $file --sample
if ($LASTEXITCODE) { throw 'Ses testi başarısız' }
$missing = Join-Path $base ('missing-' + [guid]::NewGuid().ToString('N') + '.wav')
& $python -I -X utf8 .\tools\whisperx-cpu\transcribe.py $rem $missing
if ($LASTEXITCODE -ne 2) { throw 'Eksik WAV testi başarısız' }
'Beklenen ret kodu 2 alındı.'
```

Olumsuz testte `Yerel bir WAV dosyası gerekli.` ve çıkış kodu 2 beklenir. Önceki komutlar sıfırla bitmelidir. Microsoft Zira Desktop yoksa örnek üretimi durur. Kokoro kullanılmaz.

`--sample` seçeneği fox, dog, video ve test sözcüklerinin varlığını sınar. Her bölümde başlangıç ve bitiş sıralı, süre içinde ve konuşmacı etiketsiz olmalı. Kendi yerel denemelerinde `--sample` seçeneğini kaldır ve `$file` için depo dışında yerel, 16 kHz, tek kanallı, 16 bit PCM WAV belirt. Sessiz veya bozuk kaydı başarı sayma. Kısa örnek modelin doğruluk ölçümü değildir.

## Yalıtım ve yeniden kurulum

Önceki `.venv\pyvenv.cfg` içindeki uv yolu bu oturumda uygulama önbelleğine yönlendi. İnceleme oturumunda Python bu yoldan başlatılamadı ve 103 koduyla durdu. Bu nedenle temel yorumlayıcı da bu çalışma klasöründe tutulur. `.local` ve `.venv` Git dışındadır. Ortamı başka klasöre taşıma. Yeni bir konumda yeniden kur.

### 1. Temel yorumlayıcı

Windows x64 için [Astral dağıtımının](https://github.com/astral-sh/python-build-standalone/releases/tag/20261124) 22.388.338 baytlık CPython 3.12.16 arşivini kullan. SHA-256 değeri GitHub sürüm kaydındaki `digest` alanından alındı. Bu adım yalnızca hedef klasör yokken uygulanır. Özet tutmazsa dur. Bozuk arşivi kullanma. Sistem Python’u, PATH ve uv ayarları değişmez.

```powershell
$ErrorActionPreference = 'Stop'
$dst = '.local\cpython-3.12.16-20261124'
$archive = '.local\cpython-3.12.16-20261124.tar.gz'
$url = 'https://github.com/astral-sh/python-build-standalone/releases/download/20261124/cpython-3.12.16%2B20261124-x86_64-pc-windows-msvc-install_only_stripped.tar.gz'
$sha = '96694b50dcfde13d56e40346ddaa552a9cd650290e9b933cecf83c1d82226960'
if (Test-Path $dst) { throw 'Hedef dolu' }
[void][IO.Directory]::CreateDirectory((Join-Path $PWD '.local'))
if (!(Test-Path $archive)) {
    curl.exe -q -fsSL --proto '=https' --proto-redir '=https' --max-time 180 $url -o $archive
    if ($LASTEXITCODE) { throw 'Python indirilemedi' }
}
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne $sha) { throw 'Python özeti uyuşmadı' }
New-Item -ItemType Directory $dst | Out-Null
tar.exe -xzf $archive -C $dst
if ($LASTEXITCODE) { throw 'Python arşivi açılamadı' }
$python312 = (Resolve-Path "$dst\python\python.exe").Path
& $python312 -I -B -c "import sys, struct; print(sys.version); sys.exit(0 if sys.version_info[:3] == (3,12,16) and struct.calcsize('P') == 8 else 1)"
if ($LASTEXITCODE) { throw 'Python sürümü veya mimarisi farklı' }
```

### 2. Ortamı seç

**Mevcut yalıtılmış ortamı onarmak için** yalnızca aynı sürümdeki sağlam paketleri koruyarak temel Python yolunu yenile. Bu işlemde paket indirilmez. Ardından yukarıdaki testleri çalıştır. Zaten onarılmış ortamda doğrudan testlere geç.

```powershell
$ErrorActionPreference='Stop'
$python312=(Resolve-Path '.local\cpython-3.12.16-20261124\python\python.exe').Path
if ((Get-Content .venv\pyvenv.cfg) -notcontains 'version = 3.12.16') { throw 'Sürüm farklı' }
& $python312 -I -B -m venv --upgrade --without-pip .venv
if ($LASTEXITCODE) { throw 'Ortam onarılamadı' }
```

**Yeni kurulum için** ilk adımdan sonra aynı PowerShell oturumunda aşağıdaki komutları çalıştır. Komutlar yeni bir `.venv` oluşturur. pip 26.3 yorumlayıcıyla gelir. Paketler ve model için internet ve yaklaşık 0,93 GB indirme gerekir.

```powershell
if ((Test-Path .venv) -or (Test-Path .local\tiny.en)) { throw 'Yeni ortam ve model klasörü gerekli' }
& $python312 -I -m venv .venv
if ($LASTEXITCODE) { throw 'Ortam kurulamadı' }
$python = '.\.venv\Scripts\python.exe'
$dir = '.\tools\whisperx-cpu'
& $python -I -m pip --isolated install --disable-pip-version-check --no-cache-dir --no-deps --only-binary=:all: --require-hashes --index-url https://download.pytorch.org/whl/cpu -r "$dir\torch.lock"
if ($LASTEXITCODE) { throw 'CPU paketi hatası' }
& $python -I -m pip --isolated install --disable-pip-version-check --no-cache-dir --no-deps --only-binary=:all: --require-hashes --index-url https://pypi.org/simple -r "$dir\packages.lock"
if ($LASTEXITCODE) { throw 'PyPI paketi hatası' }
& $python -I -m pip --isolated check
if ($LASTEXITCODE) { throw 'Bağımlılık hatası' }
$pin = Get-Content "$dir\model.json" -Raw | ConvertFrom-Json
New-Item -ItemType Directory .local\tiny.en -Force | Out-Null
foreach ($name in 'config.json','tokenizer.json','vocabulary.txt','model.bin') {
    $target = ".local\tiny.en\$name"
    curl.exe -q -fsSL --proto '=https' --proto-redir '=https' "https://huggingface.co/Systran/faster-whisper-tiny.en/resolve/$($pin.revision)/$name" -o $target
    if ($LASTEXITCODE -or (Get-FileHash $target).Hash -ne $pin.files.$name) { throw "Model doğrulanamadı $name" }
}
```

[Çalıştırıcı](transcribe.py) dört model dosyasının ve paketle gelen konuşma algılama ağırlığının SHA-256 özetlerini her çalıştırmada denetler. Yalnızca bu işlemde yerel FFmpeg DLL dizinini ekler, model ve önbellek yollarını sınırlar, Hugging Face'i çevrimdışı çalıştırır, Pyannote ölçümlerini kapatır ve Python soket bağlantılarını reddeder. Bu önlemler işletim sistemi düzeyinde ağ yalıtımı sağlamaz.

Pyannote konuşma algılama modeli WhisperX paketinde gelir. Konuşmacı ayırma için [Community-1](https://huggingface.co/pyannote/speaker-diarization-community-1) ayrı kullanım koşullarının kabulünü, hesap ve erişim belirteci gerektirir. İndirilmedi ve etkinleştirilmedi. Kelime hizalama için ayrıca model gerekir. İki seçenek de bu denemede kapalıdır.

## Bu makinedeki sonuç

18 Aralık 2026 tarihli onarımda `.pip.log`, `.packages.json`, `.torch.json` ve `.venv\pyvenv.cfg` incelendi. İncelemedeki 103 hatası bu oturumda onarım öncesinde tekrarlanmadı.

- Onarımdan sonra `sys.base_prefix` yerel CPython klasörünü, `sys.prefix` aynı çalışma alanındaki `.venv` klasörünü gösterdi. Sistem paketleri kapalı. 103 kurulu sürüm kilitlerle, kilitlerdeki SHA-256 değerleri kurulum raporlarıyla eşleşti. `pip check` geçti.
- Yeni Zira kaydı 92.400 örnek ve 5,775 saniye sürdü. WhisperX 3.8.6, Faster-Whisper 1.2.1 ve Pyannote Audio 4.0.4 ile 0,031–5,144 saniye arasında tek bölüm bulundu. İki cümle birebir eşleşti. Konuşmacı etiketi yoktu. Eksik WAV beklenen mesaj ve kod 2 ile reddedildi.
- Lightning eski algılama modelini bellekte uyarladı. Diske dönüştürme uygulanmadı. Paketler ve model yeniden indirilmedi. Sıfırdan tam kurulum ve bağımsız inceleyicinin Windows oturumu sınanmadı.

Önceki denemede TorchCodec 0.7.0 yerel FFmpeg DLL’leriyle 92.400 örneği okudu. Eksik model ve stereo giriş reddedildi. Bu ek kontroller onarımda tekrarlanmadı.
