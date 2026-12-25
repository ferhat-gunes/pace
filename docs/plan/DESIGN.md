# PACE — Tasarım Sistemi (`DESIGN.md`)

> **Tasarım Kimliği:** **Sakin İvme (Calm Momentum)**  
> **Yaklaşım:** Strova'nın mekânsal ferahlığı, net sayısal disiplini ve yüzer alt navigasyon ergonomisi alınmış; ancak Strova'nın ağır cam efektleri/fitness görselliği ile PACE v1'deki dağınık Scrapbook/Brutalism/Maskot karmaşası tamamen terk edilmiştir. Sonuç: yüksek kontrastlı, sıcak taş/orman nötrleri üzerinde çalışan, sade, yetişkin ve uzun süre kullanılabilir bir arayüz.

---

## 1. Renk Token Sistemi (Light & Dark)

Tüm renkler WCAG 2.2 AA (`>= 4.5:1` metin, `>= 3:1` UI bileşeni ve grafik) kontrastını garanti edecek şekilde seçilmiştir. Hiçbir bilgi yalnızca renkle verilmez; mutlaka metin, sayı veya ikon eşlik eder.

| Semantic Token | Light Tema Değeri | Dark Tema Değeri | Kullanım Amacı |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F4F5F2` | `#0D1210` | Ana sayfa arka planı (sıcak taş / derin orman siyahı) |
| `--surface-card` | `rgba(255, 255, 255, 0.78)` (solid `#FFFFFF`) | `rgba(255, 255, 255, 0.06)` (solid `#161D1A`) | Birincil kart yüzeyi |
| `--surface-elevated` | `#FFFFFF` | `#1D2622` | Modal, popover, bottom sheet, floating pill nav |
| `--surface-subtle` | `#E9ECE6` | `#232E29` | İkincil butonlar, chip/tab arka planı, input dolgusu |
| `--text-primary` | `#14201C` | `#ECF2EF` | Ana başlıklar, kart başlıkları, sayısal değerler (`>= 12:1`) |
| `--text-secondary` | `#4E5D57` | `#9DB0A8` | Alt başlıklar, kural açıklamaları (`>= 5.8:1`) |
| `--text-muted` | `#687771` | `#7B8F87` | Zaman damgaları, yardımcı metinler (`>= 4.5:1`) |
| `--border-subtle` | `rgba(20, 32, 28, 0.08)` | `rgba(236, 242, 239, 0.09)` | Kart ve liste ayırıcıları |
| `--border-strong` | `rgba(20, 32, 28, 0.16)` | `rgba(236, 242, 239, 0.18)` | Input kenarlıkları, aktif olmayan buton çerçeveleri |
| `--accent-primary` | `#1B6B56` | `#34B892` | Birincil CTA, aktif sekme vurgusu, tamamlanan ilerleme |
| `--accent-primary-hover` | `#155745` | `#45CCA5` | Hover/basılı birincil vurgu |
| `--accent-primary-soft` | `#DCF0E9` | `rgba(52, 184, 146, 0.16)` | Aktif rozet dolgusu, seçili tarih/filtre arka planı |
| `--on-accent-primary` | `#FFFFFF` | `#0A1612` | Birincil vurgu üzerindeki metin/ikon (`>= 4.5:1`) |
| `--accent-streak` | `#C85A32` | `#EA855D` | Seri rozeti, FAB (`+`) ve sıcak odak noktası |
| `--accent-streak-soft` | `#FCEAE3` | `rgba(234, 133, 93, 0.16)` | Seri rozet arka planı |
| `--status-success` | `#1B6B56` | `#34B892` | Tamamlandı, eşitlendi |
| `--status-warning` | `#B45309` | `#F0B24A` | `at_most` limit uyarısı, bekleyen taslak |
| `--status-danger` | `#C53030` | `#F06A6A` | Hata, silme onayı, limit aşımı |
| `--status-info` | `#2563EB` | `#60A5FA` | Bilgilendirme, yeni davet bildirimi |
| `--scrim` | `rgba(20, 32, 28, 0.36)` | `rgba(0, 0, 0, 0.64)` | Modal / Bottom Sheet arka plan karartması |

### Ortam Gradyanı (Opsiyonel Hafif Derinlik)
- **Light:** Yalnızca sayfa üstünde çok hafif `radial-gradient(circle at 10% 0%, rgba(27, 107, 86, 0.06), transparent 45%)`.
- **Dark:** `radial-gradient(circle at 10% 0%, rgba(52, 184, 146, 0.08), transparent 45%)`.
- İçerik kartlarının altında karmaşık çok renkli lekeler kullanılmaz; okunabilirlik önceliklidir.

---

## 2. Tipografi Ölçeği

Tüm fontlar **self-hosted WOFF2** olarak paketlenir (harici Google Fonts ağ isteği yapılmaz, gizlilik ve offline PWA uyumluluğu sağlanır). Tam Türkçe karakter seti (`ğ, ü, ş, ı, İ, ö, ç`) desteklenir.

- **UI & Başlık Fontu:** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif`
- **Sayısal & Kod Fontu:** `'JetBrains Mono', ui-monospace, monospace`
- **Zorunlu Kural:** Tüm sayaçlar, yüzdeler, tarihler, saatler ve miktarlarda `font-variant-numeric: tabular-nums;` uygulanır.

| Token | Boyut | Satır Yüksekliği | Ağırlık | Harf Aralığı | Kullanım |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `--text-display` | `28px` | `1.2` (`34px`) | `700` | `-0.025em` | Büyük KPI sayıları (`%83`, `14 gün`) |
| `--text-h1` | `24px` | `1.25` (`30px`) | `700` | `-0.02em` | Sayfa ana başlıkları (`Bugün`, `İlerleme`) |
| `--text-h2` | `18px` | `1.33` (`24px`) | `600` | `-0.015em` | Bölüm ve kart grup başlıkları |
| `--text-title` | `15px` | `1.4` (`21px`) | `600` | `-0.01em` | Alışkanlık kart başlıkları, butonlar |
| `--text-body` | `14px` | `1.5` (`21px`) | `400` / `500` | `0` | Gövde metni, input değerleri, ayar satırları |
| `--text-caption` | `12px` | `1.4` (`17px`) | `500` | `0.01em` | Kural özetleri, zaman damgaları, alt etiketler |
| `--text-overline` | `11px` | `1.2` (`13px`) | `600` | `0.06em` | Büyük harf bölüm başlıkları (`BUGÜN`, `DÜN`) |

---

## 3. Spacing, Grid ve Güvenli Alan Ölçeği (4px / 8px Ritim)

| Token | Değer | Kullanım |
| :--- | :--- | :--- |
| `--space-1` | `4px` | İkon–etiket arası sıkı boşluk |
| `--space-2` | `8px` | Çip arası, form etiketi–input arası |
| `--space-3` | `12px` | Kart içi ikincil öğe aralığı |
| `--space-4` | `16px` | Standart kart iç dolgusu (`padding`), liste aralığı |
| `--space-5` | `20px` | Mobil sayfa yatay kenar boşluğu (`gutter`), büyük kart dolgusu |
| `--space-6` | `24px` | Bölümler arası dikey boşluk |
| `--space-8` | `32px` | Masaüstü sayfa içi ana blok ayrımı |
| `--space-12` | `48px` | Boş durum (EmptyState) dikey nefes alanı |

- **Güvenli Alanlar (`Safe Area`):** Alt yüzen navigasyon ve alt yapışık CTA butonları `padding-bottom: calc(16px + env(safe-area-inset-bottom))` kullanır. Kaydırılabilir içerik alt çubuğun altında kalmaması için `96px` alt boşluğa sahiptir.

---

## 4. Border Radius, Elevation ve Gölge Sistemi

| Token | Değer | Kullanım |
| :--- | :--- | :--- |
| `--radius-sm` | `8px` | Küçük rozetler, ısı haritası hücreleri, klavye odak halkası |
| `--radius-md` | `14px` | Input alanları, butonlar, segment kontrol içi |
| `--radius-lg` | `20px` | Alışkanlık kartları, özet kartları, grup kartları |
| `--radius-xl` | `28px` | Modallar, Bottom Sheet üst köşeleri, büyük kahraman kartları |
| `--radius-pill` | `9999px` | Yüzen alt navigasyon çubuğu, `+` FAB, filtre çipleri |

- **Elevation (Light vs Dark):**
  - **Light:** `--shadow-card: 0 2px 10px -2px rgba(20, 32, 28, 0.05), 0 1px 2px rgba(20, 32, 28, 0.04);` | `--shadow-float: 0 12px 32px -8px rgba(20, 32, 28, 0.14);`
  - **Dark:** Gölge yerine `--border-subtle` / `--border-strong` kenarlıkları ve yüzey ton farkı (`#0D1210` -> `#161D1A` -> `#1D2622`) derinlik sağlar.

---

## 5. İkon Sistemi (`lucide-react`)

- **Kural:** Yapısal arayüzde **asla emoji kullanılmaz**. Tüm ikonlar `lucide-react` 24x24 vektör SVG'lerinden gelir.
- **Boyut Tokenları:** `--icon-sm: 16px` (inline rozet/buton), `--icon-md: 20px` (navigasyon, liste satırları), `--icon-lg: 24px` (FAB, başlık aksiyonları).
- **Stroke Kalınlığı:** Varsayılan `1.75px`; aktif navigasyon sekmesinde `2.25px`.
- **Erişilebilirlik:** Yanında metin olan dekoratif ikonlarda `aria-hidden="true"` zorunludur. Yalnızca ikon içeren butonlarda (`IconButton`) açık Türkçe `aria-label` bulunur.

---

## 6. Grafik ve İstatistik Görsel Dili

- **İlerleme Halkası (`ProgressRing`):** `stroke-linecap="round"`, arka plan izi `--border-subtle`, dolgu `--accent-primary`. Merkezde `tabular-nums` yüzde.
- **Haftalık Çubuk Şeridi (`WeeklyBarChart`):** 7 yuvarlatılmış dikey kapsül (`Pzt–Paz`), bugünkü gün vurgulu kenarlıklı.
- **Takvim Isı Haritası (`CalendarHeatmap` — 5 Kademeli):**
  1. Planlanmamış / Duraklatılmış: `--surface-subtle` (çizgisiz)
  2. Planlı ama Boş (`%0`): `--bg-canvas` + `1px solid --border-strong`
  3. Kısmi İlerleme (`%1–99`): `rgba(27, 107, 86, 0.35)` (Dark: `rgba(52, 184, 146, 0.35)`)
  4. Tamamlandı (`%100`): `--accent-primary`
  5. Limit Aşıldı (`at_most` ihlali): `--status-danger` + içinde çapraz/ünlem işareti (renk körlüğü için).

---

## 7. Responsive Breakpoint'ler ve Tema Kuralları

| Breakpoint | Aralık | Düzen Davranışı |
| :--- | :--- | :--- |
| **Mobil (Varsayılan)** | `< 640px` | Tek sütun (`100%`), `20px` yatay boşluk, Yüzen Pill Alt Navigasyon + `+` FAB, diyaloglar `Vaul` Bottom Sheet. |
| **Tablet** | `640px – 1023px` | Ortalanmış `640px` konteyner veya 2 sütunlu özet kartları, alt navigasyon ortalanmış max `460px`. |
| **Masaüstü** | `>= 1024px` | Sabit `240px` Sol Kenar Çubuğu (`DesktopSidebar`), alt navigasyon gizli, `max-width: 920px` ana alan, diyaloglar ortalanmış Modal. |

- **Tema Seçimi (`Sistem` / `Açık` / `Koyu`):** `<html data-theme="light" | "dark">` üzerinden yönetilir. İlk boyamada titremeyi (FOUC) önlemek için `index.html` içinde senkron küçük bir inline tema başlatıcı çalışır; `localStorage` yoksa `prefers-color-scheme` izlenir.
