# Kurulum: video, altyazı ve seslendirme

Zivora kaynak kodudur. ZIP, model dosyalarını veya bilgisayarında zaten kurulu olan motorları içermez. Kurulmamış bir model, video testinin başarısız olduğu anlamına gelmez. Tek sahne ve çıktı kontrolü sentetik örneklerle çalışır.

## Video: Chrome

Varsayılan, yerel Remotion 4.0.550'nin Chrome Headless Shell'idir. Normalde Remotion kurulum klasöründe `npx remotion browser ensure` ile hazırlanır. İndirme veya başlatma zaman aşımına uğrarsa kurulu Chrome'u açıkça seç. Bu, varsayılan tarayıcı ayarını değiştirmez; Zivora'ya sadece çalıştırılacak dosyanın yolunu verir.

Windows PowerShell:

```powershell
$env:ZIVORA_CHROME = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
```

macOS Terminal:

```sh
export ZIVORA_CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
```

Windows'ta varsa Remotion'ın paketlediği FFmpeg/ffprobe kullanılır. Diğer sistemlerde bu araçları PATH'e ekle ya da `ZIVORA_FFMPEG` ve `ZIVORA_FFPROBE` değişkenlerine tam yollarını yaz. Bu güncellemede Windows video ve altyazı örneği test edilmiştir; macOS pilotunun tamamı ayrıca doğrulanmalıdır.

## Whisper: ses → altyazı

[whisper.cpp resmî deposundan](https://github.com/ggml-org/whisper.cpp) işletim sistemine uygun sürümü edin (Windows x64 örneği [b5907](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907)). [Çok dilli ggml-base](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-base.bin) modelini ayrı indir. Türkçe ve Almanca gerekiyorsa `base.en` seçme. Ses dosyasını 16 kHz mono PCM WAV olarak hazırla ve yerel dosya yollarını kullan:

```sh
whisper-cli -m ggml-base.bin -f anlatim.wav -l tr -osrt -of altyazi
```

Fransızca için `fr`, Almanca için `de`, İspanyolca için `es`, İngilizce için `en` kullanılabilir. Son altyazıyı, özel isimleri ve kaydın sonunu kontrol et.

## Kokoro: metin → ses

[Kokoro resmî deposu](https://github.com/hexgrad/kokoro) ayrı bir ses motorudur. Windows Paperclip denemesi, ayrı Node çalışma alanında `kokoro-js@1.2.1` ve yerel Kokoro-82M ONNX model önbelleği kullanır. Mevcut ayrı Kokoro becerini koruyabilirsin. Bu kaynak paketi Kokoro'nun modelini veya o Windows yapılandırmasını otomatik kurmaz. Kokoro'nun hazır sesleri arasında Türkçe ve Almanca yok; bu dillerde farklı yetkili bir ses motoru gerekebilir.
