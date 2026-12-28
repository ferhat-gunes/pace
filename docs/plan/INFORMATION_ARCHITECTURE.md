# PACE — Bilgi Mimarisi ve Ekran Spesifikasyonları

> **Kapsam:** Bu doküman PACE'nin tüm sayfalarını, navigasyon hiyerarşisini, progresif bilgi toplama stratejisini ve 15 ekranın her biri için geliştiricinin tahmin yürütmesine yer bırakmayan ayrıntılı arayüz spesifikasyonlarını tanımlar.

---

## 1. Uygulama Haritası (Site Map)

```mermaid
flowchart LR
  Entry["Uygulama Açılışı"] --> CheckState{"İlk Ziyaret mi?"}
  CheckState -- "Evet (Yerel Veri Yok)" --> Onboarding["/onboarding (Hoş Geldin)"]
  CheckState -- "Hayır" --> Today["/ (Bugün)"]
  Onboarding --> Today
  Onboarding --> Auth["/auth (Giriş / Kayıt)"]

  Today --> HabitNew["/habits/new (Yeni Alışkanlık)"]
  Today --> HabitDetail["/habits/:id (Alışkanlık Detayı)"]
  Today --> Notif["/notifications (Bildirim Merkezi)"]
  Today --> Profile["/profile (Profilim)"]

  Habits["/habits (Alışkanlıklar)"] --> HabitNew
  Habits --> HabitDetail
  HabitDetail --> HabitEdit["/habits/:id/edit (Düzenle)"]

  Progress["/progress (İlerleme)"] --> HabitDetail

  Social["/social (Gruplar & Arkadaşlar)"] --> GroupNew["/social/groups/new (Yeni Grup)"]
  Social --> GroupDetail["/social/groups/:id (Grup Detayı)"]
  Social --> UserProfile["/users/:username (Kullanıcı Profili)"]
  Invite["/invite/:token (Davet Önizleme)"] --> Social
  Invite --> Auth

  Profile --> Account["/settings/account (Hesap ve Güvenlik)"]
  Profile --> NotifSettings["/settings/notifications (Bildirimler)"]
  Profile --> Privacy["/settings/privacy (Gizlilik ve Sosyal)"]
  Profile --> Data["/settings/data (Eşitleme ve Veri)"]
  SettingsProfile["/settings/profile"] --> Account
  SettingsSecurity["/settings/security"] --> Account
  SettingsAppearance["/settings/appearance"] --> Profile
```

---

## 2. Navigasyon Hiyerarşisi ve Responsive Davranış

### 2.1 Mobil (`< 640px`) ve Küçük Tablet (`640px – 1023px`)
- **Üst Çubuk (`TopBar`):** Yalnızca 4 ana sekmede görünür. Solda sayfa başlığı (veya `Bugün`de selamlama + tarih), sağda:
  - Yalnızca aktif/hata/çevrimdışı durumda görünen ince **Eşitleme Durum Noktası (`SyncStatusDot`)**
  - Okunmamış rozetli **Bildirim Çanı (`Bell` → `/notifications`)**
  - **Kullanıcı Avatarı (`→ /profile`)**
- **Alt Yüzen Hap Navigasyon (`FloatingPillNav` + `QuickAddFab`):**
  - Strova'dan ilham alınan temiz alt çubuk: Sol tarafta 4 birincil sekmeyi taşıyan yüzen hap (`Bugün`, `Alışkanlıklar`, `İlerleme`, `Sosyal`), sağda ayrık dairesel **`+` Hızlı Ekleme FAB (`Plus` → `/habits/new`)**.
  - Aktif sekme vurgulu dolgu hap içinde **ikon + etiket**, pasif sekmeler **yalnızca ikon** (`aria-label` ve `title` zorunlu) olarak görünür.
  - Alt ekranlarda (`/habits/new`, `/habits/:id`, `/settings/*`, `/auth`, `/onboarding`) alt çubuk gizlenir; üstte geri ok (`ArrowLeft`) yer alır.

### 2.2 Masaüstü (`>= 1024px`)
- **Sabit Sol Kenar Çubuğu (`DesktopSidebar`, `240px`):**
  - Üstte `PACE` logosu, altında birincil CTA butonu **`+ Yeni Alışkanlık`** (`Plus` → `/habits/new`).
  - 4 ana sekme: `Bugün` (`CalendarCheck2`), `Alışkanlıklar` (`ListChecks`), `İlerleme` (`BarChart3`), `Sosyal` (`Users`).
  - Alt kısımda yardımcı bağlantılar: `Bildirimler` (`Bell` + okunmamış sayaç), `Profil ve Ayarlar` (`User` / `Settings` → `/profile`).
- **İçerik Alanı:** Maksimum `920px` ortalanmış okuma/yürütme alanı, geniş ekranlarda 2 sütunlu kart ızgarası (`Bugün` ve `İlerleme`).

---

## 3. Progresif Bilgi Toplama Stratejisi (Minimum Sürtünme)

| Aşama | İstenen Bilgiler | İstenmeyen (Ertelenen) Bilgiler | Gerekçe |
| :--- | :--- | :--- | :--- |
| **İlk Açılış (`/onboarding`)** | Yalnızca hazır şablon seçimi (isteğe bağlı, "Atla" ile geçilebilir) | Ad, e-posta, şifre, yaş, boy, kilo, bildirim izni | Kullanıcı 15 saniyede ilk alışkanlığını görmeli. |
| **İlk Alışkanlık (`/habits/new`)** | Alışkanlık adı + Takip türü (`Yapıldı / Miktar`) + Sıklık (`Her gün` varsayılan) | Açıklama, hatırlatma saati, grup bağlantısı (isteğe bağlı katlanabilir) | Tek ekranda 3 dokunuşla kayıt. |
| **Kayıt (`/auth`)** | E-posta + Şifre (8+ karakter) | `@kullaniciadi`, profil fotoğrafı, saat dilimi (otomatik algılanır) | Hesap açma bariyerini en aza indirir. |
| **Sosyal Etkileşim (`/social`)** | İlk kez arkadaş/grup daveti açıldığında benzersiz `@kullaniciadi` | Gerçek ad-soyad, telefon numarası | Gizliliği korur, e-postayı diğer kullanıcılara göstermez. |
| **Bildirim İzni** | İlk alışkanlık tamamlandıktan sonra nazik bağlamsal öneri veya Ayarlar içi | Açılışta tarayıcı izin penceresi patlatmak | İzin reddedilmesini önler. |

---

## 4. Ekran Bazlı Detaylı Spesifikasyonlar (15 Ekran)

### Ekran 1: Hoş Geldin ve Başlangıç (`/onboarding`)
- **Amaç:** Yeni kullanıcıyı auth duvarı olmadan 2 adımda `Bugün` ekranına hazırlamak.
- **Ulaşım:** İlk açılışta yerel kayıt ve oturum yoksa otomatik açılır.
- **Başlık ve Metinler:**
  - Adım 1 Başlık: `"Sakin ve sürdürülebilir bir düzen kur."` | Alt metin: `"Her gün ne yapacağını bil, karmaşa olmadan ilerle."`
  - Adım 2 Başlık: `"Başlangıç için 1–3 alışkanlık seç"` | Alt metin: `"İstediğin zaman düzenleyebilir veya yenisini ekleyebilirsin."`
- **Öğeler, İkonlar ve Butonlar:**
  - Üst sağ: `Atla` (hayalet buton → `/`).
  - Adım 1→2 CTA: `Başla` (`ArrowRight`).
  - Adım 2: 6 hazır şablon çipi (`Su İç · 2000 ml`, `Kitap Oku · 20 sayfa`, `Yürüyüş · 30 dk`, `Erken Yat`, `Meditasyon · 10 dk`, `Şekersiz Gün`). Çoklu seçim.
  - Alt CTA: `Seçilenlerle Devam Et` (`Check`) + ikincil link `Zaten hesabım var · Giriş yap` (`→ /auth`).
- **Durumlar:** Boş seçimde bile `Kendi alışkanlığımı ekleyeceğim` ile `/` ekranına geçilebilir.
- **Sonraki Adım:** Seçilen şablonlar yerel `IndexedDB`'ye yazılır ve `/` (`Bugün`) ekranına geçilir.

### Ekran 2: Giriş Yap / Kayıt Ol / Kurtarma (`/auth`)
- **Amaç:** Bulut eşitleme, çoklu cihaz ve sosyal özellikler için hesap erişimi sağlamak.
- **Ulaşım:** Onboarding alt linki, Profil misafir kartı, veya korumalı sosyal/davet aksiyonu.
- **Öğeler & Inputlar:**
  - Segmente sekme: `Giriş Yap` | `Kayıt Ol`
  - Inputlar: `E-posta` (`type="email"`, zorunlu), `Şifre` (`type="password"`, min 8 karakter, göster/gizle göz ikonu `Eye` / `EyeOff`).
  - Alt link: `Şifremi unuttum` → tek kullanımlık Kurtarma Kodu + Yeni Şifre formu.
  - Misafir bilgi kutusu (yerel alışkanlık varsa): `"Cihazındaki X alışkanlık giriş sonrası onaylanarak hesabına aktarılacak."`
- **Butonlar:** `Giriş Yap` / `Hesap Oluştur` (`LogIn`), `Misafir Olarak Devam Et` (`ArrowLeft`).
- **Hata / Yükleniyor:** Alan bazlı inline hata mesajı (örn. `"E-posta veya şifre hatalı."`, `429` hız sınırı uyarısı), buton üzerinde spinner + `disabled`.
- **Sonraki Adım:** Başarılı girişte varsa bekleyen davet (`/invite/:token`) veya `/` ekranına yönlenir.

### Ekran 3: Bugün (`/`)
- **Amaç:** Günlük yürütme merkezi; kullanıcının gününün %80'ini geçirdiği ana ekran.
- **Ulaşım:** Varsayılan ana sekme (`Bugün`, `CalendarCheck2`).
- **Başlık ve Metinler:**
  - Üst selamlama: `"Bugün"` + seçili gün tarihi (örn. `"25 Aralık Cuma"`).
  - İlerleme kartı: `"Bugünkü İlerleme"` + `"X / Y tamamlandı"` + aktif seri rozeti (`Flame`, örn. `"6 gün seri"`).
- **Kartlar ve Veriler:**
  1. **Günlük Özet Kartı (`DailySummaryCard`):** Solda `ProgressRing` (`%`), sağda tamamlanan/kalan sayısı ve 4+ gün ara verilmişse yargısız `"Tekrar Hoş Geldin — bugünden küçük bir adımla devam et"` kartı.
  2. **7 Günlük Tarih Şeridi (`WeekDateStrip`):** `Pzt–Paz` günleri, seçili gün vurgulu, tamamlanan günlerde küçük yeşil nokta.
  3. **Alışkanlık Kartları (`HabitCard`):**
     - *İkili (`check`):* Başlık, varsa grup rozeti (`Users`), tek dokunuşluk yuvarlak onay kutusu (`Check`).
     - *Miktar (`quantity`):* İlerleme çubuğu (`1250 / 2000 ml`), `-` (`Minus`), `+` (`Plus`) butonları ve doğrudan sayısal değer tıklamasıyla hızlı düzenleme popover'ı.
     - *Limit (`at_most`):* Mevcut değer / üst sınır (örn. `45 / 60 dk`); sınırı aşarsa amber/kırmızı uyarı etiketi (`"Limit aşıldı"`).
- **Filtre Çipleri:** `Tümü`, `Yapılacaklar`, `Tamamlananlar`.
- **Durumlar:**
  - *Boş:* `"Bugün için planlı alışkanlığın yok."` + `+ Yeni Alışkanlık Ekle` butonu.
  - *Yükleniyor:* 3 adet `SkeletonLoader` kartı.
  - *Hata / Çevrimdışı:* Çevrimdışı check-in anında yerel kaydedilir, TopBar'da `SyncStatusDot` `"Çevrimdışı · Yerelde saklandı"` gösterir.
- **Sonraki Adım:** Karta tıklamak `/habits/:id` detayına, `+` FAB `/habits/new` ekranına götürür.

### Ekran 4: Alışkanlıklar (`/habits`)
- **Amaç:** Tüm kişisel ve ortak alışkanlık envanterini yönetmek.
- **Ulaşım:** Alt/yan menü `Alışkanlıklar` (`ListChecks`).
- **Öğeler:**
  - Arama kutusu (`Search`: `"Alışkanlık ara..."`).
  - Durum sekmeleri: `Aktif` | `Ortak` | `Duraklatılan` | `Arşiv`.
  - Liste kartları: Alışkanlık adı, kural özeti (`Her gün · En az 20 sayfa`), mevcut seri, ortak ise katılımcı avatar yığını, sağda `ChevronRight`.
- **İşlemler:** Arşiv sekmesinde tek tıkla `Geri Yükle` (`RotateCcw`), tüm sekmelerde `+ Yeni Alışkanlık` (`Plus`).
- **Boş Durum:** Sekmeye özel mesaj (ör. Arşiv boşsa `"Arşivlenmiş alışkanlığın yok."`).

### Ekran 5: Yeni Alışkanlık Oluştur (`/habits/new`)
- **Amaç:** En az adımla yeni kişisel veya grup alışkanlığı oluşturmak.
- **Ulaşım:** FAB (`+`), Desktop Sidebar `+ Yeni Alışkanlık`, veya boş durum CTA'sı.
- **Öğeler ve Inputlar:**
  - Üstte tek satır yatay hızlı şablon çipleri (`Su İç`, `Okuma`, `Yürüyüş`, `Odaklanma`).
  - `Alışkanlık Adı` (text input, 1–60 karakter, zorunlu).
  - `Takip Türü` (`SegmentedControl`: `Yapıldı / Yapılmadı` | `Miktar`).
  - Miktar seçiliyse: `Hedef Tipi` (`En Az` / `En Fazla`), `Hedef` (number input), `Birim` (text input, örn. `dk`, `ml`, `sayfa`).
  - `Sıklık`: `Her Gün` | `Belirli Günler` (`Pzt..Paz` çoklu seçim) | `Haftada X Gün` (stepper `1–6`).
  - İsteğe bağlı katlanabilir `"Gelişmiş Seçenekler"` (`ChevronDown`): Hatırlatma saati (`time` input), Gruba bağla (`Select` — kullanıcının grupları).
- **Butonlar:** `Kaydet` (`Check`), üst solda `İptal / Geri` (`ArrowLeft`).
- **Doğrulama:** Boş ad veya `<= 0` hedefte inline hata, ilk hatalı alana odaklanma.

### Ekran 6: Alışkanlığı Düzenle (`/habits/:id/edit`)
- **Amaç:** Mevcut alışkanlığın adını veya bugünden geçerli kurallarını güncellemek.
- **Ulaşım:** `/habits/:id` ekranındaki `Düzenle` (`Pencil`) butonu.
- **Öğeler:** Ekran 5 ile aynı form + üstte bilgi notu: `"Kural değişiklikleri bugünden itibaren geçerlidir; geçmiş kayıtların korunur."`
- **Butonlar:** `Değişiklikleri Kaydet`, `Vazgeç`.

### Ekran 7: Alışkanlık Detayı (`/habits/:id`)
- **Amaç:** Tek bir alışkanlığın geçmişini, serisini, kurallarını ve varsa ortak katılımcılarını inceleyip yönetmek.
- **Ulaşım:** `Bugün`, `Alışkanlıklar` veya `İlerleme` ekranından alışkanlık kartına tıklama.
- **Öğeler:**
  - Üst bar: Geri (`ArrowLeft`), `Düzenle` (`Pencil`), `Daha Fazla` (`MoreHorizontal` → Bottom Sheet: `Duraklat/Devam Et`, `Arşivle`, `Kalıcı Sil`).
  - Başlık + kural özeti rozetleri (`Her gün`, `En az 20 sayfa`).
  - 3'lü metrik kartı: `Mevcut Seri`, `En Uzun Seri`, `30 Günlük Oran (%)`.
  - Son 12 haftalık `CalendarHeatmap` + son 7 gün hızlı düzenleme listesi.
  - Ortak alışkanlık ise: Katılımcı listesi + `Arkadaş Davet Et` (`UserPlus`) veya `Ayrıl` (`LogOut`).
- **Silme Onayı:** `Kalıcı Sil` seçildiğinde tüm geçmiş check-in'lerin silineceğini belirten `ConfirmationDialog` açılır.

### Ekran 8: İlerleme ve İstatistikler (`/progress`)
- **Amaç:** Kullanıcının genel disiplin trendini ve alışkanlık bazlı başarısını ölçümlemek.
- **Ulaşım:** Alt/yan menü `İlerleme` (`BarChart3`).
- **Öğeler:**
  - Dönem seçici (`SegmentedControl`): `Hafta` | `Ay` | `Yıl`.
  - 3'lü özet şeridi (`StatTile`): `Tamamlanma (%)`, `Aktif En Uzun Seri`, `Toplam Check-in`.
  - `TrendAreaChart`: Seçilen dönem boyunca günlük/haftalık tamamlanma yüzdesi eğrisi (dokunmatik/fare ipucu balonu ile).
  - `CalendarHeatmap`: Genel yoğunluk takvimi (gün tıklanınca o günün özeti).
  - `Alışkanlık Kırılımı` listesi: Her aktif alışkanlık için ilerleme çubuğu ve `%` oranı (tıklanınca `/habits/:id`).
- **Boş Durum:** Veri yoksa `"İstatistiklerin oluşması için ilk alışkanlığını işaretlemeye başla."` + `Bugün'e Git`.

### Ekran 9: Sosyal — Gruplar ve Arkadaşlar (`/social`)
- **Amaç:** Arkadaş ağı ve küçük hesap verebilirlik gruplarını tek merkezden yönetmek.
- **Ulaşım:** Alt/yan menü `Sosyal` (`Users`).
- **Öğeler:**
  - Üst segmente sekme: `Gruplar` | `Arkadaşlar`.
  - **Misafir / `@kullaniciadi` Yoksa:** Sosyal özellikler için hesap girişi veya `@kullaniciadi` belirleme kartı (doğrudan akışı kesmeden).
  - **`Gruplar` Sekmesi:** `+ Yeni Grup` (`Plus`) butonu; Grup kartları (`Grup Adı`, `Üye sayısı`, `Ortak alışkanlık sayısı`, `Bugünkü grup tamamlama %`); bekleyen grup davetleri bölümü.
  - **`Arkadaşlar` Sekmesi:** `@kullaniciadi` arama kutusu (`Search`) + `Davet Bağlantısı Paylaş` (`Share2`) butonu; Bekleyen Gelen/Giden İstekler (`Kabul Et` / `Reddet`); Arkadaş listesi (avatar, `@kullaniciadi`, aktif ortak grup rozeti).

### Ekran 10: Yeni Grup Oluştur (`/social/groups/new`)
- **Amaç:** 2–10 kişilik küçük bir hesap verebilirlik grubu kurmak.
- **Ulaşım:** `/social` ekranındaki `+ Yeni Grup` butonu (mobilde Vaul Bottom Sheet, masaüstünde Modal/Sayfa).
- **Inputlar:** `Grup Adı` (1–60 karakter, zorunlu), `Kısa Açıklama` (isteğe bağlı, maks 280 karakter).
- **Butonlar:** `Grubu Oluştur` (`Check`), `İptal`.
- **Sonraki Adım:** Oluşturulan grubun `/social/groups/:id` ekranına yönlendirir ve hemen davet linki kopyalama seçeneği sunar.

### Ekran 11: Grup Detayı ve Ortak Alışkanlık Matrisi (`/social/groups/:id`)
- **Amaç:** Grup üyelerinin ortak alışkanlıklardaki haftalık durumunu görmek ve birbirini teşvik etmek.
- **Ulaşım:** `/social` içindeki grup kartına tıklama veya davet kabulü sonrası.
- **Öğeler:**
  - Üst bar: Grup adı, üye sayısı, `Davet Et` (`UserPlus` → link kopyala veya arkadaş seç), `Grup Ayarları` (`Settings` → üye yönetimi, sahiplik devri, gruptan ayrıl).
  - **Ortak Alışkanlıklarım (Bugün):** Grup üyelerinin paylaştığı alışkanlıkları tek dokunuşla kendi adına işaretleme kartları + `+ Gruba Alışkanlık Ekle`.
  - **Haftalık Grup Matrisi (`GroupWeeklyMatrix`):** Pzt–Paz sütunları, her üyenin satırı (`Ben` en üstte vurgulu), tamamlanan günlerde yeşil tik, yanında hafif teşvik butonu (`Sparkles` / `BellRing` → `Alkışla` veya `Dürt`, günde üye başına rate-limitli).

### Ekran 12: Kullanıcı Profili (`/users/:username`)
- **Amaç:** Bir arkadaşın veya davet eden kişinin gizlilik ayarlarının izin verdiği profil özetini görüntülemek.
- **Ulaşım:** Arkadaş listesi, grup üyesi satırı veya arama sonucu.
- **Öğeler:** Avatar, `@kullaniciadi`, görünen ad, ortak gruplar listesi, gizlilik ayarı açıksa genel seri/tutarlılık özeti.
- **Butonlar:** Duruma göre `Arkadaş Ekle` (`UserPlus`) / `İstek Gönderildi` / `Arkadaşlıktan Çıkar` (`UserMinus`) / `Engelle` (`Ban`).

### Ekran 13: Davet Önizleme (`/invite/:token`)
- **Amaç:** Paylaşılan bir grup veya arkadaşlık davet bağlantısını güvenli biçimde önizlemek ve kabul/reddetmek.
- **Ulaşım:** Deep link (`/invite/:token` veya legacy `?join=...` yönlendirmesi).
- **Öğeler:** Davet edenin `@kullaniciadi`, davet türü (`Grup Daveti` veya `Arkadaşlık Daveti`), grup adı ve üye sayısı (grup ise).
- **Butonlar:** `Katıl / Kabul Et` (`Check`), `Reddet` (`X`).
- **Durumlar:** Süresi dolmuş/iptal edilmiş linkte net hata kartı (`"Bu davet bağlantısı artık geçerli değil."`). Giriş yapmamışsa `/auth` sonrası buraya geri döner.

### Ekran 14: Bildirim Merkezi (`/notifications`)
- **Amaç:** Zamanlanmış hatırlatmaları, arkadaşlık isteklerini, grup davetlerini ve teşvikleri tek yerde toplamak.
- **Ulaşım:** Üst çubuktaki veya sidebar'daki `Bildirimler` (`Bell`).
- **Öğeler:**
  - Üst bar: `"Bildirimler"` + `Tümünü Okundu İşaretle` (`CheckCheck`).
  - Kronolojik gruplar: `BUGÜN`, `DÜN`, `DAHA ÖNCE`.
  - Her satırda tür ikonu, mesaj, zaman etiketi ve okunmamışsa sol vurgu noktası. Tıklanınca ilgili ekrana (`/social/groups/:id`, `/`, vb.) gider.
- **Boş Durum:** `"Şimdilik yeni bir bildirimin yok."`

### Ekran 15: Profilim ve Ayarlar (`/profile` ve `/settings/*`)
- **Amaç:** Kullanıcı kimliğini, görünümü, bildirimleri, gizliliği, güvenliği ve veri yedeğini yönetmek.
- **Ulaşım:** Üst çubuk Avatar veya Sidebar `Profil ve Ayarlar`.
- **`/profile` Ana Görünümü:** Kullanıcı kartı (Avatar, Ad, `@kullaniciadi`, `30 Günlük Oran`, `Toplam Check-in`, `Aktif Alışkanlıklar`; Misafirse `Hesap Oluştur / Giriş Yap` CTA) + 6 temiz ayar menü satırı:
  1. `/settings/profile` — **Profil ve Tercihler** (`User`): Görünen ad, `@kullaniciadi`, haftanın ilk günü (`Pazartesi` / `Pazar`), saat dilimi.
  2. `/settings/notifications` — **Bildirimler ve Hatırlatmalar** (`Bell`): Web Push aç/kapa, günlük hatırlatma saati, `Sessiz Saatler` (`Başlangıç–Bitiş`), sosyal bildirim anahtarı.
  3. `/settings/appearance` — **Görünüm** (`SunMoon`): Tema (`Sistem` / `Açık` / `Koyu`).
  4. `/settings/privacy` — **Gizlilik ve Engellenenler** (`Shield`): Profil görünürlüğü, arkadaş/grup davet izinleri, engellenen kullanıcı listesi.
  5. `/settings/security` — **Hesap Güvenliği** (`Lock`): Şifre değiştirme, tek kullanımlık kurtarma kodu görüntüleme/yenileme, tüm oturumlardan çıkış.
  6. `/settings/data` — **Veri ve Yedekleme** (`Database`): JSON Dışa Aktar (`Download`), JSON İçe Aktar (`Upload` — önizleme + çakışma modu), `Çıkış Yap` (`LogOut`), `Hesabı Kalıcı Sil` (`Trash2` — şifre/onay cümlesi doğrulamalı).
