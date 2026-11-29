# Dalga: ruh haline göre yeni müzik keşfi (tasarım)

Tarih: 2026-11-29 · Durum: taslak, kullanıcı onayı bekleniyor

## Amaç ve neden

Kullanıcı yeni müzik bulamıyor. Spotify aynı şeyleri tekrar etmiyor ama önerdikleri **ilgisini çekmiyor, heyecanlandırmıyor**.
Bir de öneriler **o anki ruh haline uymuyor**: sabah enerjik dinlerken birden hüzünlü bir şarkı giriyor.

Dalga iki şeyi aynı anda yapar:
1. Kullanıcının **hiç bilmediği** sanatçılardan, zevkinden kopmadan ama onu bilerek biraz dışarı çeken öneriler bulur.
2. Bu önerileri **seçilen ruh haline sadık** tek bir seçkiye dizer. Seçkinin içinde ruh hali bozulmaz.

Başarı: Kullanıcı sabah uygulamayı açar, tek dokunuşla (ya da hiç dokunmadan) bir seçki alır, Spotify'da dinler.
Seçkide tanıdığı sanatçı yoktur, ruh halini bozan şarkı yoktur, birkaç tanesi "bu ne ya, güzelmiş" dedirtir.

Bu, eski "Müzik Keşif" fikrinin devamı değil, sıfırdan yeni bir ürün. Eski uygulama dosyaları kaldırılır.

## Hedefler

- Ruh hali seçimi: **Enerjik, Neşeli, Odak, Sakin, Hüzünlü** (5 ruh hali).
- Açılışta saate göre bir ruh hali tahmini; tek dokunuşla değiştirilebilir.
- "Keşif cesareti" ayarı, 3 kademe: **Yakın · Komşu · Uzak** (aşağıda tanımlı).
- Sonuç uygulamada liste olarak görünür ve **Spotify'da bir çalma listesine** yazılır. Kullanıcı dinlemeyi Spotify'da yapar.
- Her şarkıya 👍 / 👎. Beğeniler sonraki seçkileri etkiler, 👎 verilen sanatçı bir daha gelmez.
- Telefonda ana ekrana eklenebilir (PWA), masaüstünde de çalışır.

## Hedef olmayanlar

- Uygulama içinden Spotify'ı kontrol etmek (çal / atla / kuyruk). Spotify'ın bu yetkisi Premium istiyor ve gereksiz karmaşıklık katıyor.
- Uygulama mağazası sürümü, sunucu, kullanıcı hesabı, sosyal özellikler, başka kullanıcılar için ayar ekranı.
- Kullanıcının ruh halini otomatik algılamak (son dinlenenlerden çıkarım vb.).

## Başarısızlık sayılacak durumlar (anti-hedefler)

- Seçkide ruh haline açıkça ters düşen bir şarkı olması (enerjik seçkide hüzünlü/yavaş bir parça).
- Kullanıcının zaten dinlediği bir sanatçının önerilmesi.
- "Sevdiğin sanatçının en ünlü benzeri" tarzı, tahmin edilebilir ve sıkıcı öneriler (Spotify'ın yaptığının aynısı).
- Seçki hazırlanırken uzun bekleme: hedef 30 saniyenin altında.
- Sıradan "yapay zekâ yapmış" görünüm. Arayüz karakterli olmalı (tasarım aşamasında `frontend-design` kullanılacak).

## Kısıtlar

- **Spotify ruh hali verisi vermiyor.** Yeni uygulamalar için `audio-features` (enerji, pozitiflik, tempo), `recommendations` ve `related-artists` kapalı.
  Ruh hali ve benzerlik bilgisi **Last.fm**'den gelir. Spotify yalnızca: giriş, kullanıcının dinleme geçmişi, şarkıyı bulma (arama), çalma listesi yazma.
- **Spotify geliştirici modu:** Uygulama yalnızca Spotify panelinde izin verilen hesaplarda çalışır. Tek kullanıcı için sorun değil.
- **Redirect URI** HTTPS olmalı; yerelde yalnızca `http://127.0.0.1:<port>/` (localhost değil).
- **Sunucu yok:** Tüm mantık tarayıcıda. Anahtarlar (Spotify Client ID, Last.fm API key) kullanıcının tarayıcısında saklanır.
  Spotify Client ID gizli bilgi değildir (PKCE); Last.fm anahtarı da istemci tarafında kullanılmak üzere tasarlanmıştır.
- **Yayın:** GitHub deposu gizli, bu yüzden GitHub Pages yerine ücretsiz Cloudflare Pages ya da Netlify.
- Derleme adımı yok, dış bağımlılık yok (düz HTML/CSS/JS, ES modülleri).

## Yaklaşımlar

1. **Telefona kurulabilen, sunucusuz web uygulaması (PWA)** ← seçilen.
   Hızlı biter, para gerektirmez, telefonda uygulama gibi durur. Eksi: arka planda veri toplayamaz, her seçkide Last.fm'e canlı sorar.
2. **Gerçek mobil uygulama:** mağaza onayı, geliştirici hesabı ücreti, haftalarca iş. Tek kişilik araç için değmez.
3. **Sunuculu web sitesi:** şarkıların ruh hali etiketlerini önbelleğe alır, daha hızlı ve isabetli olur. Ama barındırma ve bakım yükü getirir. İleride gerekirse geçilebilir.

Kullanıcı nasıl yapılacağını bize bıraktı. 1. yol, hızı ve sıfır maliyeti nedeniyle seçildi.

## Nasıl çalışır

### Ruh hali

- **Saate göre varsayılan** (yerel saat): 06–11 Enerjik · 11–17 Odak · 17–22 Neşeli · 22–06 Sakin.
  Hüzünlü hiçbir zaman otomatik seçilmez, yalnızca kullanıcı seçer.
- Kullanıcı ruh halini değiştirirse bu seçim o oturum boyunca geçerli kalır.

### Ruh hali ↔ Last.fm etiketleri

Her ruh hali için **istenen etiketler** ve **yasak etiketler** listesi vardır. Örnek (son liste uygulayıcıya kalır):

| Ruh hali | İstenen (örnek) | Yasak (örnek) |
|---|---|---|
| Enerjik | energetic, upbeat, dance, party, workout, driving | sad, melancholic, slow, mellow, ambient, sleep |
| Neşeli | happy, feel good, summer, fun, sunny | sad, melancholic, dark, depressing |
| Odak | instrumental, focus, study, post-rock, ambient, lo-fi | party, aggressive, screamo |
| Sakin | chill, mellow, calm, relaxing, acoustic, dreamy | aggressive, party, hardcore, metal |
| Hüzünlü | sad, melancholic, heartbreak, rainy day, bittersweet | party, happy, upbeat, dance |

**Ruh hali tutarlılığı kuralı** (anti-hedef 1'e karşı):
- Bir şarkı seçkiye girmek için **şarkının kendi etiketlerinden** (`track.getTopTags`) en az bir istenen etiket taşımalı ve hiç yasak etiket taşımamalı.
- Şarkının etiketi yoksa **sanatçı etiketlerine** (`artist.getTopTags`) bakılır. Sanatçı da istenen etiket taşıyorsa ve yasak etiket taşımıyorsa kabul edilir, ama sıralamada şarkı etiketli olanların gerisine düşer.
- Hiç ruh hali kanıtı olmayan şarkı seçkiye **girmez**. Az ama tutarlı seçki, kalabalık ama tutarsız seçkiden iyidir.

### Keşif cesareti

Başlangıç noktası: kullanıcının Spotify'daki en çok dinlenen sanatçıları (son 6 ay) ve şarkıları.
"Bilinen sanatçılar" kümesi: en çok dinlenenler + son dinlenenler + beğenilen şarkılardaki sanatçılar. Bu kümedeki hiçbir sanatçı önerilmez.

- **Yakın:** Sevdiği sanatçılara Last.fm'de benzeyen (`artist.getSimilar`) ama bilinmeyen sanatçılar.
- **Komşu (varsayılan):** Benzer sanatçıların benzerleri (ikinci halka). Ayrıca kullanıcının türlerine komşu, sık dinlemediği türlerden (`tag.getSimilar` / `tag.getTopArtists`) sanatçılar.
- **Uzak:** Kullanıcının türlerinden bağımsız olarak doğrudan ruh hali etiketlerinden (`tag.getTopArtists` / `tag.getTopTracks`) gelen sanatçılar. Kullanıcının zevkine yalnızca 👍 geçmişi bağlar.

**Heyecan için az bilinirlik** (anti-hedef 3'e karşı): Last.fm dinleyici sayısı yüksek "zaten herkesin bildiği" sanatçılar geri planda kalır.
Kademe arttıkça daha az bilinen sanatçılar öne çıkar. Kesin eşikler uygulayıcıya kalır.

### Seçki

- Varsayılan 30 şarkı, sanatçı başına en fazla 2 şarkı, aynı sanatçı art arda gelmez.
- Sıralama: ruh hali kanıtının gücü + beğeni geçmişiyle uyum + az bilinirlik.
- Spotify'da her ruh hali için **tek bir çalma listesi** tutulur: "Dalga · Enerjik", "Dalga · Sakin" vb.
  Yeni seçki hazırlanınca o listenin içeriği **değiştirilir** (yeni liste yığılmaz). Liste gizli (private) oluşturulur.
- Uygulamada her şarkının yanında 30 saniyelik dinleme için Spotify embed oynatıcı ve "neden önerildi" satırı bulunur
  (ör. "Bon Iver'a benzeyen bir sanatçı · #melancholic").

### Geri bildirim

- 👍: sanatçı "beğenilenler"e eklenir; sonraki seçkilerde bu sanatçılar da benzerlik başlangıç noktası olur.
- 👎: sanatçı bir daha önerilmez; seçkiden ve Spotify listesinden hemen çıkarılır.
- Geri bildirim tarayıcıda (`localStorage`) saklanır.

## Ekranlar

**İlk kurulum** (bir kerelik): Spotify uygulaması oluşturma ve Last.fm anahtarı alma adımları, iki giriş alanı, "Spotify ile bağlan".

**Ana ekran:**

```
┌───────────────────────────────┐
│  DALGA              ☰         │
│                               │
│  Şu an: ENERJİK  (sabah)      │
│  [Enerjik][Neşeli][Odak]      │
│  [Sakin][Hüzünlü]             │
│                               │
│  Keşif:  Yakın ─●─── Uzak     │
│                               │
│     [  Dalgamı yap  ]         │
│                               │
│  ── Son seçki · 28 şarkı ──   │
│  ▶ Şarkı adı — Sanatçı  👍 👎 │
│    Bon Iver'a benzer · #chill │
│  ▶ ...                        │
│                               │
│  [Spotify'da aç ↗]            │
└───────────────────────────────┘
```

Görsel yön (renk, yazı tipi, ruh haline göre değişen tema vb.) uygulayıcıya kalır; `frontend-design` becerisiyle belirlenir.

## Kararlaştırılanlar (kullanıcı onayladı ya da bize bıraktı)

- Yeni ürün; eski Müzik Keşif dosyaları kaldırılır. Depo (`unalarda013-svg/muzik-kesif`) ve beceri ayarları kalır.
- Ruh hali: saate göre tahmin + tek dokunuşla değiştirme. *(Kullanıcı bize bıraktı, bizim seçimimiz.)*
- Platform: sunucusuz PWA, dinleme Spotify uygulamasında. *(Kullanıcı bize bıraktı, bizim seçimimiz.)*

## Uygulayıcıya kalanlar

- Ruh hali etiket listelerinin son hali ve eşikler, dinleyici sayısı eşikleri, sıralama ağırlıkları.
- Last.fm isteklerinde eşzamanlılık sınırı ve önbellekleme (ör. etiket sonuçlarını `localStorage`'da bir gün tutmak).
- Dosya yapısı. Ancak saf mantık (ruh hali eşleme, saat → ruh hali, tutarlılık kuralı, sıralama) ağ kodundan ayrı modüllerde olmalı
  ve `node --test` ile birim testleri yazılmalı.
- Görsel tasarım, PWA manifest ve simge.
- Yayın platformu seçimi (Cloudflare Pages veya Netlify) ve kurulum talimatı.
- Eski Spotify giriş (PKCE) kodu yeniden kullanılabilir.
