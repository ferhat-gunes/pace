# PACE — Ürün Gereksinimleri Dokümanı (PRD)

> **Durum:** Sıfırdan Yeniden Tasarım Planı (Onay Bekliyor)  
> **Ürün Amacı:** Gereksiz oyunlaştırma ve özellik kalabalığından arındırılmış; kişisel alışkanlık ve disiplin yönetimini net günlük yürütme, ölçülebilir ilerleme ve küçük gruplarla ortak hesap verebilirlik üzerine kuran Türkçe, mobil-öncelikli PWA.

---

## 1. Ürün Vizyonu ve Temel İlkeler

1. **Önce Günlük Yürütme (Value-First Today):** Kullanıcı uygulamayı açtığı anda karmaşık menülerle değil, bugün yapması gereken net alışkanlıklarla karşılaşır.
2. **Sürdürülebilir Disiplin, Suçluluk Yok:** Zorunlu hesap duvarı, agresif ceza mekanikleri, "alışkanlık borcu" baskısı veya sahte konfeti patlamaları yerine; duraklatma, arşivleme ve 4+ gün ara sonrası yargısız geri dönüş desteği sunulur.
3. **Gerçek Veri Bütünlüğü:** Geçmiş tarihli kuralların bozulmaması için etkili tarihli kural versiyonlaması, çevrimdışı kuyruk ve çakışma koruması (OCC) ürünün görünmeyen omurgasıdır.
4. **Samimi Sosyal Hesap Verebilirlik:** Herkese açık küresel liderlik tabloları veya gürültülü sohbet akışları yerine; yalnızca davet edilen arkadaşlar ve küçük gruplar içinde ortak alışkanlık takibi.

---

## 2. Hedef Kullanıcı Profilleri

| Persona | Temel İhtiyaç | PACE Çözümü |
| :--- | :--- | :--- |
| **Düzen Kurmaya Çalışan Birey (Ece, 26)** | Sabah/akşam rutinlerini unutmadan, tek dokunuşla işaretlemek ve haftalık tutarlılığını görmek ister. | Auth duvarsız başlangıç, 1-tap check-in, haftalık şerit ve sakin ilerleme halkası. |
| **Ölçülebilir Hedef Tutan Kullanıcı (Mert, 31)** | Su tüketimi (2.5 L), okuma (20 sayfa) veya ekran süresi limiti (en fazla 60 dk) gibi miktarlı hedefler tutar. | Miktar (`at_least` / `at_most`) takibi, hızlı `-`/`+` adımları ve sayısal giriş. |
| **Küçük Arkadaş Grubu (3–6 Kişi)** | Birlikte kitap okuma veya yürüyüş alışkanlığını birbirini görerek ve teşvik ederek sürdürmek ister. | Davet bağlantısı, grup haftalık matrisi ve hafif teşvik/dürtme tepkileri. |

---

## 3. Mevcut PACE v1 Özellik Denetimi ve Değerlendirme Kararları

Mevcut kod tabanı (`src/`, `functions/`, `migrations/0001–0008`, `DESIGN.md`, `PRODUCT.md`) incelenerek her özelliğin kullanıcıya sağladığı gerçek değer değerlendirilmiştir:

| Mevcut Özellik / Modül (v1) | Karar | Değerlendirme ve Gerekçe |
| :--- | :--- | :--- |
| **Auth duvarsız Misafir Modu + Buluta Aktarım** (`guest-store.js`, `migrateGuestToCloud`) | **Gerekli (Koru)** | İlk açılış sürtünmesini sıfırlar; kullanıcı değer gördükten sonra onaylı aktarım ile kayıt olur. |
| **İkili (`check`) & Miktar (`quantity`: `at_least`/`at_most`) Alışkanlıklar** (`rules.js`) | **Gerekli (Koru)** | Hem basit rutinleri hem ölçülebilir/limitli hedefleri tek veri modelinde çözer. |
| **Etkili Tarihli Kural Versiyonlaması** (`habit_versions`) | **Gerekli (Koru)** | Hedef değiştiğinde geçmiş günlerin istatistiklerini bozmaz; nadir ve çok değerli bir mühendislik gücüdür. |
| **Çevrimdışı Kuyruk, OCC (`revision`) & Tombstones** (`entry-queue.js`) | **Gerekli (Koru)** | Zayıf mobil bağlantıda veri kaybını önler. |
| **Duraklatma / Arşivleme / Geri Yükleme + Comeback Banner** | **Gerekli (Koru)** | Tatil/hastalık dönemlerinde seri suçluluğunu önler. |
| **Cloudflare Pages/D1 + Web Push + Sessiz Saatler** | **Gerekli (Koru)** | Sıfıra yakın sunucu maliyeti, yüksek hız ve gece rahatsız etmeyen hatırlatmalar. |
| **JSON Yedek Dışa/İçe Aktarma** (`backup.js`) | **Gerekli (Koru)** | Kullanıcı verisinin taşınabilirliğini ve güvenini garanti eder. |
| **Takvim ve İlerleme Görünümü** (`ProgressView.jsx`) | **Geliştirilmeli** | Strova'daki gibi dönem seçici (`Hafta` / `Ay` / `Yıl`), trend alan grafiği ve 5 kademeli ısı haritası eklenmeli. |
| **Bildirimler & Hatırlatmalar** (`notifications.js`, `App.jsx` polling) | **Geliştirilmeli** | Koşulsuz 30s/60s `setInterval` polling kaldırılmalı; alışkanlık bazlı hatırlatma saati ve gruplanmış Bildirim Merkezi (`/notifications`) eklenmeli. |
| **Profil ve Gizlilik Ayarları** | **Geliştirilmeli** | `@kullaniciadi` kimliği, profil görünürlüğü, kimlerin arkadaş/grup daveti atabileceği ve engelleme yönetimi eklenmeli. |
| **Görsel Kimlik Çelişkisi** (Scrapbook vs Brutalism vs Playful) | **Değiştirilmeli** | Mevcut repoda 3 farklı görsel yaklaşım birbiriyle çelişiyor. Tek, tutarlı **PACE "Sakin İvme"** tasarım sistemi kurulmalı. |
| **Sosyal Model** (`0004 groups` vs `0007 habit_participants`) | **Değiştirilmeli** | İki parçalı eski yapı yerine net **Arkadaşlar (`friendships`) + Küçük Gruplar (`groups`) + Birleşik Davetler (`invites`)** kurulmalı. |
| **Yığınlanmış 7 Banner Karmaşası** (`src/App.jsx`) | **Değiştirilmeli** | En fazla 1 öncelikli banner + TopBar sync noktası + Sonner toast hiyerarşisine sadeleştirilmeli. |
| **Hash Routing & Monolitik API** (`#today`, `[[path]].js`) | **Değiştirilmeli** | TanStack Router (History API) ve modüler Hono + Zod + Drizzle API'ye geçilmeli. |
| **Aşırı Oyunlaştırma** (`user_gamification`: XP, Gems, Streak Freeze, `canvas-confetti`, `soundFx`) | **Kaldırılmalı** | Disiplin ve sakin odak yerine yüzeysel ödül döngüsü yaratıyor; sahte elmas/mağaza ekonomisi gereksiz karmaşıklık. |
| **`PaceMascot.jsx` (Pacey Maskotu)** | **Kaldırılmalı** | Çocuksu/oyunsu ton PACE'in yetişkin ve sade disiplin kimliğiyle çelişiyor. |
| **Ayrı `DiscoverView` Sekmesi & `FrictionMicroSurvey`** | **Kaldırılmalı** | Üst navigasyonu kalabalıklaştırıyor; hazır şablonlar doğrudan Onboarding ve Yeni Alışkanlık içinde hafif çipler olarak sunulmalı. |
| **Alışkanlık Borcu (`debt`) & Otomatik Hedef Artışı (`progression`)** | **Kaldırılmalı** | Günlük hesaplamayı karmaşıklaştırıyor ve kullanıcıya ceza/borç psikolojisi yüklüyor. |

---

## 4. Fonksiyonel Gereksinimler (`FR-01` – `FR-12`)

### 4.1 Kişisel Alışkanlık Yönetimi
- **FR-01 (Alışkanlık Oluşturma ve Düzenleme):** Kullanıcı ad (1–60 karakter), takip türü (`check` ikili veya `quantity` miktar), yön (`at_least` en az / `at_most` en fazla), hedef sayı, birim (en fazla 20 karakter), sıklık (`daily` her gün, `weekdays` seçili günler, `weekly_quota` haftada X gün) ve isteğe bağlı grup bağlantısı ile alışkanlık oluşturabilmelidir. Kural değişiklikleri `habit_versions` ile **bugünden ileriye** uygulanmalı, geçmiş günler bozulmamalıdır.
- **FR-02 (Yaşam Döngüsü):** Alışkanlıklar **Duraklatılabilir**, **Arşivlenebilir**, arşivden **Geri Yüklenebilir** veya çift onay ile **Kalıcı Silinebilir**.

### 4.2 Günlük ve Haftalık Takip
- **FR-03 (Hızlı Günlük İşaretleme):** `Bugün` (`/`) ekranında ikili alışkanlıklar tek dokunuşla tamamlanıp geri alınabilmelidir. Miktar alışkanlıkları `-1`/`+1` adım butonları ve doğrudan sayısal giriş sunmalıdır. `at_most` limit alışkanlıklarında hedef aşıldığında kırmızı/amber görsel uyarı + net metin etiketi gösterilmelidir.
- **FR-04 (Haftalık Tarih Şeridi):** Kullanıcı 7 günlük şerit (`Pzt–Paz`, kullanıcı ayarına göre Pazar başlangıçlı olabilir) üzerinde geriye dönük gün seçip eksik kaydını tamamlayabilmelidir.

### 4.3 Takvim ve İlerleme Görünümü
- **FR-05 (Takvim Isı Haritası ve Kırılım):** `/progress` ve `/habits/:id` ekranlarında son 12 haftalık/aylık 5 kademeli ısı haritası (tamamlandı, kısmi, limit aşıldı, planlanmamış/duraklatılmış, boş) sunulmalıdır. Herhangi bir güne tıklandığında o günün özeti gösterilmelidir.

### 4.4 İstatistikler ve Başarı Ölçümleri
- **FR-06 (Ölçülebilir Disiplin Metrikleri):** Dönem seçici (`Hafta`, `Ay`, `Yıl`) ile Genel Tamamlanma Oranı (`%`), Mevcut Seri (gün), En Uzun Seri (gün), Toplam Tamamlanan Gün/Check-in ve Alışkanlık Bazlı Tutarlılık Sıralaması hesaplanmalıdır. XP/Elmas/Seviye gösterilmez.

### 4.5 Hatırlatmalar ve Bildirimler
- **FR-07 (Zamanlanmış Hatırlatmalar ve Sessiz Saatler):** Kullanıcı genel günlük hatırlatma saati, alışkanlık bazlı hatırlatma saati ve `Sessiz Saatler` (örn. `22:00–08:30`) belirleyebilmelidir. Web Push izni tarayıcı tarafından reddedilirse ayarlarda net yönlendirme ve uygulama içi bildirim merkezi (`/notifications`) kesintisiz çalışmalıdır.

### 4.6 Arkadaş Ekleme ve Kullanıcı Profilleri
- **FR-08 (Kullanıcı Profilleri ve Arkadaşlık):** Kayıtlı kullanıcılar benzersiz `@kullaniciadi` (3–24 karakter, küçük harf/rakam/alt çizgi) belirleyebilir. `@kullaniciadi` ile arama yaparak arkadaşlık isteği gönderebilir, gelen istekleri kabul/reddedebilir ve arkadaşının izin verdiği profil özetini (`/users/:username`) görüntüleyebilir.

### 4.7 Ortak Alışkanlıklar ve Grup Takibi
- **FR-09 (Küçük Hesap Verebilirlik Grupları):** Kullanıcılar ad ve kısa açıklama ile grup (`/social/groups/new`) oluşturabilir. Grup içinde ortak alışkanlıklar tanımlanır; her üye kendi check-in'ini yapar, haftalık Pzt–Paz matrisinde diğer üyelerin durumunu görür ve günde sınırlı sayıda hafif teşvik (`Alkış` / `Dürtme`) gönderebilir. Grup sahibi sahipliği devredebilir, üye çıkarabilir veya gruptan ayrılabilir.

### 4.8 Davet Bağlantıları
- **FR-10 (Tek Bağlantı ile Davet):** Hem arkadaşlık hem grup katılımı için 7 gün geçerli imzalı token linki (`/invite/:token`) üretilebilir. Bağlantıyı açan kişi önce önizleme kartını görür; giriş yapmamışsa giriş sonrası otomatik olarak aynı davet akışına döner.

### 4.9 Gizlilik, Güvenlik ve Kullanıcı Ayarları
- **FR-11 (Gizlilik Kontrolleri):** Kullanıcı profil görünürlüğünü (`Arkadaşlar` / `Yalnızca Ben`), arkadaşlık isteği alma iznini (`Herkes` / `Kimse`), grup davet iznini (`Herkes` / `Yalnızca Arkadaşlar` / `Kimse`) seçebilir ve istediği kullanıcıyı engelleyebilir.
- **FR-12 (Veri Taşınabilirliği ve Güvenlik):** Şifre değiştirme, tek kullanımlık kurtarma kodu yenileme, tüm kişisel verileri JSON olarak dışa/içe aktarma ve hesabı kalıcı silme desteklenir.

---

## 5. Ölçek, Performans ve Güvenilirlik Hedefleri (`NFR`)

| Kod | Metrik / Kısıt | Hedef Değer |
| :--- | :--- | :--- |
| **NFR-01** | İlk Yükleme (LCP, 4G mobil) | `< 1.8 sn` |
| **NFR-02** | Etkileşim Gecikmesi (INP — check-in dokunuşu) | `< 100 ms` (optimistik yerel güncelleme) |
| **NFR-03** | Düzen Kayması (CLS) | `< 0.05` |
| **NFR-04** | İlk JS Bundle Bütçesi (gzipped) | `< 140 KB` |
| **NFR-05** | Erişilebilirlik | WCAG 2.2 AA (`>= 4.5:1` metin, `>= 3:1` grafik/ikon, min `44x44px` dokunma alanı) |
| **NFR-06** | Çevrimdışı Dayanıklılık | %100 okuma + check-in kuyruklama + bağlantı gelince otomatik eşitleme |
| **NFR-07** | API Yanıt Süresi (p95, Cloudflare Edge) | `< 120 ms` |
| **NFR-08** | Güvenlik | `HttpOnly` + `Secure` + `SameSite=Lax` cookie, `PBKDF2-SHA256` (600k), sıkı CSP, CSRF origin kontrolü |

### Back-of-the-Envelope Yük ve Maliyet Tahmini
- **Varsayımlar:** 10.000 aylık aktif kullanıcı (MAU), ortalama 5 aktif alışkanlık/kullanıcı, günde 4 check-in + 2 okuma isteği.
- **Günlük Trafik:** ~60.000 API isteği/gün (~0.7 QPS ortalama, akşam `20:00–22:00` pikinde ~5–8 QPS).
- **Yıllık Depolama (D1 SQLite):** `10.000 × 4 check-in × 365 gün ≈ 14.6M satır/yıl` (~1.5 GB indeksler dahil).
- **Tahmini Aylık İşletme Maliyeti:** Cloudflare Workers/Pages + D1 Paid ($5/ay taban plan içinde rahatlıkla kalır) → **~$5–$10/ay**.

---

## 6. Kapsam Dışı (Non-Goals & Anti-Goals)

- **Kapsam Dışı:** Beslenme/kalori/makro takibi, antrenman video oynatıcı, Apple Health / Google Fit donanım entegrasyonu, herkese açık global keşfet akışı, gerçek zamanlı grup sohbeti, sanal mağaza/elmas ekonomisi.
- **Anti-Goals:** Kullanıcının bildirim iznini zorla istemek; misafirden ilk saniyede e-posta istemek; renk tek başına bilgi taşıdığı için renk körü kullanıcıyı dışlamak.

---

## 7. Başarı Metrikleri ve Açık Sorular

- **North Star Metriği:** Haftalık Aktif Tutarlılık Oranı (7 günün en az 4'ünde en az 1 alışkanlık işaretleyen kullanıcı oranı).
- **Guardrail Metrikler:** Check-in eşitleme hata oranı `< %0.2`, onboarding tamamlama süresi `< 30 sn`, bildirim kapatma/sessize alma oranı.
- **Açık Sorular (Geliştirme Öncesi Karar):**
  1. `yeni` yayını mevcut `pace` D1 veritabanı üzerinde in-place şema migrasyonu olarak mı çıkacak, yoksa paralel staging D1 üzerinde mi test edilecek? (Öneri: `0009`+ artımlı migrasyon ile in-place.)
  2. Gelecekte Capacitor ile iOS/Android mağaza paketlemesi hedefleniyor mu? (Mevcut `native_push_tokens` tablosu bu kapıyı düşük maliyetle açık tutmaktadır.)
