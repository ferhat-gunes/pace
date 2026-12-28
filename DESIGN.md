# PACE — Tasarım Sistemi

PACE arayüzü mevcut düzeni korur. Renkler `src/styles/tokens.css` içindeki CSS özel özelliklerinden gelir. Köşe yarıçapı yoktur: düğme, kart, input, nav, modal, çip, anahtar, avatar, nokta, toast ve ilerleme ölçeri karedir.

- **Tipografi:** Self-hosted `Host Grotesk` + `Geist Mono` (`tabular-nums`). Ölçek rem cinsindendir; 16px kökte karşılıklar:
  - Caption `12/16` — `--type-caption` / `--leading-caption`
  - Label, nav, chip `14/20` — `--type-label` / `--leading-label`
  - Body, button, input `16/24` — `--type-body` / `--leading-body`
  - Section, kart başlığı `18/24` — `--type-section` / `--leading-section`
  - Page title `24/32` — `--type-title` / `--leading-title`
  - Welcome / onboarding `28/36` — `--type-welcome` / `--leading-welcome`
  - 12px altı yazı boyutu kullanılmaz.
- **Köşe:** `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-xl`, `--radius-pill` değeri `0`. `rounded-full` kullanılmaz.
- **Kontrol yüksekliği:** `--control-h: 44px`
- **İkon:** uygulama ikonu kare karo, çerçeve yok, zemin koyu `--bg-canvas` `#111318`, `rx` yok, yazı `PACE` büyük harf `#F2B705`. Lucide uçları `square`, birleşimler `miter`.
- **Açık Tema:** zemin `#F8F9FB`, yüzey `#FFFFFF`, ana metin `#17191F`, ikincil `#454D5A`, ayırıcı `#E2E5EC`, kontrol kenarlığı `#828B99`, marka dolgu `#F2B705`, marka yazı `#6A4900`, marka zemin `#FEF7DC`
- **Koyu Tema:** zemin `#111318`, yüzey `#1B1F27`, ana metin `#F5F6F8`, ikincil `#BEC5D0`, ayırıcı `#2B313E`, kontrol kenarlığı `#677080`, marka dolgu `#EFC94C`, marka yazı `#EFC94C`, marka zemin `#2B2515`
- **CTA:** açık `#F2B705` dolgu + `#17191F` yazı; koyu `#EFC94C` dolgu + `#111318` yazı. Sarı üzerinde beyaz yazı yok.
- **İlerleme:** açık dolu `#6A4900` / boş `#E2E5EC`; koyu dolu `#EFC94C` / boş `#2B313E`. Kare kutu alttan yüzdeye kadar dolar; yüzde metni görünür kalır. Çubukta da sayısal değer görünür.
- **Odak:** açık `#6A4900`, koyu `#EFC94C`, `2px` outline ve `2px` offset, `:focus-visible`
- **Durumlar:** varsayılan, hover, focus, active, selected, disabled yalnızca mevcut tokenları kullanır. Disabled opaklık ile soluklaştırılmaz.
- **Seçim:** hafta/ay/yıl ve benzeri tekil seçicilerde onay işareti yoktur. Seçili durum sarı dolgu ve kontrast yazı ile görünür. Alt çizgi yalnızca metin bağlantılarında kullanılır. Tamamlanan alışkanlık işaret kullanır.
- **Hareket:** yay taşması yok, sayı sayacı yok, keskin köşede ölçek hover yok. `will-change` sürekli açık tutulmaz.
- **Bileşen Atölyesi:** Storybook (`npm run storybook`)
