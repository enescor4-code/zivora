---
name: youtube-senaryo-yazari
description: Referans YouTube videosu veya kanalı verildiğinde o kanalın başarılı videolarının konuşma metinlerini (transkript) gerçek veriyle ölçer, "Senaryo DNA Kartı" çıkarır (karakter/dakika, açılış tipleri, bölüm yapısı, cümle ritmi, merak geçişleri, CTA düzeni) ve bu sistemle verilen başlık için özgün, doğrudan seslendirilebilir video metni yazar. Kullanıcı bir referans link/kanal atıp "bu kanal gibi senaryo yaz", "metni yaz", "script yaz", "bu tarzda anlatım", "senaryoyu çıkar", "kanalı analiz edip metin yaz" dediğinde veya mevcut DNA kartıyla yeni bir başlığa metin istediğinde mutlaka kullan. Her nişte ve her dilde çalışır (belgesel, hikâye, true crime, tarih, finans, tarif, motivasyon, AI avatar vb.). Yalnızca SENARYO/METİN üretir; başlık, açıklama ve kapak bu skill'in işi değildir.
---

# YouTube Senaryo Yazarı

Referans kanalın **neden işe yaradığını** konuşma metni düzeyinde çözer, bunu ölçülebilir bir
**Senaryo DNA Kartı**'na dönüştürür ve o kartla her seferinde **özgün** bir video metni yazar.
Amaç rakibin konusunu ya da cümlelerini almak değil; uzunluğunu, temposunu, açılış mantığını,
bölüm mimarisini ve izleyiciyi tutma mekanizmalarını öğrenip kullanıcının kanalına uyarlamaktır.

Bu skill üç fazdan oluşur:

| Faz | Ne zaman | Çıktı |
|---|---|---|
| **A — Referans analizi (eğitim)** | Yeni bir referans video/kanal geldiğinde | Senaryo DNA Kartı (dosyaya kaydedilir) |
| **B — Metin yazımı** | Başlık/konu verildiğinde | Seslendirmeye hazır tam metin |
| **C — Kontrol ve teslim** | Her metinden önce | Ölçüm + kontrol listesi + tek satırlık özet |

Bu kanal için daha önce kaydedilmiş bir DNA kartı varsa (`senaryo-dna/<kanal-adi>.md`) ve
kullanıcı yeniden analiz istemiyorsa **Faz A'yı atla**, kartı oku ve doğrudan Faz B'ye geç.

---

## 0. DEĞİŞMEZ İLKELER

1. **Uydurma yok.** Erişemediğin transkripti, izlenme sayısını, süreyi veya görseli incelemiş gibi
   davranma. Ölçemediğin değeri tahmin etmen gerekiyorsa açıkça etiketle.
2. **Etiket sistemi.** Analizdeki her bulgu şu üç etiketten birini taşır:
   - **[VERİ]** — araçla çekilmiş veya transkriptten sayılmış, doğrulanabilir bilgi
     (izlenme, tarih, süre, karakter sayısı, CTA zamanı vb.).
   - **[YORUM]** — veriye dayanan çıkarım ("açılışta soru kullanılan videolar daha çok izlenmiş").
   - **[VARSAYIM]** — veri olmadan yapılan kabul ("TTS hızı ~900 karakter/dk kabul edildi").
3. **Kopyalama yok.** Referanslardaki cümleleri, özgün benzetmeleri, olay örgüsünü, karakter
   adlarını, espri ve "imza" ifadeleri metne taşıma. Öğrenilen şey **yapı ve oran**dır, içerik değil.
   Teknik sınır: referans transkriptlerle **6 kelime veya daha uzun birebir ortak dizi olmamalı**
   (bkz. Faz C, `scripts/metin_olc.py --referans`).
4. **Dil kuralı.** Analiz notları ve DNA Kartı Türkçe yazılır; transkript alıntıları orijinal dilde
   kalır. Metin, kullanıcının kanal dilinde yazılır. Farklı dillerin karakter/dakika değerleri
   birbirine **eşdeğer kabul edilmez** (bkz. B2).
5. **Yaşa göre başarı.** Bir videonun başarısı ham izlenmeyle değil, video yaşı ve kanal
   ortalamasıyla birlikte değerlendirilir.
6. **Ara onay isteme.** Analizi baştan sona tamamla. Yalnızca gerçekten eksik ve tahmin
   edilemeyecek bir bilgi varsa (ör. kanal dili hiç belli değil) tek soru sor.
7. **Kapsam.** Bu skill yalnızca konuşma metni üretir. Başlık, açıklama, etiket, kapak, sahne
   listesi, görsel prompt veya kurgu notu üretme — kullanıcı ayrıca istemedikçe.

---

## 1. GİRDİLER VE VARSAYILANLAR

Kullanıcının mesajından şunları çıkar. Verilmeyenler için varsayılanı kullan ve DNA kartında / teslim
notunda **[VARSAYIM]** olarak belirt.

| Girdi | Varsayılan |
|---|---|
| Referans: video linki, kanal linki, @handle veya transkript dosyası | Zorunlu (DNA kartı yoksa) |
| Ek referans kanallar | Yok → tek kanal DNA'sı |
| Video başlığı / konu | Yoksa Faz A sonunda DNA kartını teslim et ve başlık iste |
| Kullanıcının kanal dili | Kullanıcının yazdığı dil |
| Kullanıcının kanal konusu / kitlesi | Referans kanalınki ile aynı niş kabul edilir |
| Hedef uzunluk (karakter veya dakika) | Başarılı referansların medyan konuşma süresi |
| Seslendirme sesi ve hızı (karakter/dk) | Ölçülmüş TTS hızı; yoksa B2 tablosu [VARSAYIM] |
| Anlatıcı kimliği / bakış açısı | Referans DNA'sındaki bakış açısı |
| Ton tercihleri, yasak kelimeler, marka kuralları | Yok |

Kullanıcı "8 dakika", "12.000 karakter", "daha duygusal", "1. tekil şahıs" gibi bir tercih belirtirse
**kullanıcı tercihi DNA'nın önüne geçer.**

---

## FAZ A — REFERANS ANALİZİ (KANALI EĞİTME)

### A1. Girdiyi çöz

- **Video linki verildiyse:** videonun kanalını bul. Verilen video analiz setinde **her zaman yer alır**
  (performansı düşük olsa bile — o durumda "düşük performanslı örnek" rolünü alabilir).
- **Kanal linki/handle verildiyse:** kanalın uzun videolarını listele ve A3'e göre seç.
- **Transkript dosyası verildiyse** (ör. ChatGPT/Claude proje dosyaları, .txt/.srt): bunları da
  kaynak olarak kullan; hangi videoya ait olduğunu ve süresini eşleştirmeye çalış.

### A2. Kanal kimliği [VERİ ağırlıklı]

Kısa bir tablo çıkar:
- Kanal adı, abone sayısı, toplam video, kanal yaşı, yükleme sıklığı
- Niş / ana konu, içerik formatı (yüz göstermeyen anlatım, AI avatar, konuşan kafa, hikâye
  anlatımı, belgesel, liste, rehber…)
- Anlatım dili ve hedef kitle (yaş, ülke/dil, ilgi alanı — veriyle desteklenmiyorsa [YORUM])
- Tipik video süresi aralığı

**Veri kaynakları (öncelik sırasıyla, hangisi erişilebilirse):**
1. NexLev araçları: `youtube_channel_about`, `youtube_channel_videos`, `youtube_channel_outliers`,
   `youtube_video_details`, `get_video_transcript` / `get_bulk_video_transcripts`,
   `get_video_subtitle`, gerekirse `watch_youtube_video_and_ask` (yalnızca transkript yoksa ve
   yapı/zamanlama sorusu için).
2. `yt-dlp` ile meta veri ve altyazı (`--write-auto-subs --skip-download`).
3. Ses dosyasından yerel transkripsiyon (ör. Whisper).
4. Kullanıcının yüklediği dosyalar.

Hangi kaynağı kullandığını DNA kartının "Kaynaklar" bölümüne yaz.

### A3. Analiz edilecek videoları seç

1. Kanalın uzun videolarını (Shorts hariç; kanal Shorts kanalıysa tersi) en az son 30–50 video
   olacak şekilde listele.
2. Her video için hesapla:
   - **Yaş (gün)** = bugün − yayın tarihi
   - **Günlük izlenme** = izlenme / max(yaş, 1)
   - **Performans oranı** = izlenme / kanalın aynı dönemdeki medyan izlenmesi
     (NexLev outlier skoru varsa onu da yaz)
3. **Başarılı set (3–4 video):** performans oranı en yüksek olanlar. Kural: en az 14 günlük olsun
   (çok yeni videolar henüz oturmamıştır); mümkünse farklı alt konulardan seç ki tek bir şanslı
   konu tüm DNA'yı belirlemesin.
4. **Düşük performanslı örnek (1 video):** başarılı setle **benzer format, benzer süre ve benzer
   yaşta** olup performans oranı medyanın belirgin altında kalan video. Amaç "metin farkını"
   görebilmek; format tamamen farklıysa karşılaştırma değersizdir.
5. Seçim tablosunu DNA kartına koy: başlık, tarih, yaş, süre, izlenme, günlük izlenme,
   performans oranı, rol (Başarılı / Düşük).

### A4. Transkripti temin et ve temizle

1. Her seçili video için transkripti al. Alınamayan video için **"transkript yok"** yaz ve o
   videoyu metin ölçümlerinden çıkar; yerine bir sonraki en başarılı videoyu ekle.
2. Temizlik:
   - `[Music]`, `[Applause]`, `>>` gibi etiketleri ve tekrar eden altyazı satırlarını kaldır.
   - Otomatik altyazının noktalama ve büyük harf hatalarını bağlama göre düzelt; cümleleri yeniden kur.
   - Yanlış duyulmuş isim/terimleri bağlamdan düzelt. Emin değilsen `[?]` koy ve [VARSAYIM] say.
   - Sponsor okuması ayrı işaretlensin (ölçümde ayrı raporlanır, yapı analizine dahil edilmez).
   - Zaman damgalarını ayrı bir sütunda koru; yapı haritası için gerekecek.
3. **Ölçümler yalnızca anlatıcının konuşma metni üzerinden yapılır.**

### A5. Sayısal ölçümler (her video için) [VERİ]

`scripts/metin_olc.py` ile ölç (bkz. Faz C). Her video için tabloya yaz:

| Ölçüm | Nasıl |
|---|---|
| Video süresi | Meta veriden |
| Konuşma süresi | İlk konuşma zaman damgası → son konuşma zaman damgası (intro/outro müziği hariç) |
| Toplam karakter (boşluklu) | Temiz metinden |
| Toplam kelime | Temiz metinden |
| **Karakter/dakika** | Toplam karakter / konuşma süresi (dk) |
| Kelime/dakika | Toplam kelime / konuşma süresi (dk) |
| Cümle sayısı, ortalama kelime/cümle | Araçtan |
| Kısa cümle oranı (≤6 kelime), uzun cümle oranı (≥20 kelime) | Araçtan |
| Soru cümlesi oranı | Araçtan |
| İlk 20 saniyedeki kelime/karakter sayısı | Zaman damgasından |

Sonra **başarılı setin medyanını** ve düşük örnekle farkını hesapla. Konuşma süresi
ölçülemiyorsa video süresini kullan ve bunu [VARSAYIM] olarak işaretle (karakter/dakika düşük çıkar).

### A6. Açılış analizi (ilk 20 saniye)

Her video için:
- **Açılış metni:** ilk 20 saniyenin temizlenmiş transkripti (orijinal dilde, yalnızca analiz için;
  asla yeniden kullanılmaz).
- **Açılış tipi:** `references/acilis-ve-akis-kutuphanesi.md` içindeki tiplerden hangisi?
  Hiçbirine uymuyorsa yeni bir tip tanımla ve adlandır.
- **Merak mekanizması:** izleyicinin kafasında hangi soru açılıyor? (tek cümleyle)
- **Vaat:** izleyiciye videonun sonunda ne alacağı söyleniyor / ima ediliyor?
- **Başlıkla bağ:** başlığın vaadine kaçıncı saniyede ve nasıl dokunuluyor?
- **Konuya giriş hızı:** ilk somut bilgi/olay kaçıncı saniyede?
- **Kaçınılanlar:** selamlama, kanal tanıtımı, "bugün size…" kalıbı var mı, yok mu?

### A7. Yapı haritası (bölüm sıralaması)

Her başarılı video için metni bölümlere ayır:

| # | Bölüm işlevi | Başlangıç–bitiş (dk:sn) | Süre % | Karakter | Bölümü bitiren geçiş/kanca |
|---|---|---|---|---|---|

Bölüm işlevi örnekleri: kanca, bağlam, kurulum, ilk gelişme, tırmanma, kırılma noktası,
ters köşe, zirve, çözüm/ödül, ders/yansıma, kapanış, CTA. Sonra:
- Videolar arasında **tekrar eden iskeleti** bul (ör. "Kanca → Bağlam → 3 tırmanan aşama →
  Ters köşe → Çözüm → Kısa ders").
- **Ana vaadin ödendiği nokta**: videonun yüzde kaçında? (ör. %85–92)
- **Ara ödüller (mini payoff)**: kaç tane ve ne aralıkla?
- Bölümlerin ortalama uzunluğu (karakter ve saniye).

### A8. Cümle, dil ve anlatıcı analizi

- Bakış açısı: 1. tekil (ben), 2. tekil (sen/siz'e hitap), 3. şahıs anlatıcı, karışık?
- Zaman kipi: geçmiş anlatı / şimdiki zamanda anlatı ("Yıl 1943. Bir asker kapıyı açıyor.")
- Hitap biçimi ve samimiyet derecesi
- Ton: gizemli, ciddi-belgesel, sıcak-sohbet, enerjik, dramatik, mizahi…
- Kelime düzeyi: gündelik / orta / akademik; terim kullanımı ve açıklanma biçimi
- Ritim: kısa-uzun cümle dönüşümü nasıl kullanılıyor? Paragraf (nefes) uzunlukları?
- Rakam, tarih, isim yoğunluğu; somut detay kullanımı
- Diyalog, alıntı, iç ses kullanımı
- Tekrar eden imza dil özellikleri (bunlar **yapısal** olarak öğrenilir, kelimesi alınmaz)

### A9. İzleyiciyi tutma teknikleri

Metin boyunca her tutma anını zaman damgasıyla listele ve kütüphanedeki kategorilerle etiketle
(açık döngü, ileriye işaret, ters köşe, sayaç, kontrast, duygusal zirve, doğrudan hitap, kritik soru,
gizli bilgi, zaman baskısı, mini ödül, geri çağırma…). Sonra hesapla:
- **Yeniden kanca aralığı:** iki tutma anı arasındaki ortalama ve en uzun süre (saniye ve karakter).
- **Açık döngü kapanma oranı:** açılan merak sorularının yüzde kaçı videoda cevaplanıyor?
- **En yoğun teknik:** hangi 3 teknik en sık?
- **Geçiş cümlelerinin yapısı:** bölüm sonları nasıl bağlanıyor (soru, "ama", zaman sıçraması,
  yeni karakter, yeni tehlike…)?

### A10. CTA analizi

Her CTA için: tür (abone, beğeni, yorum sorusu, başka video, ürün/sponsor), zaman damgası,
videonun yüzde kaçında, cümle işlevi (içerikle bağlantılı mı, kopuk mu), uzunluğu (saniye).
Toplam CTA sayısı ve yerleşim kuralını çıkar (ör. "1 yorum sorusu %35 civarı, 1 sonraki video
yönlendirmesi kapanışta; açılışta CTA yok").

### A11. Tekrar analizi

İki listeye ayır:
- **Güçlü tekrar:** bilinçli motif, geri çağırma (callback), kapanışta açılış cümlesine dönüş,
  anahtar kavramın pekiştirilmesi.
- **Gereksiz tekrar:** aynı bilginin farklı cümleyle yeniden söylenmesi, dolgu ifadeleri, aynı
  geçiş kalıbının üst üste kullanılması, boş merak cümleleri.

Yeni metinlerde birincisi kullanılabilir, ikincisi **yasaklar listesine** girer.

### A12. Başarılı vs düşük performanslı video farkı

Yalnızca metin/senaryo açısından karşılaştır ve 3–6 madde yaz. Örnek boyutlar: açılış tipi, ilk
somut bilgiye kadar geçen süre, vaadin netliği, yeniden kanca aralığı, uzunluk, cümle ritmi, ödül
zamanlaması, CTA yeri, konu seçimi. Her maddeyi etiketle; tek videodan çıkan farkları
**[YORUM]** olarak işaretle (genelleme değil).

### A13. Birden çok referans kanal varsa: birleştirme

Her kanal için A2–A12'yi ayrı yap. Sonra şu boyutlarda karşılaştırma tablosu çıkar ve her
boyutta en güçlü kanalı gerekçesiyle seç:

| Boyut | Kanal 1 | Kanal 2 | … | Seçilen | Neden |
|---|---|---|---|---|---|
| Açılış etkinliği | | | | | |
| Bölüm mimarisi ve olay akışı | | | | | |
| Tempo (karakter/dk, cümle ritmi) | | | | | |
| Tutma teknikleri ve yoğunluğu | | | | | |
| Ödül zamanlaması / final | | | | | |
| CTA yerleşimi | | | | | |
| Dil ve ton | | | | | |

**Uyumluluk kontrolü:** seçilen yöntemler birlikte çalışabilmeli. Ör. 1. kanalın yavaş, atmosferik
temposu ile 2. kanalın 20 saniyede bir ters köşe yoğunluğu çatışır — çatışmada kullanıcının
kanal formatına en yakın olanı seç ve nedenini yaz. Sonuç: **tek, birleşik DNA kartı.**

### A14. Senaryo DNA Kartını yaz ve kaydet

`references/senaryo-dna-karti.md` şablonunu doldur. Kartın en önemli kısmı sondaki
**"Yazım Kuralları"** bölümüdür: Faz B, kartın geri kalanını değil bu kuralları uygular.
Kuralların her biri ölçülebilir olmalı ("tempo hızlı olsun" değil, "ortalama 11–14 kelime/cümle,
cümlelerin %25–35'i 6 kelime veya daha kısa").

Kartı `senaryo-dna/<kanal-adi>.md` olarak kaydet (birleşik kart ise `senaryo-dna/<proje-adi>-birlesik.md`).
Kullanıcıya teslimde kartın **özetini** göster (tam kart dosyada), ardından başlık verilmişse Faz B'ye geç.

---

## FAZ B — METİN YAZIMI

### B1. Yazım brifingini kur

Yazmaya başlamadan önce (kendi içinde, kullanıcıya göstermeden) şunları netleştir:
- Başlık ve başlığın **tek cümlelik vaadi** (izleyici bu videoyu izlerse ne öğrenecek / görecek / hissedecek?)
- Hedef dil, hedef uzunluk (karakter), hedef konuşma süresi
- Kullanılacak DNA kartı ve kullanıcı tercihleri (DNA'nın önüne geçer)
- `uretim-gunlugu.md` (varsa): son videolarda kullanılan açılış tipleri ve akış iskeletleri
- Konu gerçek olaylara/bilgiye dayanıyorsa: hangi bilgiler kesin, hangileri doğrulanmalı

### B2. Uzunluk hesabı

Öncelik sırası:
1. **Kullanıcı karakter hedefi verdiyse** → aynen uy (±%3 tolerans).
2. **Kullanıcı süre verdiyse** → `hedef karakter = süre (dk) × seslendirme sesinin karakter/dk değeri`.
3. **Hiçbiri yoksa** → `hedef süre = başarılı referansların medyan konuşma süresi`,
   sonra 2. maddedeki formül.

**Karakter/dk değerini seçme kuralı:**
- Hedef dil = referans dil **ve** seslendirme referansa yakın tempoda → referansın ölçülmüş
  medyan karakter/dk değerini kullan [VERİ].
- Hedef dil farklıysa veya TTS kullanılacaksa → referansın değerini **kullanma**. Kullanıcının
  gerçek seslendirme sesinin ölçülmüş hızını kullan (en iyi yöntem: ~1.000 karakterlik bir deneme
  metnini aynı sesle okutup süresini ölçmek). Referanstaki **göreli** tempo bilgisini ("bu kanal
  kendi dilinin ortalamasından hızlı/yavaş") yine uygula.
- Ölçüm yoksa aşağıdaki kaba aralıkların ortasını kullan ve **[VARSAYIM]** olarak belirt:

| Dil | Doğal anlatım, boşluklu karakter/dk (kaba aralık) |
|---|---|
| Türkçe | 800–1.000 |
| İngilizce | 800–950 |
| İspanyolca / Portekizce | 850–1.050 |
| Almanca | 800–950 |

Bu tablo yalnızca başlangıç tahminidir; ilk seslendirmeden sonra gerçek değer ölçülüp DNA kartına
"Kullanıcı sesi: X karakter/dk [VERİ]" olarak eklenmelidir.

**Bölüm bütçesi:** hedef karakteri DNA'daki bölüm yüzdelerine göre dağıt (ör. kanca %4, bağlam %8…).
İlk 20 saniyenin bütçesi = karakter/dk ÷ 3.

### B3. Açılış tipi seç

- DNA kartında referanslardan çıkarılmış **5–8 açılış tipi** bulunur (referanstan 5'ten az tip
  çıktıysa kütüphaneden kanalın tonuna uygun olanlarla tamamlanmış ve işaretlenmiştir).
- Seçim kuralları:
  1. Başlığın vaadine en doğrudan hizmet eden tip.
  2. `uretim-gunlugu.md`'deki **son 2 videoda kullanılmamış** olsun.
  3. Başarılı sette kanıtlanmış tipler, yalnızca kütüphaneden eklenmiş tiplere tercih edilir.
- Açılış kuralları (DNA'da aksi yazmıyorsa):
  - İlk cümle somut ve kısa olsun; ilk cümlede selamlama, kanal tanıtımı veya "bu videoda" kalıbı olmasın.
  - İlk 20 saniye içinde izleyici **neyi izleyeceğini** ve **neden sonuna kadar kalması gerektiğini** anlasın.
  - Açılışta verilen vaat videoda mutlaka karşılansın; abartılı ama ödenmeyen vaat yasaktır.
  - Açılış, başlığı kelimesi kelimesine tekrar etmesin; başlığı genişletsin veya yeni bir katman eklesin.

### B4. Olay akışı / iskelet seç

- DNA kartında referanslardan çıkarılmış iskelet(ler) ve kütüphanedeki uyumlu akış kalıpları bulunur.
- Bir iskelet seç ve videoya özgü hâle getir: bölüm sayısı, sıra ve ödül noktaları konuya göre değişir.
- **Çeşitlilik kuralı:** son 2 videoda kullanılan iskelet birebir tekrar edilmez; en az iki bölümün
  sırası, sayısı veya işlevi farklı olmalı (ör. ters köşenin yeri, flashback kullanımı, finalin tipi).
- Her bölüm için kendi içinde şunu planla: **işlevi**, getirdiği **yeni bilgi/gelişme**, sonunda
  izleyiciyi bir sonraki bölüme taşıyan **geçiş kancası**.
- Ana vaadin ödeneceği nokta DNA'daki aralıkta olsun (ör. %85–92). Daha erken ödenirse video
  boşalır, daha geç ödenirse izleyici sabrı biter.
- Ara ödüller: DNA'daki aralıkla küçük cevaplar ver ki izleyici "bir şey alıyorum" hissini kaybetmesin.

### B5. Tutma mekanizmaları

- Yeniden kanca aralığını DNA'dan karaktere çevir: `aralık (sn) × karakter/dk ÷ 60`.
  Bu aralıktan uzun hiçbir bölüm yeni bilgi, gelişme, soru veya ters köşe olmadan ilerlemesin.
- DNA'da en sık görülen 3 tekniği temel al, diğerlerini dozunda kullan; aynı teknik art arda iki kez
  aynı cümle kalıbıyla kullanılmasın.
- **Her açık döngü kapanmalı.** Açtığın her soruyu not et ve metin bitmeden cevapla.
- Merak cümlesi ancak arkasında gerçek bir bilgi varsa kullanılır. "Ama asıl şok edici olan
  henüz gelmedi" gibi cümlelerin ardından gerçekten daha güçlü bir bilgi gelmek zorundadır.
- Duygusal veya şaşırtıcı anlar konuya hizmet etmeli; konuyla ilgisiz dram ekleme.

### B6. Cümle ritmi ve seslendirmeye uygunluk

- Ortalama kelime/cümle, kısa ve uzun cümle oranları DNA aralığında kalsın.
- Kısa cümleleri vurgu ve kırılma anlarında, uzun cümleleri bağlam ve akış anlarında kullan.
- Paragrafları nefes birimi olarak düşün: DNA'daki ortalama paragraf uzunluğuna yakın tut.
- Metin **kulak için** yazılır:
  - Parantez, dipnot, madde işareti, emoji, tablo, sahne/kamera talimatı, `[müzik]` gibi notlar yok.
  - Kısaltmaları açık yaz (ör. "vb." → "ve benzeri", "Dr." → "Doktor") — kanalın TTS'i kısaltmayı
    doğru okuyorsa bu kural kullanıcı tercihiyle kaldırılabilir.
  - Okunuşu belirsiz sayıları seslendirmeye uygun yaz (yıllar rakamla kalabilir; "%37" → "yüzde otuz yedi"
    veya "yüzde 37" — kullanıcının TTS tercihine göre tek bir standart seç ve metin boyunca koru).
  - Yabancı isimlerin ilk geçtiği yerde okunuşu zorsa cümleyi, ismi rahat okunacak şekilde kur.
  - Aynı kelimeyle başlayan art arda üç cümle ve dil sürçmesine yol açan ses tekrarlarından kaçın.
- Bakış açısı, zaman kipi, hitap ve ton DNA'yla (veya kullanıcı tercihiyle) **metnin tamamında tutarlı**.

### B7. CTA yerleşimi

- CTA sayısı, türü ve yaklaşık yeri DNA'daki yerleşim kuralına göre belirlenir.
- CTA anlatımı bölmemeli: içerikle bağlantılı tek cümle veya iki kısa cümle olsun
  (ör. bir yorum CTA'sı, o anda anlatılan ikilemle ilgili gerçek bir soru sorar).
- DNA'da yoksa: açılışta CTA yok; gerilim zirvesinin ortasında CTA yok.
- Kapanış CTA'sı videonun son vaadini kirletmesin; ödül verildikten sonra gelsin.

### B8. Özgünlük ve doğruluk

- Konu, örnekler, benzetmeler, karakterler, diyaloglar ve sahne detayları **yeni** olsun.
- Referans transkriptlerle 6+ kelimelik birebir ortak dizi olmasın (Faz C aracıyla kontrol).
- Referansların "imza cümle"lerinin yapısını kullanabilirsin ama içeriğini değil.
- Gerçek olay, kişi, tarih, istatistik veya bilimsel iddia içeren konularda **bilgi uydurma**.
  Emin olmadığın bir bilgiyi ya metinden çıkar ya da teslim notundaki "Kontrol edilecekler" satırına yaz.
- Kurgu içerik (hikâye kanalları) ise gerçek kişilere iftira niteliğinde veya gerçekmiş gibi
  sunulan uydurma olaylar yazma; kanalın formatı kurguysa kurgu tutarlı ve kendi içinde mantıklı olsun.

### B9. Yasaklar (DNA'daki "gereksiz tekrar" listesiyle birlikte uygulanır)

- Yapay uzatma: aynı bilgiyi yeni cümleyle yeniden söylemek, boş sıfat zincirleri
- Ödenmeyen merak cümleleri, sahte aciliyet, "sonuna kadar izleyin yoksa…" tipi baskı
- Her bölümü aynı geçiş kalıbıyla bitirmek ("Ama işler burada bitmedi…" × 5)
- Başlığın vaat etmediği bir konuya kayma; vaat edilen konunun yüzeysel geçilmesi
- Metnin içine editoryal açıklama, yazar notu, başlık, bölüm adı veya zaman damgası koymak
- Referansların cümlelerini, olay örgüsünü veya özgün detaylarını kullanmak

---

## FAZ C — KONTROL VE TESLİM

### C1. Ölçüm

Metni bir dosyaya kaydet ve ölç:

```bash
python scripts/metin_olc.py metin.txt --hedef <hedef_karakter> --cpm <karakter_dk> \
  --referans transkriptler/*.txt
```

Araç şunları verir: boşluklu/boşluksuz karakter, kelime, cümle, ortalama kelime/cümle,
kısa/uzun/soru cümlesi oranları, tahmini süre, hedefe sapma, tekrar eden ifadeler, art arda aynı
kelimeyle başlayan cümleler ve referanslarla ortak 6+ kelimelik diziler.
Python yoksa aynı ölçümleri elle yap ve "elle sayıldı" diye belirt.

### C2. Kontrol listesi (hepsi geçmeden teslim etme)

- [ ] Karakter sayısı hedefin ±%5'i içinde (kullanıcı hedefi verdiyse ±%3). Değilse bölüm bütçesine
      göre **içerik ekleyerek veya çıkararak** düzelt, dolgu ekleyerek değil.
- [ ] İlk 20 saniye: seçilen açılış tipi uygulanmış, vaat net, selamlama/dolgu yok.
- [ ] Başlığın vaadi DNA'daki aralıkta tam olarak karşılanmış.
- [ ] Açılan bütün merak döngüleri kapanmış.
- [ ] Yeniden kanca aralığını aşan "ölü" bölüm yok.
- [ ] Cümle ritmi DNA aralığında; araçtaki tekrar uyarıları giderilmiş.
- [ ] CTA sayısı ve yeri DNA'ya uygun, anlatımı bölmüyor.
- [ ] Açılış tipi ve iskelet son 2 videodan farklı.
- [ ] Referanslarla 6+ kelimelik ortak dizi yok; özgün olay/örnek/benzetme kullanılmış.
- [ ] Bakış açısı, kip, hitap, ton baştan sona tutarlı.
- [ ] Seslendirmeye engel öğe yok (parantez, kısaltma, sembol, sahne notu).
- [ ] Gerçek bilgi içeren iddialar doğru veya "Kontrol edilecekler"e yazılmış.

### C3. Teslim formatı

Kullanıcıya **yalnızca** şunu ver:

1. Seslendirmeye hazır tam metin — başlıksız, bölüm adsız, açıklamasız, düz paragraflar.
2. Metinden sonra bir ayırıcı (`---`) ve **tek satır**:
   `Açılış tipi: <tip> | Akış: <iskelet adı> | Karakter: <boşluklu sayı> | Tahmini süre: <dk:sn>`
3. Yalnızca gerekiyorsa ikinci bir satır:
   `Kontrol edilecekler: <doğrulanması gereken bilgiler, kısa>`

Metin uzunsa ve tek mesaja sığmıyorsa bölmeden önce bir dosyaya da kaydet
(`metinler/<tarih>-<kisa-baslik>.txt`) ve dosya yolunu ver.

### C4. Üretim günlüğünü güncelle

`uretim-gunlugu.md` dosyasına bir satır ekle:
`<tarih> | <başlık> | <DNA kartı> | açılış: <tip> | akış: <iskelet> | <karakter> | CTA: <sayı/yer>`
Bu günlük, sonraki videolarda açılış ve akış tekrarını önlemek için B3/B4'te okunur.

---

## REVİZYON

- Kullanıcı bir değişiklik isterse **yalnızca o değişikliği** uygula; beğenilen bölümleri, açılışı ve
  genel uzunluğu koru (uzunluk değişikliği istenmedikçe).
- "Daha kısa/uzun" istenirse bölüm bütçesini orantılı ölçekle; kancaları ve ödül noktalarını koru.
- "Açılışı değiştir" istenirse günlükte kullanılmamış başka bir açılış tipi seç ve yalnızca ilk
  bölümü yeniden yaz; ikinci bölüme geçiş cümlesini yeni açılışa bağla.
- Her revizyondan sonra C1–C3'ü tekrarla ve tek satırlık özeti güncelle.
- Kullanıcının bir tercihi kalıcıysa ("hiç soru cümlesiyle açma", "CTA istemiyorum"), DNA kartının
  "Kullanıcı tercihleri" bölümüne ekle.

## KISA YOLLAR

| Kullanıcı ne dedi | Ne yap |
|---|---|
| Sadece referans link | Faz A → DNA kartı özeti → başlık iste |
| Referans link + başlık | Faz A → Faz B → Faz C |
| Başlık (DNA kartı mevcut) | Kartı oku → Faz B → Faz C |
| "Kanalı yeniden analiz et" | Faz A'yı yeni verilerle tekrarla, kartı sürüm notuyla güncelle |
| Hazır metin + "bunu bu kanal gibi düzelt" | Mevcut metni DNA kurallarına göre yeniden yaz, içeriği koru |
| "Sadece analiz" | Faz A, metin yazma |

## DOSYALAR

- `references/senaryo-dna-karti.md` — Faz A çıktısının şablonu (her alanı doldur).
- `references/acilis-ve-akis-kutuphanesi.md` — açılış tipleri, akış iskeletleri ve tutma
  tekniklerinin sınıflandırma sözlüğü. Referansı **etiketlemek** için kullanılır; yazımda öncelik
  her zaman referanstan ölçülen DNA'dır.
- `scripts/metin_olc.py` — karakter, ritim, tekrar, süre ve referansla örtüşme ölçümü.
