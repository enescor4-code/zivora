# Değişiklikler

## 2026-12-20

- Video Skill Creator / Zivora için görsel kanıta dayalı Kapak Yazarı, istem ve üretim kipleri, üç ayrı çağrı ve birleşik iş eklendi. Başlık çeşitliliği, YouTube sınırları ve tek güncellemede dosya koruması denetlendi.

- Video Skill Creator / Zivora için özgün YouTube Başlık Yazarı ve Açıklama Yazarı, ortak araştırma tablosunu senaryoya da aktaran yerel iş kartı ve iki dilli testler eklendi.

## 2026-12-19

- Video Skill Creator / Zivora için iki yerel MP4’ün ses ve altyazı paketlerini, zamanlarını ve toplam süresini dosya yazmadan karşılaştıran isteğe bağlı `revision-tracks.mjs` komutu eklendi.

- Video Skill Creator / Zivora zamanlı ön kontrolüne isteğe bağlı `--approved-inputs` eklendi. SRT, açıkça seçilen kanal profili ve dil kodu onaylı bölüm beyanıyla dosya yazmadan karşılaştırılır.

- Video Skill Creator / Zivora zamanlı işlerinde `--clips` ile 2–4 sessiz yerel klip, sahne başına kaynak denetimi ve yazmasız ön kontrol eklendi. Çoklu klipler yeni iş klasörü gerektirir.

- Video Skill Creator / Zivora için `timed-preflight.mjs` eklendi. Zamanlı işin planını, isteğe bağlı tek klibi, kaynak kaydını, önbelleği ve yerel araçları dosya yazmadan denetler. Sentetik testler ve kullanım örnekleri eklendi.

## 2026-12-18

- Video Skill Creator / Zivora: Zamanlı planda tek sahneye sessiz yerel MP4, zorunlu kaynak kaydı, dosya doğrulaması ve çevrimdışı görsel revizyon testi eklendi.

- Video Skill Creator için ayrı zamanlamalı sahne komutu, kanal profili, 12 karelik kontrol görseli ve Türkçe ile Almanca kabul testleri eklendi. Sabit sahne pilotu ve önbelleği korundu.

- Video Skill Creator’a anahtarsız Commons araması, isteğe bağlı Pexels ve Pixabay araması, 24 saatlik Pixabay önbelleği ve sürüme göre klip atıfları eklendi. Yedi çevrimdışı test ve yerel çiçek kesitiyle üç sürüm kontrolü geçti.
- Video Skill Creator sahne pilotuna yerel MP4, hareketli bölüm kartı ve etiketli diyagram eklendi. Remotion ile gelen FFmpeg kullanılıyor. Sentetik demo ve kabul testi kadrajı, süreyi, önbelleği, ses ve altyazı zamanlarını doğrular.

- Video Skill Creator’a üç sentetik sahneli tek sahne revizyonu pilotu eklendi. Testler sabit kare sınırlarını, önbelleği, ses ve altyazı zamanlarını, değişikliksiz tekrarı ve süre reddini doğrular.
- Video Skill Creator’da `--narration-wav` ile müziksiz anlatım taraması, kaynak bilgisi, miksin sınırları ve 10 kabul testi eklendi. Sessizlik uyarıları kaynak süresinde sonlanır.
- Video Skill Creator’da Remotion MP4 kontrolüne `--expect-narration` ile açılan, eşik ve süre ayarlı sessizlik uyarıları ve 12 kabul testi eklendi.
- Video Skill Creator’a yerel Remotion MP4 kontrolü, sentetik örnek ve 13 senaryolu kabul testi eklendi. H.264, kare sayısı, boyutlar, süre ve istenirse ses doğrulanır.
- Video Skill Creator’a YouTube Senaryo Yazarı’nın dört dosyası değiştirilmeden eklendi. Yerel Türkçe örnekte Senaryo DNA Kartı, metin yazımı, ±%3 karakter toleransı, süre tahmini ve altı kelimelik eşleşme kontrolü denendi.

## 2026-12-15

- Video Skill Creator için gizli yerel Git deposu oluşturuldu. Üç boş beceri klasörü, README, kaynak tablosu ve değişiklik günlüğü eklendi.


## İsteğe bağlı yerel araçlar

- Remotion Extras demosu ve Windows üzerinde ayrı WhisperX CPU denemesi eklendi. Paketler, Python, medya ve model dosyaları depoya dahil değildir.


- İsteğe bağlı, zamanlı ses efekti kanalı ve Openverse aday araması eklendi. Uygulama, model, ses ve test çıktıları depoya eklenmedi.
