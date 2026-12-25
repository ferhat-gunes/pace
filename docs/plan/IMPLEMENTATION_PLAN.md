# PACE — Uygulama Geliştirme Planı ve Tutarlılık Denetimi (`IMPLEMENTATION_PLAN.md`)

> **Amaç:** Bu doküman kodlama aşamasına geçildiğinde izlenecek fazları, PACE v1'den yeni'ye veri migrasyon stratejisini, çözülen v1 çelişkilerini ve tüm dokümanlar arası uçtan uca izlenebilirlik matrisini içerir.

---

## 1. Fazlara Ayrılmış Geliştirme Yol Haritası

### Faz 0: Temel Altyapı, Tokenlar ve Sözleşmeler (Hafta 1)
- **Kapsam:** TypeScript strict kurulumu, Tailwind CSS v4 + `DESIGN.md` token dosyası, self-hosted `Plus Jakarta Sans` & `JetBrains Mono` fontları, `shared/schemas/` Zod sözleşmeleri, Hono + Drizzle D1 iskeleti, Vitest + Playwright + Biome CI hattı.
- **Kabul Kriteri:** `npm run build`, `npm run typecheck`, `npm run test` yeşil; `axe-core` ve Lighthouse PWA başlangıç iskeleti hazır.

### Faz 1: Çekirdek Kişisel Alışkanlık Döngüsü `[P0]` (Hafta 2–3)
- **Kapsam:** `/onboarding` (2 adım), `FloatingPillNav` + `QuickAddFab` + `DesktopSidebar`, `/` (`Bugün` ekranı, `DailySummaryCard`, `WeekDateStrip`, ikili/miktar/limit `HabitCard`), `/habits` (`Aktif/Duraklatılan/Arşiv`), `/habits/new` ve `/habits/:id/edit` (versiyonlu kural kaydı), `/habits/:id` detay + `ConfirmationDialog` silme, IndexedDB misafir deposu.
- **Kabul Kriteri:** Misafir kullanıcı 30 saniyede alışkanlık oluşturup işaretleyebilir; sayfa yenilendiğinde veriler korunur; tüm butonlar `>= 44px`.

### Faz 2: Takvim, İlerleme, Hesap ve Çevrimdışı Eşitleme `[P0–P1]` (Hafta 4)
- **Kapsam:** `/progress` (`Hafta/Ay/Yıl`, `TrendAreaChart`, `CalendarHeatmap`, alışkanlık kırılımı), `/auth` (kayıt/giriş/kurtarma kodu + onaylı misafir veri aktarımı `migrate-guest`), IndexedDB çevrimdışı kuyruk + `409 Conflict` çözüm banner'ı + `SyncStatusDot`.
- **Kabul Kriteri:** Çevrimdışı yapılan check-in'ler bağlantı gelince idempotent olarak D1'e yazılır; `409` senaryosu Playwright ile doğrulanır.

### Faz 3: Arkadaşlar, Gruplar, Ortak Alışkanlıklar ve Davetler `[P1]` (Hafta 5–6)
- **Kapsam:** `/social` (`Gruplar` | `Arkadaşlar`), `@kullaniciadi` arama ve arkadaşlık istekleri, `/users/:username` profil görünümü, `/social/groups/new`, `/social/groups/:id` (ortak check-in + `GroupWeeklyMatrix` + rate-limited teşvikler + sahiplik devri), `/invite/:token` deep link önizleme ve giriş sonrası devam akışı.
- **Kabul Kriteri:** İki test kullanıcısı arasında arkadaşlık, grup daveti, ortak check-in ve gruptan ayrılma E2E testleri geçer.

### Faz 4: Bildirimler, Gizlilik, Yedekleme ve PWA Cilası `[P1–P2]` (Hafta 7)
- **Kapsam:** `/notifications` bildirim merkezi, `/profile` ve `/settings/*` alt sayfaları (Profil, Bildirimler & Web Push & Sessiz Saatler, Görünüm Light/Dark/Sistem, Gizlilik & Engelleme, Güvenlik, JSON Export/Import & Hesap Silme), Workbox `injectManifest` Service Worker güncelleme akışı.
- **Kabul Kriteri:** JSON export -> import round-trip testi %100 veri bütünlüğüyle geçer; Push Dispatcher sessiz saatlere uyar.

### Faz 5: Erişilebilirlik, Performans, Güvenlik ve Lansman Doğrulaması (Hafta 8)
- **Kapsam:** Tüm 15 ekran için Light/Dark `@axe-core/playwright` sıfır ihlal taraması, `prefers-reduced-motion` doğrulaması, 375px & 1440px görsel regresyon, JS bundle `< 140 KB` gzip kontrolü, Lighthouse `>= 95` PWA/Accessibility/Best Practices.
- **Kabul Kriteri:** Tüm CI kapıları (unit, integration, E2E, a11y, bundle bütçesi) eksiksiz geçer.

---

## 2. PACE v1 -> yeni Veri Migrasyon Stratejisi

- **Yaklaşım:** Mevcut `migrations/0001–0008` tabloları korunarak üstüne `0009_v2_consolidation.sql` uygulanır.
- **Adımlar:**
  1. D1 tam yedeği alınır.
  2. `friendships`, `user_privacy_settings`, `notifications` tabloları oluşturulur; `habits` tablosuna `group_id` ve `reminder_time` sütunları eklenir.
  3. Eski `group_habits` kayıtları `habits.group_id` ile bağlanır; eski `group_checkins` kayıtları zaten `0007` ile `checkins`'e aktarılmış olduğundan tekrar kopyalanmaz (`INSERT OR IGNORE`).
- **Geri Dönüş (Rollback) ve Dönüşü Olmayan Nokta:** `yeni` API hata oranı 15 dakikalık pencerede `> %1` olursa Cloudflare Pages üzerinden önceki `v1` dağıtımına anında dönülür (`0009` geriye uyumlu eklemeli migrasyon olduğu için `v1` kırılmaz). Eski sütunların düşürüleceği `0010` temizlik migrasyonu ise **point-of-no-return**dür ve ancak 14 gün sorunsuz üretim sonrası çalıştırılır.

---

## 3. PACE v1 Çelişki ve Tutarsızlık Çözüm Raporu

| PACE v1'de Tespit Edilen Çelişki | yeni Dokümanlarındaki Kesin Çözüm |
| :--- | :--- |
| `DESIGN.md` (Scrapbook), `docs/product/` (Brutalism) ve `PaceMascot` (Playful) arasında 3 farklı görsel dil | Tek **`DESIGN.md` ("Sakin İvme")** sistemi; diğer tüm temalar ve maskot kaldırıldı. |
| `MobileNav` ("Rutinler") vs `Sidebar` ("Alışkanlıklar") etiket uyuşmazlığı | Tüm platformlarda tekil etiketler: **`Bugün`, `Alışkanlıklar`, `İlerleme`, `Sosyal`**. |
| `0004` (`groups`) vs `0007` (`habit_participants`) parçalı sosyal veri modeli | `ARCHITECTURE.md` içinde tekilleştirilmiş `friendships` + `groups` + `habits.group_id` + `invites`. |
| `App.jsx` içinde 7 eşzamanlı banner ve her 30s/60s kör polling | `COMPONENTS.md` içinde maks 1 öncelikli `InlineBanner` + `visibilitychange` odaklı yenileme. |
| `user_gamification` (XP/Gems/Confetti) ile sakin disiplin vizyonu arasındaki çelişki | `PRD.md` kapsamında oyunlaştırma mağazası ve konfeti tamamen kaldırıldı. |

---

## 4. Uçtan Uca İzlenebilirlik ve Tutarlılık Matrisi

| Özellik (`PRD`) | Ekran / Rota (`IA`) | Akış (`USER_FLOWS`) | Ana Bileşenler (`COMPONENTS`) | API (`ARCHITECTURE`) | DB Tablosu |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-01, FR-02** | `/habits`, `/habits/new`, `/habits/:id/edit`, `/habits/:id` | Akış 4, Akış 6 | `HabitCard`, `TextInput`, `NumericStepper`, `ConfirmationDialog` | `GET/POST/PATCH/DELETE /habits*` | `habits`, `habit_versions` |
| **FR-03, FR-04** | `/` (`Bugün`) | Akış 5, Akış 12 | `DailySummaryCard`, `WeekDateStrip`, `HabitCard`, `SyncStatusDot` | `PUT /habits/:id/check-ins/:day` | `checkins` |
| **FR-05, FR-06** | `/progress`, `/habits/:id` | Akış 7 | `SegmentedControl`, `StatTile`, `TrendAreaChart`, `CalendarHeatmap` | `GET /stats` | `habits`, `checkins` |
| **FR-07** | `/notifications`, `/settings/notifications` | Akış 10 | `Switch`, `InlineBanner`, `Toast` | `GET /notifications`, `POST /push/subscribe` | `notifications`, `notification_preferences`, `push_subscriptions` |
| **FR-08** | `/social` (`Arkadaşlar`), `/users/:username` | Akış 3, Akış 8 | `TextInput`, `Button`, `Avatar` | `GET /users/search`, `POST /friends/requests*` | `users`, `friendships` |
| **FR-09, FR-10** | `/social/groups/new`, `/social/groups/:id`, `/invite/:token` | Akış 9 | `GroupCard`, `GroupWeeklyMatrix`, `ParticipantStack` | `POST /groups*`, `POST /invites*` | `groups`, `group_members`, `invites`, `group_reactions` |
| **FR-11, FR-12** | `/auth`, `/profile`, `/settings/*` | Akış 2, Akış 11 | `SegmentedControl`, `Switch`, `ConfirmationDialog` | `/auth/*`, `/privacy*`, `/backup/*` | `users`, `credentials`, `sessions`, `user_privacy_settings` |
