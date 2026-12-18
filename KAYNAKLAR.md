# Kaynaklar ve lisanslar

| Skill | Kaynak linki | Sürüm/commit | Lisans | Telif sahibi | Bizim değişikliğimiz |
| --- | --- | --- | --- | --- | --- |
| [YouTube Senaryo Yazarı](skills/kendi/youtube-senaryo-yazari/SKILL.md) | Kullanıcının yerel Paperclip eki `youtube-senaryo-yazari.zip` | Aşağıdaki SHA-256 | Arşivde lisans belirtilmemiş. Yalnızca özel yerel kullanım onaylandı. | Kullanıcı, dört dosyanın da kendi özgün çalışması olduğunu doğruladı. | Dört dosya değiştirilmeden eklendi. |

**youtube-senaryo-yazari.zip** · SHA-256 `51ac58d8d9956f728223d8c7451616414ddfdd5bcb0e3e9626e2f62e39c8f9ad`

## Remotion MP4 kontrolü

Kontrol ve örnek bu depo için yazıldı. Dışarıdan kod, beceri, çalıştırılabilir dosya veya medya eklenmedi.

- [Remotion CLI](https://www.remotion.dev/docs/cli/render) ve [Composition](https://www.remotion.dev/docs/composition) belgeleri render ayarları için kullanıldı. Kurulu 4.0.550 sürümü [Remotion lisansına](https://github.com/remotion-dev/remotion/blob/v4.0.550/LICENSE.md) tabidir. Ücretsiz kullanım koşulları kullanıcıya ve kuruluş türüne bağlıdır. Örnekte mevcut React 19.2.4 kullanılır (MIT).
- [ffprobe belgesi](https://ffmpeg.org/ffprobe.html) akış seçimi ve kare sayımı için kullanıldı. Kabul testinde Remotion ile gelen FFmpeg ve ffprobe n7.1 çalışır. Bu derlemelerin `-L` çıktısı GPL-2.0-or-later bildirir. [FFmpeg lisans açıklaması](https://github.com/FFmpeg/FFmpeg/blob/n7.1/LICENSE.md) derleme seçeneklerinin etkisini açıklar.


## Zivora · isteğe bağlı görsel araçlar

- [Resmî Remotion Agent Skills](https://github.com/remotion-dev/remotion/blob/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/packages/skills/README.md) ve [lisans](https://github.com/remotion-dev/remotion/blob/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/LICENSE.md) GitHub MCP ile denetlendi. 4.0.550 sürümünün kaydı `cb0fd4d3c3211ac016b6214925e7e93a422cde5e`. [Yerel rehber](skills/kendi/remotion-yerel/SKILL.md) özgün metindir. Dış beceri dosyaları ve kurulum komutları alınmadı.
- Remotion © 2026, CLI, çekirdek ve Transitions 4.0.550 Remotion License kapsamındadır. Bireyler, en fazla üç çalışanı olan kâr amaçlı kuruluşlar ve kâr amacı gütmeyen kuruluşlar için ücretsiz kullanım koşulları vardır. Diğer ticari kullanımlarda şirket lisansını kontrol et. Ücret gerektiren işlemi başlatma. Paketi dağıtma hakkı varsayılmadı.
- [Remotion paketleri](https://github.com/remotion-dev/remotion/tree/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/packages) içinden Motion Blur, Shapes, Paths ve Noise 4.0.550 (MIT) kullanıldı. Google Fonts 4.0.550 (MIT) mevcut, çağrılmadı. React ve React DOM 19.2.4 (MIT), [Lucide React](https://www.npmjs.com/package/lucide-react/v/1.94.0) 1.94.0 (ISC, Feather kökenli ikonlarda ayrıca MIT) kurulu konumlarında kalır.
- Node 24.18.0 ile iki MP4 aynı uzunluk ve akış kontrollerini geçti. Çözülmüş 72 kareden 71’i aynıydı. Üçüncü karede dosya özeti farklıydı. Birebir dosya eşitliği garanti edilmez. Kurulumlar değiştirilmedi. Yerel package-lock.json SHA-256 değerleri aşağıdadır.

| Kurulum | SHA-256 |
| --- | --- |
| remotion-local | `af6c44cc9d0ff4140a48daf995fa1696ec75772b989cc9874ad2a7dd47c33ede` |
| remotion-extras | `3d42413a108ea477441ba2a39528e4fbd9ba9fd228377a57c30815d260f235d2` |

## Zivora · isteğe bağlı CPU ortamı

Üç ana projenin sürüm dosyaları ve lisansları GitHub MCP ile kontrol edildi. Kurulan ana paketlerin dosya özetleri PyPI kayıtlarıyla karşılaştırıldı. Yerel sarmalayıcı ve deney bu depo için yazıldı. Kurulum dosyaları, model ve üçüncü taraf kaynak kodu Git’e eklenmedi. Lisanslar kurulu paketlerin içinde kalır.

| Bileşen | Kaynak ve sürüm | Lisans ve kullanım |
| --- | --- | --- |
| CPython 3.12.16 x64 | [Astral python-build-standalone 20261124](https://github.com/astral-sh/python-build-standalone/releases/tag/20261124), [arşiv ve SHA-256](tools/whisperx-cpu/TEST.md) | Python Software Foundation License v2, dağıtımın LICENSE.txt dosyası korundu. GitHub MCP ile sürüm etiketi, GitHub sürüm kaydıyla arşiv özeti kontrol edildi. |
| WhisperX | [Max Bain 3.8.6](https://github.com/m-bain/whisperX/tree/v3.8.6) | [BSD-2-Clause](https://github.com/m-bain/whisperX/blob/v3.8.6/LICENSE), bölüm zamanları |
| Faster-Whisper | [SYSTRAN 1.2.1](https://github.com/SYSTRAN/faster-whisper/tree/v1.2.1) | [MIT](https://github.com/SYSTRAN/faster-whisper/blob/v1.2.1/LICENSE), CPU int8 çözümleme, [CTranslate2 4.6.3](https://pypi.org/project/ctranslate2/4.6.3/) (MIT) |
| Pyannote Audio | [CNRS 4.0.4](https://github.com/pyannote/pyannote-audio/tree/4.0.4) | [MIT](https://github.com/pyannote/pyannote-audio/blob/4.0.4/LICENSE), yalnızca konuşma algılama |
| İngilizce model | [SYSTRAN tiny.en](https://huggingface.co/Systran/faster-whisper-tiny.en/tree/0d3d19a32d3338f10357c0889762bd8d64bbdeba) | MIT, [sabit sürüm ve dosya özetleri](tools/whisperx-cpu/model.json) |
| CPU araçları | [PyTorch](https://download.pytorch.org/whl/cpu) 2.8.0+cpu, torchaudio 2.8.0+cpu, torchvision 0.23.0+cpu, [TorchCodec 0.7.0](https://pypi.org/project/torchcodec/0.7.0/) | BSD lisans ailesi, Windows x64, GPU kurulmadı |

[Üç CPU paketi](tools/whisperx-cpu/torch.lock) ve [100 PyPI paketi](tools/whisperx-cpu/packages.lock) SHA-256 ile sabitlendi. Pyannote bağımlılıkları arasında pyannoteai-sdk ve OpenTelemetry vardır. Hizmet bağlantısı yapılmadı. Hesap gerektiren konuşmacı ayırma ağırlıkları alınmadı. [Test koşulları ve sonuçlar](tools/whisperx-cpu/TEST.md) yerel kullanımı kapsar. Tüm bağımlılıkların yeniden dağıtım koşulları ayrıca incelenmedi.


## Zivora · Ses denemesi

Arama, kaynak kontrolü, zamanlama, miks ve testler bu depo için özgün olarak yazıldı. Dış kod, beceri, örnek kayıt, model veya uygulama depoya alınmadı.

- [Leon Lin · Earshot 1.0.0](https://github.com/Leonxlnx/earshot/tree/7a7f7c5c70d4a763a1eca4b3666af7c77e313f97) ayrı sanal ortamda çalıştı. [MIT](https://github.com/Leonxlnx/earshot/blob/7a7f7c5c70d4a763a1eca4b3666af7c77e313f97/LICENSE) kodu kapsar. Üretici [README’de](https://github.com/Leonxlnx/earshot/blob/7a7f7c5c70d4a763a1eca4b3666af7c77e313f97/README.md) üretilen sesleri ticari kullanım dahil atıfsız kullanmaya izin verir. Kurulu Git kopyası ve ortamındaki paket dosyaları karşılaştırıldı. Aynı adlı PyPI projesi kullanılmadı.
- [Openverse API](https://docs.openverse.org/api/) üzerinden yalnız `https://api.openverse.org/v1/audio/` adresine anonim metadata sorgusu yapılır. Freesound sayfasındaki her kayıt ayrı doğrulanır. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), ayrı seçimle [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ve [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) desteklenir. CC BY için yayın atfı zorunludur.
- [Clipwing Real SFX](https://github.com/Clipwing/skills/tree/edbefcbc3474869e6cc1e8a7ca583b0efd0dab7e/skills/real-sfx) için uyumlu bir depo lisansı doğrulanamadı. Kod kopyalanmadı veya çalıştırılmadı.
- [VoiceStudio 0.6.1](https://github.com/debpalash/VoiceStudio/releases/tag/v0.6.1) yalnız bağımsız Windows x64 uygulaması olarak denendi. Kurucunun SHA-256 özeti `2c56871905b4a163a348ed244fc6dd0c3ba5fb8bdefc588f66d4260ae145ae8b` sürüm kaydıyla eşleşti. [AGPL-3.0-only](https://github.com/debpalash/VoiceStudio/blob/v0.6.1/LICENSE-NOTICE.md) uygulamaya aittir. OmniVoice ağırlıklarında NC koşulu bulunduğu için kullanılmadı.
- [KittenTTS kodu](https://github.com/KittenML/KittenTTS) ve [Mini 0.8 model kartı](https://huggingface.co/KittenML/kitten-tts-mini-0.8/blob/c02725660cea441db4c383af69f1f26f5cd00947/README.md) ayrı ayrı Apache-2.0 bildiriyor. [Hazır ses eşlemesi](https://huggingface.co/KittenML/kitten-tts-mini-0.8/blob/c02725660cea441db4c383af69f1f26f5cd00947/config.json) Jasper için `expr-voice-2-m` gösteriyor. Kart Jasper ile yerel WAV örneği veriyor. Bu kapsam yalnız yerel deneme için değerlendirildi. VoiceStudio kayıtlarında ticari çıktı ve ses hakları doğrulanmamış. Yayın izni sonucu çıkarılmadı.
