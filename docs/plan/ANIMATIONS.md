# PACE — Animasyon ve Etkileşim Standartları (`ANIMATIONS.md`)

> **Temel Felsefe:** PACE'te hareket yalnızca **mekânsal tutarlılık**, **anlık dokunma geri bildirimi** veya **durum geçişini yumuşatma** amacıyla vardır. Konfeti patlamaları, zıplayan maskotlar ve uzun bekleme animasyonları yasaktır. Her arayüz animasyonu `< 300ms` sınırında kalır ve kesintiye (interruption) dayanıklıdır.

---

## 1. Animasyon Karar ve Sıklık Matrisi

| Etkileşim Sıklığı | Örnekler | Animasyon Kararı |
| :--- | :--- | :--- |
| **100+ kez/gün & Klavye Kısayolları** | Sekme odağı, arama kutusu yazımı, klavye ok tuşları | **0ms (Animasyon yok).** Gecikme hissini önler. |
| **Günde onlarca kez** | Kart hover, liste kaydırma, hızlı `-`/`+` miktar adımı | Yalnızca anlık `120ms` basma tepkisi (`scale(0.97)`); giriş/çıkış animasyonu yok. |
| **Ara sıra** | Bottom Sheet (`Vaul`), Modal, Toast (`Sonner`), Popover | Standart `150–260ms` `ease-out` veya spring geçişi. |
| **Nadir / İlk kez** | Onboarding slayt geçişi, günün tüm alışkanlıkları tamamlandığında halka dolumu | İnce, sakin tatmin (örn. `ProgressRing` stroke dolumu `300ms`). |

---

## 2. Easing Eğrileri ve Süre Tokenları

Yerleşik zayıf CSS easing'leri (`ease-in` dahil) yerine güçlü özel eğriler kullanılır. **UI elemanlarında asla `ease-in` kullanılmaz** (başlangıcı yavaş olduğu için arayüzü hantal hissettirir).

```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);

  --dur-press: 120ms;
  --dur-popover: 160ms;
  --dur-control: 200ms;
  --dur-sheet: 260ms;
}
```

- **Asimetrik Giriş / Çıkış:** Açılışlar ve kullanıcı kararı gerektiren basılı tutmalar bilinçli, kapanışlar/iptaller her zaman daha hızlıdır (`200ms` vs `150ms`).

---

## 3. Spring Fizik Konfigürasyonları

Yalnızca sürüklenebilir jestler ve yarıda kesilebilen etkileşimler için `motion/react` (`LazyMotion` + `domAnimation`) springleri kullanılır; geri kalan tüm geçişler off-main-thread **CSS Transitions** veya **WAAPI** ile yapılır.

- **Standart UI Spring (Tab hapı, paylaşılabilir düzen):** `{ type: "spring", duration: 0.32, bounce: 0.12 }`
- **Jest / Sürükleme Spring'i (Bottom Sheet):** `{ type: "spring", stiffness: 320, damping: 30, mass: 1 }`
- **Yasak:** `scale(0)` değerinden giriş animasyonu başlatmak yasaktır. Tüm açılışlar **`scale(0.95); opacity: 0;`** değerinden başlar.

---

## 4. Bileşen Bazlı Mikro Etkileşim Spesifikasyonları

| Bileşen / Olay | Teknik Uygulama | Özellikler |
| :--- | :--- | :--- |
| **Buton ve Kart Basma (`:active`)** | CSS `transition: transform 120ms var(--ease-out)` | `:active { transform: scale(0.97); }`. Layout kaymasına yol açmaz. |
| **Check-in Tik Tamamlama** | SVG `stroke-dashoffset` + `ProgressRing` geçişi (`240ms`) | Sayısal değişimlerde `tabular-nums` korunur; ağır odometre yerine net sayı + halka dolumu. |
| **Popover / Hızlı Sayısal Giriş** | `transform-origin: var(--radix-popover-content-transform-origin)` | Tetikleyici noktasından `scale(0.95)` -> `scale(1)` ve `opacity` (`160ms`). Modallar `center` kalır. |
| **Yüzen Alt Sekme Hapı** | `clip-path` veya `layoutId` spring (`240ms`) | Aktif sekme metni + ikonu pürüzsüz kayar; klavye odağını engellemez. |
| **Mobil Bottom Sheet (`Vaul`)** | Hız tabanlı kapatma + sınır sönümleme | `velocity > 0.11` veya eşik mesafe aşılırsa kapanır; yukarı çekişte sürtünme uygulanır. |
| **Kalıcı Silme Onayı (Opsiyonel)** | `clip-path: inset(0 100% 0 0)` dolgu | Basılı tutma kullanılırsa `1.5s linear` dolar, bırakınca `180ms ease-out` geri döner; her zaman standart tıklama + onay alternatifi sunulur. |
| **Liste Stagger (İlk Yükleme)** | `30ms` gecikme, en fazla ilk 5 kart | Etkileşimi kesinlikle bloke etmez; filtre değişimlerinde tekrar oynamaz. |
| **Durum Metni Çapraz Geçişi** | Hafif `filter: blur(2px)` + `opacity` (`180ms`) | Eski ve yeni buton etiketinin üst üste binme sertliğini gizler (`blur <= 4px`). |

---

## 5. Performans ve GPU Kuralları

1. **Yalnızca GPU Özellikleri:** Sadece `transform`, `opacity` ve `clip-path` canlandırılır. `width`, `height`, `top`, `left`, `margin`, `padding` animasyonu **yasaktır**.
2. **Parent CSS Değişkeni Güncelleme Yasağı:** Sürükleme sırasında üst kapsayıcıda `--swipe-amount` gibi CSS değişkeni güncellenmez (tüm alt öğelerde stil yeniden hesaplaması tetikler); doğrudan öğenin `element.style.transform` değeri güncellenir.
3. **Motion Donanım Hızlandırması:** Ana iş parçacığı yoğun yük altındayken `motion` kısayolları (`x`, `y`) yerine tam CSS `transform` dizgileri veya CSS transition tercih edilir.

---

## 6. Erişilebilirlik ve Cihaz Kuralları

- **Hareket Azaltma (`prefers-reduced-motion: reduce`):**
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 120ms !important;
    }
    /* Konum/transform hareketleri kapatılır; yalnızca yumuşak opacity korunur */
  }
  ```
- **Dokunmatik Cihaz Hover Koruması:** Tüm hover büyütme/renk efektleri `@media (hover: hover) and (pointer: fine)` içine alınır; mobilde dokunma sonrası takılı kalan hover hataları önlenir.
