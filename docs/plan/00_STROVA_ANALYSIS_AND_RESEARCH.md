# PACE — Tersine Mühendislik Araştırması ve Strova Kapsamlı Analizi

> **Belge Kapsamı:** Bu doküman iki ana bölümden oluşur: (1) PACE yeniden tasarım sürecinde referans alınabilecek yüksek kaliteli açık kaynak GitHub repolarının 8 kategoriye göre değerlendirilmesi ve (2) ana referans uygulama olan [Strova](https://codeandchill.store/apps/strova) (`https://demo.codeandchill.store/strova/`) için canlı incelemeye dayalı ürün, UX/UI ve teknik analiz.  
> **Epistemik Kural:** Strova bölümündeki her bulgu açıkça `[Doğrudan Gözlemlendi]`, `[Çıkarım]` veya `[Doğrulanamadı]` olarak etiketlenmiştir. Doğrudan doğrulanamayan iç kaynak kod veya çalışma zamanı ayrıntıları kesinlikle tahminle doldurulmamıştır.

---

## Bölüm 1: Tersine Mühendislik ve Kaynak Araştırması (Açık Kaynak GitHub Repoları)

Açık kaynak repolar yalnızca yıldız sayısına göre değil; **güncellik (2025–2026 aktivitesi)**, **dokümantasyon kalitesi**, **lisans/bakım riski** ve **PACE'in gerçek ihtiyaçlarına uygunluk** kriterleriyle değerlendirilmiştir.

### 1.1 Kategori Bazlı Repo Değerlendirme Matrisi

| Kategori | Repo | Yaklaşık Yıldız | Güncellik & Aktiflik | Dokümantasyon Kalitesi | PACE İçin Kullanım Amacı ve Değerlendirme |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Reverse Engineering** | [`mitmproxy/mitmproxy`](https://github.com/mitmproxy/mitmproxy) | ~44k–48k | Çok aktif (düzenli sürümler) | Çok yüksek (resmî dokümanlar, Python addon API) | Canlı web/mobil uygulamaların HTTP/TLS ağ sözleşmelerini, payload yapılarını ve önbellek başlıklarını gözlemlemek için standart araç. |
| **Reverse Engineering** | [`NationalSecurityAgency/ghidra`](https://github.com/NationalSecurityAgency/ghidra) | ~104k | Çok aktif | Yüksek (kapsamlı analiz rehberleri) | İkili (native) uygulama tersine mühendisliği için endüstri standardı; ancak web/PWA odaklı PACE için doğrudan gerekli değildir. |
| **Reverse Engineering** | [`j4k0xb/webcrack`](https://github.com/j4k0xb/webcrack) | ~3.1k | Aktif (niş JS aracı) | Orta (CLI/API odaklı) | Minify/bundle edilmiş Webpack veya obfuscated JS çıktılarını okunabilir modüllere ayırmak için pratik yardımcı; yalnızca izinli/açık demoları anlamada yararlıdır. |
| **Reverse Engineering** | [`ChromeDevTools/devtools-frontend`](https://github.com/ChromeDevTools/devtools-frontend) | ~4.1k | Sürekli güncel (Chromium) | Yüksek | DOM, CSS hesaplanmış stiller, ağ zamanlaması ve animasyon kare-kare incelemesinin temel altyapısı. |
| **Web Application Analysis** | [`microsoft/playwright`](https://github.com/microsoft/playwright) | ~97k–103k | Çok aktif | Çok yüksek | Çoklu viewport ekran yakalama, DOM/ComputedStyle sorgulama, E2E akış doğrulama ve PACE test omurgası. |
| **Web Application Analysis** | [`GoogleChrome/lighthouse`](https://github.com/GoogleChrome/lighthouse) | ~31.4k | Çok aktif | Çok yüksek | LCP, INP, CLS, PWA ve erişilebilirlik metriklerinin nesnel ölçümü için zorunlu denetim motoru. |
| **Web Application Analysis** | [`projectdiscovery/katana`](https://github.com/projectdiscovery/katana) | ~18k | Çok aktif | Yüksek | JS-rendered SPA rotalarını ve uç noktaları keşfetmek için tarama aracı; güvenlik/keşif odaklıdır. |
| **Web Application Analysis** | [`dequelabs/axe-core`](https://github.com/dequelabs/axe-core) | ~7.8k–8.1k | Çok aktif | Çok yüksek | WCAG 2.2 AA otomatik erişilebilirlik ve kontrast denetiminin standart kural motoru. |
| **Frontend Architecture** | [`alan2207/bulletproof-react`](https://github.com/alan2207/bulletproof-react) | ~36k | Güncel referans | Çok yüksek | Özellik-tabanlı (`features/*`) klasörleme, tek yönlü bağımlılık disiplini ve test edilebilir React mimarisi için en pratik rehber. |
| **Frontend Architecture** | [`feature-sliced/documentation`](https://github.com/feature-sliced/documentation) | ~2.4k (+ ekosistem) | Aktif | Çok yüksek | Büyük ölçekli FSD katman disiplini (`app/pages/widgets/features/entities/shared`); PACE ölçeğinde basitleştirilmiş `bulletproof-react` daha düşük soyutlama maliyeti sunar. |
| **Frontend Architecture** | [`honojs/hono`](https://github.com/honojs/hono) | ~33.6k | Çok aktif | Çok yüksek | Cloudflare Workers/Pages Functions üzerinde ultra hafif, tip güvenli REST API yönlendirme ve Zod doğrulama omurgası. |
| **Frontend Architecture** | [`drizzle-team/drizzle-orm`](https://github.com/drizzle-team/drizzle-orm) | ~36.7k | Çok aktif | Çok yüksek | Cloudflare D1 (SQLite) için sıfır runtime şişkinlikli, tip güvenli şema ve migrasyon katmanı. |
| **UI Component Analysis** | [`shadcn-ui/ui`](https://github.com/shadcn-ui/ui) | ~131k–132k | Çok aktif | Çok yüksek | Kopyalanabilir, sahiplenilebilir bileşen kalıpları; paket bağımlılığı kilitlemeden token tabanlı UI kurmak için referans. |
| **UI Component Analysis** | [`storybookjs/storybook`](https://github.com/storybookjs/storybook) | ~91k–92k | Çok aktif | Çok yüksek | Bileşen durumlarını (boş/dolu/hata/loading) izole görselleştirmek ve erişilebilirlik testi koşmak için atölye aracı. |
| **UI Component Analysis** | [`radix-ui/primitives`](https://github.com/radix-ui/primitives) | ~20k | Aktif (kararlı) | Çok yüksek | Dialog, Popover, Tabs, Switch, Select gibi karmaşık ARIA/klavye davranışlarını sıfırdan yazmadan edinmek için başsız (headless) temel. |
| **UI Component Analysis** | [`mui/base-ui`](https://github.com/mui/base-ui) | ~11.7k | Çok aktif | Yüksek | Radix'e güçlü modern alternatif; `transform-origin` ve modern CSS state attributeleriyle yüksek uyum. |
| **Design System Extraction** | [`style-dictionary/style-dictionary`](https://github.com/style-dictionary/style-dictionary) | ~4.9k–5k | Aktif | Çok yüksek | W3C DTCG formatındaki tasarım tokenlarını CSS değişkenlerine ve çoklu platformlara derlemek için endüstri standardı. |
| **Design System Extraction** | [`dembrandt/dembrandt`](https://github.com/dembrandt/dembrandt) | ~4.3k | Aktif (CLI/MCP) | Orta-Yüksek | Canlı web sitelerinden Playwright ile renk, tipografi, spacing ve hover/focus durumlarını otomatik çıkarmak için pratik CLI. |
| **Design System Extraction** | [`projectwallace/wallace-cli`](https://github.com/projectwallace/wallace-cli) | ~648 | Aktif | Orta | CSS karmaşıklığı, renk/font sayısı ve özgüllük (specificity) analizi; düşük yıldızına rağmen CSS hijyeni için çok isabetlidir. |
| **Design System Extraction** | [`uirip/uirip`](https://github.com/uirip/uirip) | Niş / yeni | Deneysel | Düşük-Orta | Canlı DOM'dan Next.js bileşen ağacı çıkaran deneysel pipeline; olgunluk ve kırılganlık riski nedeniyle doğrudan üretim bağımlılığı olarak değil, yalnızca fikir referansı olarak görülmelidir. |
| **Animation Analysis** | [`motiondivision/motion`](https://github.com/motiondivision/motion) | ~31k–37k | Çok aktif | Çok yüksek | `LazyMotion` ile küçültülebilen, kesintiye dayanıklı spring ve jest (gesture) animasyon kütüphanesi. |
| **Animation Analysis** | [`greensock/GSAP`](https://github.com/greensock/GSAP) | ~33k | Çok aktif | Çok yüksek | Karmaşık zaman çizelgesi (timeline) ve scroll koreografisi için güçlü; ancak günlük basit alışkanlık UI'ında gereksiz ağırlık oluşturur. |
| **Animation Analysis** | [`emilkowalski/sonner`](https://github.com/emilkowalski/sonner) | ~13.1k–13.4k | Çok aktif | Yüksek | Kaydırarak kapatma, üst üste yığılma ve sekme gizlendiğinde zamanlayıcı duraklatma gibi kenar durumları çözen hafif toast bileşeni. |
| **Animation Analysis** | [`emilkowalski/vaul`](https://github.com/emilkowalski/vaul) | ~8.7k–8.9k | Aktif | Yüksek | Mobil-öncelikli momentum tabanlı (`velocity > 0.11`) bottom sheet / drawer standardı. |
| **User Flow Analysis** | [`mermaid-js/mermaid`](https://github.com/mermaid-js/mermaid) | ~91.6k | Çok aktif | Çok yüksek | Metin tabanlı, Git dostu akış şemaları (`flowchart`) ve veri modeli (`erDiagram`) dokümantasyonu. |
| **User Flow Analysis** | [`xyflow/xyflow`](https://github.com/xyflow/xyflow) | ~39.5k | Çok aktif | Çok yüksek | İnteraktif düğüm tabanlı akış görselleştirme aracı (yalnızca görsel editör gerekirse). |
| **User Flow Analysis** | [`PostHog/posthog`](https://github.com/PostHog/posthog) | ~31.3k | Çok aktif | Çok yüksek | Gerçek kullanıcı hunisi (funnel), retention ve özellik bayrağı analizi; ancak PACE'in gizlilik odaklı hafif yapısında tam paket yerine minimal olay telemetrisi yeterlidir. |
| **User Flow Analysis** | [`statelyai/xstate`](https://github.com/statelyai/xstate) | ~30.4k | Çok aktif | Çok yüksek | Çevrimdışı kuyruk / eşitleme çakışma çözümünü açık durum makinesi olarak modellemek için referans. |
| **User Flow Analysis** | [`rrweb-io/rrweb`](https://github.com/rrweb-io/rrweb) | ~20.6k | Aktif | Yüksek | DOM oturum kaydı ve tekrar oynatma; hata ayıklama araştırmalarında kullanılır, üretim gizliliğinde dikkatli olunmalıdır. |
| **Mobile-first Architecture** | [`expo/expo`](https://github.com/expo/expo) | ~54.3k | Çok aktif | Çok yüksek | Strova'nın da temelini oluşturan evrensel iOS/Android/Web React Native platformu; native mağaza dağıtımı hedeflenirse birincil seçenektir. |
| **Mobile-first Architecture** | [`ionic-team/ionic-framework`](https://github.com/ionic-team/ionic-framework) | ~52.8k | Çok aktif | Çok yüksek | Mobil navigasyon, güvenli alanlar (`safe-area`) ve iOS/Android adaptif UI kalıpları için güçlü referans. |
| **Mobile-first Architecture** | [`ionic-team/capacitor`](https://github.com/ionic-team/capacitor) | ~17.4k | Çok aktif | Çok yüksek | Mevcut Web/PWA kod tabanını gelecekte App Store / Google Play kabuğuna sarmalamak gerekirse en düşük maliyetli köprü. |
| **Mobile-first Architecture** | [`vite-pwa/vite-plugin-pwa`](https://github.com/vite-pwa/vite-plugin-pwa) | ~4.3k | Çok aktif | Yüksek | Service Worker (`injectManifest`), offline shell ve PWA güncelleme yaşam döngüsü için standart Vite eklentisi. |

### 1.2 Yıldız Sayısı Dışındaki Kritik Değerlendirme Notu
- **Yıldız != Proje Uygunluğu:** Örneğin `GSAP` (~33k) ve `PostHog` (~31.3k) çok popülerdir; ancak bir alışkanlık takip PWA'sında ana sayfa yükünü artırmak veya aşırı analitik scripti çalıştırmak PACE'in sakin ve hızlı doğasına aykırıdır.
- **Düşük Yıldızlı Ama Yüksek Değerli Araçlar:** `vite-plugin-pwa` (~4.3k), `wallace-cli` (~648) ve `dembrandt` (~4.3k) daha düşük yıldız sayılarına sahip olmalarına karşın doğrudan PWA önbellekleme, CSS hijyeni ve tasarım token çıkarma işlerinde yüksek kaldıraç sağlar.

---

## Bölüm 2: Strova Uygulamasının Kapsamlı Analizi

Bu bölümde `https://codeandchill.store/apps/strova` ürün sayfası ve canlı demo `https://demo.codeandchill.store/strova/` üzerinde yapılan doğrudan tarayıcı incelemesinin bulguları sunulmaktadır.

### 2.1 Ürün ve Özellik Mimarisi

#### Uygulamanın Amacı ve Konumlandırması
- `[Doğrudan Gözlemlendi]` Strova, CodeandChill mağazasında **$149.25** (normal $199, %25 indirimli) fiyatla satılan, **iOS ve Android** hedefli bir **fitness, antrenman, aktivite ve beslenme takip mobil uygulama şablonudur (template)**.
- `[Doğrudan Gözlemlendi]` Tüketiciye açık canlı bir SaaS veya App Store uygulaması değildir; geliştiricilerin/ajansların kendi marka ve verileriyle özelleştirip yayınlayabileceği bir şablondur.
- `[Doğrudan Gözlemlendi]` Kendi backend'i yoktur; örnek verilerle gelir ve tüm verileri cihazda yerel bir store dosyası üzerinden saklar (uygulama yeniden başlatıldığında veriler korunur).

#### Tüm Sayfalar, Ekranlar ve Sitemap Hiyerarşisi
`[Doğrudan Gözlemlendi]` Canlı demo üzerindeki Expo Router `/strova/_sitemap` çıktısına göre uygulama **17 rota dosyası** içerir:
1. **Alt Sekme Çubuğu (`(tabs)/_layout.tsx` — 4 sekme + 1 ayrık `+` FAB):**
   - `Home` (`/strova/?preview=in` — `index.tsx`)
   - `Workouts` (`/strova/workouts`)
   - `Activity` (`/strova/activity`)
   - `Food` (`/strova/nutrition`)
   - Sağda ayrık mercan (`#f2805f`) yuvarlak `+` (`Quick add`) aksiyon butonu: `Start workout`, `Log food`, `Log weight` menüsünü açar.
2. **Kimlik ve İlk Açılış Rotaları:**
   - `/strova/onboarding`: 3 slaytlı karşılama karuseli (`S` rozeti + `Skip` + `Next` / `Get Started`).
   - `/strova/sign-in`: `Sign in` / `Sign up` sekmeli giriş ekranı, `"Fill in the demo account"` (`alex@strova.app` / `strova123`) yardımcı butonu ve `Reset password` akışı.
   - `/strova/setup`: Kayıt sonrası kurulum sihirbazı (ürün sayfasına göre hedef, seviye, yaş, boy, kilo alanları içerir; oturumsuz erişimde `/strova/sign-in` rotasına yönlendirir).
3. **Detay ve Akış Rotaları:**
   - `/strova/workout/[id]`: Antrenman detayı (kahraman görsel, eğitmen/ekipman, süre/kcal/seviye özet kartı, genişletilebilir egzersiz akordiyonları, sabit alt `Start Workout` butonu).
   - `/strova/session/[id]`: Canlı antrenman oynatıcısı (çok segmentli ilerleme çubuğu, `WORK` turkuaz zamanlayıcı halkası, `REST` amber dinlenme halkası, `Previous / Pause / Next`, ses/haptik açma/kapama, kapatmada `"End this workout?"` alt sayfası).
   - `/strova/log-food`: Öğün sekmeli (`Breakfast`, `Lunch`, `Dinner`, `Snacks`) yemek arama ve 16 hazır besin ekleme ekranı.
   - `/strova/profile` & `/strova/edit-profile`: Kullanıcı özet kartı (`6 Workouts`, `1.6k kcal Burned`, `6 days Streak`, `63.4 kg Weight`), hedef/seviye rozetleri ve 5 ayar satırı.
   - `/strova/goals`: 8 günlük hedef için `-` / `+` adım ayarlayıcı (`Steps`, `Move`, `Exercise`, `Stand`, `Calories eaten`, `Protein`, `Water`, `Workouts a week`).
   - `/strova/body`: Mevcut kilo, başlangıç–hedef ilerleme çubuğu, trend alan grafiği ve 4 segmentli BMI göstergesi.
   - `/strova/history`: Haftalık özet ve günlere göre gruplanmış antrenman geçmişi.
   - `/strova/challenges`: 6 günlük seri banner'ı, aktif meydan okumalar (`Leave`), keşfedilebilir meydan okumalar (`21k joined` + `Join`) ve 3x2 kilitli/açık rozet ızgarası.
   - `/strova/notifications`: `TODAY`, `YESTERDAY`, `TUE, DEC 22` gruplu bildirim akışı, okunmamış mercan noktalar ve `Read all` butonu.

#### Kullanıcı Rolleri, Sosyal Etkileşim, Boş/Hata Durumları
- `[Doğrudan Gözlemlendi]` **Roller:** Tekil kullanıcı modeli (`signed-in` / `signed-out`). Admin, grup yöneticisi veya arkadaş rolü yoktur.
- `[Doğrudan Gözlemlendi]` **Sosyal Etkileşim Sınırı:** Bildirimler ekranında `"Maya joined your challenge"` ve Meydan Okumalar ekranında katılımcı sayıları (`21k joined`, `5.6k joined`) görünmesine rağmen **arkadaş ekleme, kullanıcı profili görüntüleme, ortak alışkanlık grubu, davet bağlantısı veya sohbet ekranı yoktur**.
- `[Doğrudan Gözlemlendi]` **Boş, Yükleniyor ve Yönlendirme Durumları:**
  - Beslenme ekranında boş öğün satırı yumuşak bir öneriyle doldurulmuştur: `Nothing yet · Try: Salmon with Veggies` + `+`.
  - Storefront önizleme iframe'i yüklenirken `"Opening Strova..."` katmanı gösterilir.
  - Korumalı rotalara oturumsuz erişimde otomatik `/strova/sign-in` yönlendirmesi, tanımsız rotalarda Expo Router `"Unmatched Route"` ekranı çalışır.
  - `[Doğrulanamadı]` Uygulama içi form doğrulama hata mesajlarının tam metinleri ve yerel depolama hata kurtarma davranışları tüm kenar durumlar için tetiklenmemiştir.

---

### 2.2 UI/UX ve Tasarım Sistemi

`[Doğrudan Gözlemlendi]` Storefront (`codeandchill.store`) sert brutalist/editoryal (`Archivo Variable`, `#f0eee9`/`#201e1d`, `2px` çerçeve, `0px` köşe yarıçapı) bir vitrin kullanırken, **Strova uygulamasının kendisi (`demo.codeandchill.store/strova/`) yumuşak, havadar, yarı saydam cam yüzeyli (soft glassmorphic) modern bir mobil dil** kullanır. Bu ayrım kritik öneme sahiptir; referans alınacak olan vitrin değil Strova uygulamasıdır.

| Tasarım Boyutu | Doğrudan Gözlemlenen Değerler (Strova Uygulaması) |
| :--- | :--- |
| **Tipografi** | `Urbanist_700Bold` (başlıklar: `30px`, `24px`, `20px`, `15px`; rozetler: `12.5px`; harf aralığı `-0.6px` / `-0.48px`), `Urbanist_500Medium` (alt başlık/etiket: `13.5px`). Tüm sayılarda `font-variant: tabular-nums`. |
| **Light Tema** | Arka plan `#eef3ef` + yumuşak çapraz gradyan (`rgb(214,238,230) → rgb(243,240,234) → rgb(251,225,211)`). Kartlar: `rgba(255,255,255,0.64)` + `rgba(255,255,255,0.9)` kenarlık + hafif gölge (`rgb(93,124,116)` tonlu). Ana metin `#17302b`, ikincil metin `#62756f`, vurgu turkuaz `#17796a`, soft dolgu `#d3eee7`. |
| **Dark Tema** | Arka plan `#0d1513` + ortam gradyanı (`rgb(15,33,29) → rgb(16,22,20) → rgb(34,22,15)`). Kartlar: `rgba(255,255,255,0.07)` + `rgba(255,255,255,0.08)` kenarlık. Ana metin `#eaf3f0`, ikincil metin `#93a6a0`, birincil turkuaz `#22917f` / `#2B5C53`, parlak nane vurgu `#6fd6c2`, mercan `#f2805f` / `#FF9A7E` (`rgba(242,128,95,0.16)` rozet), amber `#F0B04F`. |
| **İkon Seti** | `24x24` viewBox çizgisel SVG ikonlar (`19px–21px` render), `stroke-width: 2–2.3`, `stroke-linecap="round"`, `stroke-linejoin="round"` (Lucide stiliyle uyumlu). |
| **Navigasyon Kalıbı** | Yüzen hap (floating pill) alt çubuk: aktif sekme koyu turkuaz hap içinde ikon + etiket; pasif sekmeler yalnızca ikon. Sağda ayrık dairesel mercan `+` FAB. |
| **Mikro Etkileşimler** | Ana sayfa ilerleme yüzdesi, yakılan kalori ve besin kalorisinde kayan rakamlı **odometre (0..9 stack)** animasyonu; su bardaklarında 8 adet interaktif doldurma/boşaltma butonu; `expo-image` `cross-dissolve` (260ms); `prefers-reduced-motion` desteği. |
| **Responsive Storefront** | Masaüstünde (`>= 62rem`) canlı Telefon/Tablet önizleme tezgahı + 13 ekranlı yan seçici; mobilde (`390x844`) iframe kaldırılıp video reel + sabit alt satın alma çubuğuna dönüşür. |

---

### 2.3 Teknik Mimari ve Kodlama Altyapısı

| Teknik Katman | Doğrudan Gözlemlenen | Çıkarım | Doğrulanamayan (Ücretli ZIP İçinde) |
| :--- | :--- | :--- | :--- |
| **Framework & Router** | Expo SDK `58.0.0`, Expo Router (file-based `src/app/` — 17 dosya), React Native, React Native Web (`#root` export), TypeScript. | Tek kod tabanıyla iOS, Android ve Web export hedeflenmiş. | Bileşenlerin iç TSX yapısı, prop arayüzleri ve Expo Router layout konfigürasyon ayrıntıları. |
| **Animasyon & Görsel** | Reanimated (specs kartında listelenmiş), `expo-image` (`cross-dissolve` / `flip` CSS kuralları), odometre rakam stack'i. | Reanimated worklet'leri ile native 60fps animasyon hedeflenmiş. | Reanimated `useSharedValue` / `withSpring` parametreleri ve jest handler kodları. |
| **State & Veri** | Backend yok; tek store dosyası (`src/store/`, 5 dosya) ile cihazda yerel kalıcılık; `src/data/photos.ts` + 24 fotoğraf. | Muhtemelen `AsyncStorage` veya MMKV + Context/Zustand benzeri hafif store. | Gerçek state kütüphanesi (Zustand vs Context), şema validasyonu ve migrasyon kodu. |
| **Klasör Organizasyonu** | Ürün sayfasında listelenen yapı: `src/app/ (19)`, `src/screens/ (17)`, `src/components/ (15)`, `src/store/ (5)`, `src/theme/ (3)`, `src/utils/ (3)`, `.maestro/flows/ (6)`. | Ekranlar (`screens/`) ve rota kabukları (`app/`) bilinçli olarak ayrılmış. | Dosya adlandırma kuralları, barrel export'lar ve tema token dosyalarının tam içeriği. |
| **Test & Kalite** | `vitest.config.ts` (23 unit test), `.maestro/flows/` (6 E2E mobil akış), `eslint.config.js`, `.prettierrc.json`. | Temel iş mantığı Vitest ile, uçtan uca akışlar Maestro ile doğrulanıyor. | Test kapsamı (coverage), mock stratejisi ve CI/CD iş akışı. |
| **Paket Boyutu** | 30 npm bağımlılığı, `71 KB` gzipped kod boyutu (ürün specs kartı). | Hafif tutulmuş bağımlılık ağacı. | `package.json` içindeki tam bağımlılık ve sürüm listesi. |

---

### 2.4 Strova'dan PACE'e Stratejik Çıkarımlar

#### Benimsenmesi Gereken Güçlü Yönler
1. **Hafif ve Sakin Görsel Hiyerarşi:** Tek bir birincil hedef halkası (`%83`), 7 günlük kompakt çubuk şeridi ve `tabular-nums` sayısal disiplin. Karmaşa yok, her kart tek bir soruyu yanıtlıyor.
2. **Yüzen Alt Navigasyon + Ayrık `+` FAB:** 4 temel sekmeyi temiz tutarken en sık yapılan eylemi (yeni alışkanlık / hızlı kayıt) tek dokunuşla erişilebilir kılıyor.
3. **Etkili Boş Durum Rehberliği:** `"Nothing yet · Try: ..." + "+"` kalıbı, boş ekranı pasif bir hata yerine tek dokunuşluk bir aksiyona dönüştürüyor.
4. **Dönem Seçicili İlerleme Ekranı:** `Hafta / Ay / Yıl` seçicisi ile trend grafiği ve detay kırılımlarının aynı ekranda temiz sunulması.
5. **Gruplanmış Bildirim Merkezi:** Tarih başlıkları (`BUGÜN`, `DÜN`) ve tek tıkla "Tümünü okundu işaretle" ergonomisi.

#### PACE'e Alınmaması Gereken / Uygunsuz Yönler
1. **Alan Şişkinliği (Fitness/Beslenme Odağı):** Yemek kaydı, kalori odometresi, makro halkaları, BMI hesaplayıcı ve egzersiz oynatıcısı PACE'in "alışkanlık ve disiplin yönetimi" odağını bozar; PACE'te **olmamalıdır**.
2. **Backend ve Senkronizasyon Yokluğu:** Strova yalnızca yerel demo şablonudur. PACE ise çoklu cihaz senkronizasyonu, misafirden buluta aktarım ve gerçek zamanlı grup takibi gerektirir.
3. **Sosyal Grafik Eksikliği:** Strova'da gerçek arkadaşlık, grup ve ortak alışkanlık takibi yoktur. PACE'in temel değer önerilerinden biri küçük, samimi hesap verebilirlik gruplarıdır.
4. **Aşırı Cam Efekti ve Gradyan Riski:** Düşük performanslı mobil tarayıcılarda ağır `backdrop-filter` ve çoklu ortam gradyanları okunabilirliği düşürebilir. PACE daha dengeli, yüksek kontrastlı yarı-mat yüzeyler kullanmalıdır.
