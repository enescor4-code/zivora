# Video Skill Creator · Klip kaynağı arama

Node.js 24 ile çalışır. Paket kurulumu gerekmez. Arama ve seçim ayrı komutlardır. Arama video indirmez, seçilen yerel MP4’ü de otomatik olarak sahneye eklemez. Render sırasında sağlayıcıya erişilmez.

## 1. Genel bir terimle ara

Önce operatörden sağlayıcı ve genel arama ifadesi için onay al. Senaryo, kayıt, dosya adı, kişi veya proje bilgisi gönderme. `--public-query` yalnız bu arama onaylandığında kullanılır. Bir çalıştırma bir sağlayıcıda en fazla beş sonuç getirir. `nextPage` varsa yalnız istenen sonraki sayfayı `--page 2` gibi açıkça seç. En fazla beş sayfa kullanılabilir. Otomatik döngü, toplu indirme ve haricî devam bağlantısı yoktur.

PowerShell’de depo kökünden başla. `$job` için depo dışında boş bir yerel iş klasörü kullan.

```powershell
$pilot = (Resolve-Path .\tools\scene-revision).Path
$job = 'D:\video-isleri\ornek'
New-Item -ItemType Directory -Path "$job\assets"
Push-Location "$job\assets"
try {
  node "$pilot\sources.mjs" commons "flower blooming" --public-query --save results.json
} finally {
  Pop-Location
}
```

`--save` bulunduğun klasöre yeni bir UTF-8 JSON yazar. Mevcut dosyayı ezmez. Sonraki sayfaya farklı ad ver. Arama yalnız [sözlükteki](sources.mjs) küçük harfli sözcüklerden en fazla beşini kabul eder. Örneğin `ocean waves`, `forest`, `çiçek` ve `dağ` kullanılabilir. Ekranda sonuçlarla beraber sağlayıcının `link` alanını, üreticiyi ve kaynak sayfasını göster.

- [Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Machine-readable_data) anahtarsızdır. Action API dosya alanında video arar. [User-Agent politikası](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy) için istemci adını ve sürümü bildirir. Varsa herkese açık iletişim sayfanın sade HTTPS adresini yerel `VSC_COMMONS_CONTACT` değişkeninden ekleyebilirsin. Gizli veya kişisel adres kullanma.
- [Pexels API](https://www.pexels.com/api/documentation/) yalnız proje Pexels’i seçerse kullanılır. Operatör sağlayıcının resmî API sayfasından kendi erişimini yönetir. Anahtar yoksa operatöre “`PEXELS_API_KEY` değişkenini yerel güvenli kimlik bilgisi yöneticin veya işlem ortamın üzerinden ayarla” de ve dur. Aramada `commons` yerine `pexels` seç. İstek anahtarı yalnız Authorization başlığında taşır. Sonuçlarda görünür [Pexels](https://www.pexels.com/) bağlantısı, üretici ve video sayfası yer alsın. [Lisansı](https://www.pexels.com/license/) ve [koşulları](https://www.pexels.com/terms-of-service/) kontrol et.
- [Pixabay API](https://pixabay.com/api/docs/) yalnız proje Pixabay’ı seçerse kullanılır. Operatör resmî API sayfasından kendi erişimini yönetir. Anahtar yoksa “`PIXABAY_API_KEY` değişkenini yerel güvenli kimlik bilgisi yöneticin veya işlem ortamın üzerinden ayarla” de ve dur. Aramada `pixabay` seç. Anahtar yalnız sağlayıcının zorunlu sorgu parametresinde gider. Sonuçlarda [Pixabay](https://pixabay.com/) bağlantısını göster. [Lisans özetini](https://pixabay.com/service/license-summary/) ve [tam koşulları](https://pixabay.com/service/terms/) kontrol et. Sorgu ve sayfa başına ayıklanmış sonuçlar kullanıcı ana klasöründe `.video-skill-creator/pixabay` altında 24 saat saklanır. Aynı sorgu bu sürede tekrar gönderilmez. Geçerli önbelleği silme. Eşzamanlı istek veya bozuk önbellek durumunda arama durur.

Hiçbir anahtarı sohbete, komuta, kaynak koda, ekran görüntüsüne, günlüğe, paylaşılan URL’ye veya Git’e koyma. Ağ hata ayıklamasını kapat. Anahtar yokken veya sağlayıcı seçilmediyse istek yapılmaz. Ücretli işlem başlatma. Modül yalnız sabit HTTPS adreslerine gider, yönlendirme izlemez. Süre sınırı 15 saniye, yanıt sınırı 1 MiB’dir. Kota uyarısında dur. Otomatik tekrar yapma.

## 2. Hakları incele ve tek klip seç

1. `review-only` kayıtlarını kullanma. Eksik üretici, çelişkili lisans, ek kısıt veya desteklenmeyen lisans bu sonucu verir. Commons’ta yalnız uyumlu CC BY sürümleri ve CC0 1.0 aday olabilir. CC BY-SA ek yükümlülükleri nedeniyle incelemede kalır. Internet Archive için tekil kaynağın hak zincirini doğrulayan bir akış kurulmadığından arama eklenmedi. Arşivde bulunmak kamu malı olduğunu göstermez.
2. `candidate` tek başına izin sağlamaz. Özgün sayfada tam dosyayı, üreticiyi, istenen atfı, lisans sürümünü ve bağlantısını kontrol et. Ticari kullanım, değişiklik, kişiler, markalar ve başka haklar açısından belirsizlik varsa dur. Stok sitelerinde sonuçtaki lisans platformun genel koşuludur. İçeriği tek başına yeniden dağıtma veya bir kişinin ürünü desteklediğini ima etme.
3. Yalnız seçilen ve doğrulanan dosyanın yerel MP4’ünü `assets` içine hazırla. Gerçek değişiklikleri kaydet. Örnek [Ajith Samuel’in çiçek videosundan](https://commons.wikimedia.org/wiki/File:Time-lapse_of_a_flower_blooming.webm) [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) kapsamında hazırlanan 5–7 saniye arasındaki sessiz test kesitini kullanır. Test dosyası pakete eklenmez. Kimlik ve dosya adını kendi seçimine göre değiştir. `--verified` operatörün yaptığı kontrolü bildirir.

```powershell
$plan = node "$pilot\select.mjs" $job results.json commons:48785776 2 flower.mp4 --verified --changes "5–7 sn kesit, sessiz, 700x540 MP4" --fit contain
if ($LASTEXITCODE -eq 0) { node "$pilot\pilot.mjs" $rem $job --content $plan }
```

`$rem` için [yerel pilot kurulumunu](../../README.md#tek-sahne-revizyonu--yerel-pilot) kullan. Seçim komutu yeni plan adını verir. Önceki seçim planını saklamak için yeniden seçimden önce farklı bir ada taşı. MP4 değişirse hak kaydı için dosyayı yeniden doğrula. Dış kaynaklı klibi kayıtsız bir yerel klip gibi ekleme.

## 3. Sürümün atıf listesini kontrol et

Her `vN.json` içindeki `credits` sadece o sürümde kullanılan kaynakları listeler. Sahne ve varlık kimlikleri, dosya özeti, üretici, istenen atıf, kaynak sayfası, lisans ve bağlantısı, değişiklik notu, kadraj ve kare bilgileri burada tutulur. Klibin kaynak kaydı başka bir sahne düzenlendiğinde korunur. Klip kaldırılınca eski sürümün kaydı kalır ve yeni liste güncellenir.

Yayımlanacak sürümün listesinden görünür atıf hazırla. Pilot videoya yazı veya yayın açıklaması eklemez. Örnek atıf metni aşağıdadır.

> [Time-lapse of a flower blooming](https://commons.wikimedia.org/wiki/File:Time-lapse_of_a_flower_blooming.webm) — Ajith Samuel, Wikimedia Commons, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). 5–7. saniyelerden sessiz kesit alındı, 700×540 MP4’e dönüştürüldü.

## Yerel test

`node --test tools/scene-revision/sources.test.mjs` yedi çevrimdışı test çalıştırır. Anahtar veya ağ bağlantısı gerekmez. Sekizinci kontrol için yukarıdaki örnekle ilk sürümü üret. İkinci sürümde `--scene 1 --zoom 1.07` kullan. Üçüncü sürümde `{"2":null}` içeren bir planı uygula. `$env:VSC_FLOWER_JOB = $job` ayarlayıp testi tekrar çalıştır. Üç MP4’ün özetleri ve kaynak kayıtları okunur. İlk iki listede aynı atıf, son listede sıfır kayıt beklenir.
