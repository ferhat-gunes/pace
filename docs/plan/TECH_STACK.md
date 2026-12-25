# PACE — Teknoloji Seçimleri ve Gerekçeleri (`TECH_STACK.md`)

> **Karar İlkesi:** Hiçbir teknoloji yalnızca popüler olduğu için seçilmemiştir. Her katman **proje gereksinimleri**, **bundle/çalışma zamanı performansı**, **bakım kolaylığı**, **ölçeklenebilirlik** ve **işletme maliyeti** eksenlerinde 2–3 gerçek alternatifle kıyaslanarak seçilmiştir.

---

## 1. Kategori Bazlı Karşılaştırma ve Nihai Kararlar

| Katman | Değerlendirilen Alternatifler | Nihai Seçim | Gerekçe (PACE Bağlamında) |
| :--- | :--- | :--- | :--- |
| **1. Frontend Framework** | **A)** React 19 + TypeScript + Vite<br>**B)** Next.js App Router<br>**C)** SvelteKit | **React 19 + TypeScript + Vite** | PACE oturum arkasında çalışan, çevrimdışı öncelikli bir uygulama (app) kabuğudur; SSR/RSC karmaşıklığına (Next.js) ihtiyacı yoktur. Mevcut React 19 bilgi birikimi korunur, TypeScript strict mod ile v1'deki sessiz tip hataları biter. |
| **2. Routing** | **A)** TanStack Router<br>**B)** React Router v7<br>**C)** Hash Routing (v1) | **TanStack Router** | Deep link (`/invite/:token`), arama parametreleri (`?groupId=`) ve alt görünümler için tam tip güvenliği ve otomatik lazy-chunk bölünmesi sağlar. |
| **3. CSS & Styling** | **A)** Tailwind CSS v4 + CSS Tokenları<br>**B)** Vanilla CSS Modules<br>**C)** CSS-in-JS (Styled/Emotion) | **Tailwind CSS v4 + CSS Tokens** | v4'ün CSS-first `@theme` yapısı `DESIGN.md` tokenlarıyla birebir örtüşür; sıfır runtime CSS-in-JS maliyeti, kullanılmayan sınıfların temizlenmesi ve v1'deki çoklu CSS dosyası çakışmasının bitirilmesi. |
| **4. Component Sistemi** | **A)** Radix UI Primitives + Vaul + Sonner<br>**B)** MUI Base UI<br>**C)** Ağır UI Kit (MUI / Chakra) | **Radix UI + Vaul + Sonner** | WCAG 2.2 uyumlu odak yönetimi, klavye navigasyonu, mobil sürüklenebilir bottom sheet (`vaul`) ve kenar-durum güvenli toast (`sonner`) ile en hafif erişilebilir temel. |
| **5. Animation Framework** | **A)** CSS Transitions/WAAPI + Motion (`LazyMotion`)<br>**B)** GSAP<br>**C)** Tam Framer Motion paketi | **CSS/WAAPI + Motion (`LazyMotion`)** | Ana iş parçacığından bağımsız CSS/WAAPI hızı + yalnızca jest/layout gerektiren noktalarda ~15KB'lık `LazyMotion`. GSAP lisans/boyut maliyeti gereksizdir. |
| **6. Icon Library** | **A)** `lucide-react`<br>**B)** `@phosphor-icons/react`<br>**C)** Heroicons | **`lucide-react`** | Strova'nın çizgisel ikon diliyle uyumlu, tree-shakeable, tutarlı 24x24 ızgara ve mevcut PACE v1 bağımlılığıyla sıfır geçiş sürtünmesi. |
| **7. State Management** | **A)** TanStack Query v5 + Zustand + IndexedDB (`idb`)<br>**B)** Redux Toolkit<br>**C)** Saf React Context | **TanStack Query + Zustand + IndexedDB** | Sunucu önbelleği/iyimser güncelleme (TanStack Query) ile UI/çevrimdışı kuyruk durumunu (Zustand + IDB) net ayırır; v1'deki dağınık hook ve `localStorage` sınırlarını çözer. |
| **8. Backend** | **A)** Cloudflare Workers/Pages Functions + Hono<br>**B)** Node/Fastify VPS<br>**C)** Supabase Edge | **Cloudflare Workers/Pages + Hono** | Mevcut Cloudflare altyapısını korur. Hono (~14KB), v1'deki 538 satırlık monolitik `[[path]].js` dosyasını modüler, tip güvenli middleware ve rotalara böler. |
| **9. Database** | **A)** Cloudflare D1 (SQLite) + Drizzle ORM<br>**B)** Supabase Postgres<br>**C)** Turso/libSQL | **Cloudflare D1 + Drizzle ORM** | Sıfır soğuk başlatma gecikmesi, D1 üzerinde yerel SQLite performansı ve mevcut `0001–0008` verilerinin in-place taşınabilmesi. Drizzle sıfır runtime maliyetiyle şema güvenliği sunar. |
| **10. Authentication** | **A)** First-party Cookie (`__Host-pace_session`) + PBKDF2-SHA256 + Kurtarma Kodu<br>**B)** Clerk / Auth0<br>**C)** Better Auth | **First-party Session + PBKDF2 + Kurtarma Kodu** | Üçüncü parti auth maliyeti ve harici script yükü olmadan mevcut güvenli D1 oturum yapısını korur; misafirden buluta kesintisiz geçişi destekler. |
| **11. API Mimarisi** | **A)** REST JSON (`/api/v1/*`) + Hono + Zod<br>**B)** GraphQL<br>**C)** tRPC | **REST JSON `/api/v1/*` + Zod** | PWA Service Worker önbellekleme, idempotency key header'ları ve gelecekte olası Capacitor/mobil istemcilerle en sade, standart sözleşme. |
| **12. Form & Validation** | **A)** React Hook Form + Zod<br>**B)** Valibot<br>**C)** Manuel state | **React Hook Form + Zod** | İstemci formu, API girişi (`@hono/zod-validator`) ve JSON yedek içe aktarımı için **tek paylaşılan Zod şeması** (sıfır kural tekrarı). |
| **13. Testing Framework** | **A)** Vitest + RTL + Playwright + axe-core<br>**B)** `node:test` + Playwright<br>**C)** Jest + Cypress | **Vitest + RTL + Playwright + axe-core** | Vite ile ortak yapılandırma, hızlı birim/bileşen testleri (Vitest) ve gerçek tarayıcı E2E + otomatik WCAG denetimi (Playwright + axe-core). |
| **14. Build, Deploy & Monitoring** | **A)** Vite + `vite-plugin-pwa` + Wrangler + GitHub Actions + Sentry + CF Analytics<br>**B)** Özel build scriptleri | **Vite + `vite-plugin-pwa` + Wrangler + Sentry** | v1'deki elle yazılmış `sw.js` hash enjeksiyonu yerine standart Workbox `injectManifest`; PII temizlenmiş Sentry ile üretim hata görünürlüğü. |

---

## 2. Bağımlılık ve Performans Bütçesi

- **İlk Yükleme JS Bütçesi:** `< 140 KB` gzipped (route bazlı lazy-loading ile `/progress`, `/social`, `/settings/*` ilk paketten çıkarılır).
- **LCP Hedefi:** `< 1.8 sn` (self-hosted WOFF2 fontlar + sıfır harici CDN engelleyici script).
- **Bağımlılık Hijyeni:** `canvas-confetti`, `@astryxdesign/*`, kullanılmayan legacy polyfill'ler ve çoklu CSS katmanları tamamen çıkarılır.
