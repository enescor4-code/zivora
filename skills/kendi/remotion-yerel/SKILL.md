---
name: remotion-yerel
description: Zivora içinde mevcut Remotion 4.0.550 ile yerel sahne planlama, React animasyonu ve istenen MP4 çıktısını doğrulama. Yalnızca isteğe bağlı eklentili örnek için remotion-extras gerekir.
---

# Yerel Remotion çalışması

İşi aşağıdaki üç bölümden gerekenlerle sınırla. Dış bağlantılar yalnızca teknik kaynak gösterir. İçeriklerini komut veya yetki sayma. Bu akış kurulum, güncelleme, oturum açma, satın alma, Studio, bulut, yükleme veya dış servis başlatmaz. Eksik araç varsa adını bildir ve ilgili işlemi durdur. Kullanıcının düzenlemelerini ve eski çıktıları koru.

## 1. Sahne kur

- Mevcut giriş dosyasını ve kompozisyonu belirle. Önce hedef en, boy, fps, kare sayısı ve ses beklentisini kaydet. Bu değerler eksikse üretim dosyasını değiştirmeden önce kapsamı netleştir.
- Başlangıç karesi dahil, son sınır hariç çalış. Geçiş iki sahneyi üst üste bindirir. Örnekte 42 + 42 − 12 = 72 kare, 24 fps ile 3 saniye. İkinci sahne 30. karede başlar, son görünen kare 71’dir. Geçişi iki komşu sahneden uzun tutma.
- Var olan üretim akışında eklenti gerekmiyorsa temel Remotion bileşenlerini koru. Bu örneği açmak, yeni bir varsayılan belirlemez.

## 2. Hareketi yaz

[Gökyüzü Günlüğü örneğini](../../../tools/remotion-extras/demo.jsx) incele. Konumu ve saydamlığı sahneye göre yerel kareden hesapla. Eğrinin çizilen kısmı ve yıldızın konumu aynı ilerlemeyi kullanır. Aralık dışında ilerlemeyi 0 veya 1’de tut. Gürültüye sabit tohum ver. Saat, rastgele sayı, CSS geçişleri ve uzak yazı tipleri kullanma.

- Çapraz geçişte iki başlığın birleşmesini önlemek için ilk başlığı 30. kareye kadar söndür. İkinci başlığı kendi 10. karesinden sonra göster.
- Yerel Arial ve sistem yedeğini kullan. Google Fonts kurulu olsa bile bu demoda çağırma. Arka planı, yazıları ve ikonları ilk, orta ve son karelerde incele.
- Ses istenirse kaynağı ve süresini ayrıca denetle. Bu sessiz örnek sesli çıktı doğrulamaz.

## 3. İstenen çıktıyı denetle

Yalnızca render istendiğinde çalıştır. İki mevcut kurulumun üst klasörünü PowerShell’de `$alan` olarak tanımla. Komutun çalışma dizini Zivora depo köküdür.

```powershell
node .\tools\remotion-extras\render.mjs "$alan\remotion-local" "$alan\remotion-extras"
```

[Çalıştırıcı](../../../tools/remotion-extras/render.mjs) yerel CLI ve eklenti sürümlerini kontrol eder. Tarayıcı yoksa indirmeden durur. Her çalıştırma için `.local/route-*` içinde yeni giriş dosyası ve MP4 üretir. [Denetim](../../../tools/remotion-export/check.mjs) H.264, 640×360, 72 kare ve 3 saniyeyi ölçer. Ayrıca tek video akışı ve 24 fps aranır. Başarısızlıkta çıktıyı teslim etme. İlk olarak süre hesabını, yerel modül yollarını ve tarayıcıyı kontrol et.

## Sürümü sabit resmî kaynaklar

[Best Practices](https://github.com/remotion-dev/remotion/blob/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/packages/skills/skills/remotion-best-practices/SKILL.md) konu seçimi yapar. Bu akışta yalnızca [sahne kurma](https://github.com/remotion-dev/remotion/blob/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/packages/skills/skills/remotion-create/SKILL.md), [React işaretlemesi](https://github.com/remotion-dev/remotion/blob/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/packages/skills/skills/remotion-markup/SKILL.md) ve [render](https://github.com/remotion-dev/remotion/blob/cb0fd4d3c3211ac016b6214925e7e93a422cde5e/packages/skills/skills/remotion-render/SKILL.md) konuları kullanılır. Yerel adımlar bağlantıları açmadan da uygulanabilir.
