# PACE — Bileşen Kataloğu (`COMPONENTS.md`)

> **Mimari İlke:** Erişilebilirlik (klavye, odak yönetimi, ARIA rolleri) için headless primitifler (`@radix-ui/react-*`, `vaul`, `sonner`) kullanılır; tüm görsel stil `DESIGN.md` tokenlarına bağlı Tailwind CSS v4 sınıflarıyla uygulanır. Minimum birincil dokunma alanı **`44x44px`**tir.

---

## 1. Butonlar ve Seçiciler

### `Button` & `IconButton`
- **Varyantlar:**
  - `primary`: `--accent-primary` arka plan, `--on-accent-primary` metin.
  - `secondary`: `--surface-subtle` arka plan, `--text-primary` metin, `1px solid --border-subtle`.
  - `ghost`: Şeffaf arka plan, hover'da `--surface-subtle`.
  - `danger`: `--status-danger` arka plan veya metin (yalnızca yıkıcı onaylarda).
- **Boyutlar:** `sm` (`36px` yükseklik, ikincil satır içi aksiyonlar), `md` (`44px` — varsayılan), `lg` (`50px` — form CTA'ları).
- **Durumlar:** `default`, `hover` (yalnızca `@media (hover: hover)`), `active` (`scale(0.97)`), `focus-visible` (`2px solid --accent-primary` dış halka), `disabled` (`opacity: 0.48`, `pointer-events: none`), `loading` (dönen ikon + `aria-busy="true"`).
- **IconButton:** Kare (`44x44px`), zorunlu `aria-label`.

### `SegmentedControl` & `FilterChip`
- **SegmentedControl:** `Giriş/Kayıt`, `Hafta/Ay/Yıl`, `Gruplar/Arkadaşlar`, `Yapıldı/Miktar` gibi 2–4 seçenekli geçişlerde kullanılır. `role="tablist"` / `ArrowLeft`–`ArrowRight` klavye desteği içerir.
- **FilterChip:** `Tümü`, `Yapılacaklar`, `Tamamlananlar` veya hızlı alışkanlık şablonları. `aria-pressed` durumunu taşır.

---

## 2. Form Bileşenleri

- **`TextInput` & `Textarea`:** `48px` yükseklik, `--radius-md` (`14px`), etiket her zaman üstte görünür (placeholder etiket yerine kullanılmaz). Hata durumunda `--status-danger` kenarlık + `aria-invalid="true"` + `aria-describedby` ile alt hata metni.
- **`NumericStepper`:** Miktar alışkanlıkları ve haftalık kota için `-` (`Minus`), ortada tıklanabilir `tabular-nums` değer, `+` (`Plus`) butonları. `44x44px` dokunma alanı.
- **`Switch` (`@radix-ui/react-switch`):** Bildirim ve gizlilik ayarları için `44x26px` anahtar; yanında metin etiketi zorunlu.
- **`Select` (`@radix-ui/react-select`):** Grup bağlama, saat dilimi veya hafta başlangıç günü seçimi.

---

## 3. Kart Sistemleri

### `HabitCard` (3 Varyant)
1. **İkili (`check`):**
   - Sol: Alışkanlık adı, varsa grup etiketi (`Users` + grup adı) ve kısa kural (`Her gün`).
   - Sağ: `44x44px` dokunma alanlı yuvarlak/yumuşak kare tamamlama butonu (`Check`). Tamamlandığında arka plan `--accent-primary`, ikon `--on-accent-primary`.
2. **Miktar (`quantity`, `at_least`):**
   - Üst satır: Ad + `1250 / 2000 ml` (`JetBrains Mono`, `tabular-nums`).
   - Orta: İnce `6px` ilerleme çubuğu (`--accent-primary`).
   - Sağ/Alt: `-1` (`Minus`) ve `+1` (`Plus`) hızlı adım butonları; sayıya tıklanınca hızlı giriş popover'ı açılır.
3. **Limit (`quantity`, `at_most`):**
   - Hedefin altında iken nötr/yeşil (`45 / 60 dk`), hedefi aştığında `--status-danger` kenarlık + `"Limit aşıldı"` rozeti (`AlertTriangle`).

### `DailySummaryCard`
- Solda `ProgressRing` (`88x88px`), sağda `"Bugünkü İlerleme"`, `"4 / 5 tamamlandı"` ve aktif seri rozeti (`Flame`, `--accent-streak-soft`).

### `GroupCard` & `StatTile`
- **GroupCard:** Grup adı, üye avatar yığını (`ParticipantStack`, maks 4 + `+N`), ortak alışkanlık sayısı ve bugünkü grup tamamlama yüzdesi.
- **StatTile:** Üstte `--text-caption` etiket, altta `--text-display` `JetBrains Mono` değer ve varsa dönemsel değişim rozeti (`+%12`).

---

## 4. Modal ve Bottom Sheet Yapıları

- **Masaüstü (`>= 640px`):** `@radix-ui/react-dialog` tabanlı ortalanmış modal (`max-width: 480px`, `--radius-xl`, `transform-origin: center`).
- **Mobil (`< 640px`):** `vaul` tabanlı sürüklenebilir Bottom Sheet (üstte `36x4px` tutamaç, `--radius-xl` yalnızca üst köşeler). Sürükleme dışında her zaman `Kapat` (`X`) veya `Vazgeç` butonu içerir (WCAG 2.2 `2.5.7 Dragging Movements` uyumu).
- **`ConfirmationDialog`:** Kalıcı silme, gruptan ayrılma veya hesabı silme gibi geri döndürülemez eylemlerde kullanılır; birincil odak yıkıcı olmayan `Vazgeç` butonundadır.

---

## 5. Navigasyon Bileşenleri

- **`FloatingPillNav`:** 4 sekme (`Bugün`, `Alışkanlıklar`, `İlerleme`, `Sosyal`). Aktif sekme `--accent-primary` hap içinde ikon + etiket; pasif sekmeler yalnızca ikon (`aria-label` zorunlu).
- **`QuickAddFab`:** `52x52px` dairesel buton (`--accent-streak` veya `--accent-primary`, `Plus` ikonu), `FloatingPillNav` sağında `12px` boşlukla ayrık durur.
- **`DesktopSidebar`:** `240px` sabit sol panel. Üstte logo + `+ Yeni Alışkanlık` CTA, ortada 4 sekme, altta `Bildirimler` (okunmamış sayaçlı) ve `Profil ve Ayarlar`.
- **`TopBar`:** Sayfa başlığı, `SyncStatusDot`, `Bell` ikonu (okunmamış nokta ile) ve `Avatar` (`36x36px` görsel, `44x44px` dokunma alanı).
- **`WeekDateStrip`:** 7 günlük yatay şerit (`Pzt`–`Paz`), seçili gün `--accent-primary-soft` vurgulu, geçmiş günler tek dokunuşla seçilebilir.

---

## 6. Grafik ve İstatistik Bileşenleri

| Bileşen | Amaç | Erişilebilirlik & Etkileşim |
| :--- | :--- | :--- |
| **`ProgressRing`** | Günlük veya alışkanlık bazlı `%` ilerleme | `role="progressbar"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"`. |
| **`WeeklyBarChart`** | Son 7 günlük yoğunluk çubukları | Her çubuk için ekran okuyucu etiketi (`Pazartesi: %80 tamamlandı`). |
| **`TrendAreaChart`** | Hafta/Ay/Yıl tamamlanma eğrisi | Dokunma/fare ile gün/dönem değeri gösteren tooltip; klavye ile noktalar arası geçiş. |
| **`CalendarHeatmap`** | 12 haftalık alışkanlık tutarlılık matrisi | 5 renk kademesi + durum ikonu/deseni; gün tıklanınca özet popover. |
| **`GroupWeeklyMatrix`** | Grup üyelerinin Pzt–Paz ortak durumu | Yatay taşma kapsayıcısı `role="region"` + etiketli; `Ben` satırı sabit vurgulu. |

---

## 7. Geri Bildirim ve Durum Bileşenleri

- **`Toast` (`sonner`):** Kısa onaylar (`"Arşivlendi · Geri Al"`, `"Bağlantı kopyalandı"`). Ekranın altında (mobilde alt navigasyonun üstünde) görünür; sekme gizlendiğinde zamanlayıcı durur.
- **`InlineBanner`:** Sayfa üstünde **en fazla 1 adet** öncelikli sistem mesajı gösterilir (Öncelik sırası: `Depolama/Auth Hatası` > `409 Çakışma` > `Misafir Veri Aktarım Onayı` > `@kullaniciadi Hatırlatması` > `PWA Güncellemesi`).
- **`SyncStatusDot`:** TopBar'da yalnızca `syncing` (dönen küçük ikon), `offline` (kehribar nokta + `"Çevrimdışı"`) veya `error` (kırmızı nokta + `"Eşitleme hatası"`) durumunda görünür.
- **`EmptyState`:** Sade vektör ikon, 1 cümle başlık, 1 cümle rehber açıklama ve tek net CTA butonu.
- **`SkeletonLoader`:** Veri yüklenirken kart yüksekliğiyle eşleşen hafif nabız animasyonlu yer tutucu (CLS = 0).
- **`ErrorState`:** Hata nedeni + `Yeniden Dene` (`RefreshCw`) butonu.
