# PACE — Teknik Mimari ve Altyapı (`ARCHITECTURE.md`)

> **Kapsam:** Sistem topolojisi, klasör organizasyonu, ilişkisel veri modeli (D1/Drizzle), `/api/v1/*` sözleşmeleri, çevrimdışı/OCC eşitleme protokolü, güvenlik matrisi, mimari karar kayıtları (ADR) ve tersine risk analizi (Pre-Mortem).

---

## 1. Üst Düzey Sistem Mimarisi

```mermaid
flowchart LR
  User["Kullanıcı (Mobil PWA / Masaüstü)"] --> SPA["React 19 + TanStack Router"]
  SPA --> Cache["TanStack Query + Zustand"]
  Cache --> IDB["IndexedDB (Misafir Verisi + Çevrimdışı Kuyruk)"]
  SPA --> SW["Service Worker (Workbox PWA Shell + Web Push)"]
  SPA -->|"HTTPS JSON /api/v1/*"| Edge["Cloudflare Pages / Workers (Hono + Zod)"]
  Edge --> D1[("Cloudflare D1 SQLite")]
  Cron["Cloudflare Cron Worker (Push Dispatcher)"] --> D1
  Cron -->|"RFC 8291/8292 Web Push"| SW
```

---

## 2. Klasör Yapısı ve Bağımlılık Yönü

Tekrarlanan kodları (`assets/js/` vs `src/lib/` gibi) ve aşırı soyutlamayı önlemek için **`shared` -> `features` -> `app`** tek yönlü bağımlılık kuralı uygulanır:

```text
pace/
├── shared/
│   ├── schemas/        # İstemci + Sunucu ortak Zod şemaları (habit, checkin, social, backup)
│   └── domain/         # Saf kurallar (rules.ts, statistics.ts, date.ts — yan etkisiz)
├── src/
│   ├── app/            # Router, QueryClient, ThemeProvider, AppShell
│   ├── features/
│   │   ├── auth/       # Giriş, kayıt, kurtarma, misafir veri aktarımı
│   │   ├── habits/     # Bugün, Alışkanlıklar, Detay, Form, Offline Kuyruk
│   │   ├── progress/   # İlerleme grafikleri, ısı haritası
│   │   ├── social/     # Arkadaşlar, Gruplar, Ortak Matris, Davetler
│   │   └── settings/   # Profil, Bildirim, Gizlilik, Güvenlik, Yedek
│   ├── components/ui/  # Token tabanlı temel UI primitifleri (Button, Card, Sheet, Charts)
│   └── styles/         # tokens.css, base.css (tek stil kaynağı)
├── functions/
│   ├── api/v1/         # Hono modüler rotalar (auth, habits, checkins, social, push, backup)
│   ├── db/             # Drizzle şema ve sorgu yardımcıları
│   └── middleware/     # Güvenlik başlıkları, CSRF origin, auth, rate-limit
├── workers/
│   └── push-dispatcher.ts
└── migrations/         # 0001..0008 (v1) + 0009_v2_consolidation.sql
```

- **Katı Kural:** `features/*` birbirini doğrudan import etmez; ortak iş mantığı `shared/domain/` içinde, ortak tipler `shared/schemas/` içindedir.

---

## 3. Veritabanı Şeması ve İlişkisel Model (Cloudflare D1)

```mermaid
erDiagram
  users ||--o| credentials : "has"
  users ||--o| user_privacy_settings : "configures"
  users ||--o| notification_preferences : "sets"
  users ||--o{ sessions : "holds"
  users ||--o{ habits : "owns"
  users ||--o{ friendships : "participates"
  users ||--o{ group_members : "joins"
  groups ||--o{ group_members : "has"
  groups ||--o{ habits : "scopes"
  groups ||--o{ group_reactions : "tracks"
  habits ||--o{ habit_versions : "versions"
  habits ||--o{ checkins : "records"
  users ||--o{ notifications : "receives"
```

### Temel Tablolar (17 Tablo — v1'den Temiz Konsolidasyon)
1. **Kimlik ve Gizlilik:** `users` (`id, email, username, display_name, week_start, timezone, created_at, updated_at`), `credentials`, `sessions`, `rate_limits`, `user_privacy_settings` (`user_id, profile_visibility, allow_friend_requests, allow_group_invites, blocked_user_ids_json`).
2. **Alışkanlık Çekirdeği:** `habits` (`id, user_id, group_id NULLABLE, name, tracking, direction, unit, target, schedule_type, schedule_days, times_per_week, reminder_time, start_date, paused, archived_at`), `habit_versions` (`id, habit_id, effective_from, settings_json`), `checkins` (`id, user_id, habit_id, habit_date, value, revision, note, idempotency_key, deleted, updated_at`).
3. **Sosyal & Davetler:** `friendships` (`id, requester_id, addressee_id, status: pending|accepted|blocked`), `groups` (`id, name, description, owner_id`), `group_members` (`id, group_id, user_id, role: owner|member`), `invites` (`id, type: group|friend, group_id, inviter_id, token, status, expires_at`), `group_reactions` (`id, group_id, sender_id, target_id, habit_date, reaction_type`).
4. **Bildirimler:** `notifications` (`id, user_id, type, payload_json, read_at, created_at`), `notification_preferences`, `push_subscriptions`, `native_push_tokens`.

- **v1 -> yeni Şema Dönüşümü:** `user_gamification` ve `debt`/`progression` alanları yeni UI'da kullanılmaz (veritabanı migrasyonunda veri kaybı olmadan emekliye ayrılır). `0007` ile gelen dağınık `habit_participants` yapısı, grup kapsamlı alışkanlıklarda `habits.group_id` + `group_members` üzerinden tekilleştirilir.

---

## 4. API Sözleşmesi (`/api/v1/*`)

| Grup | Uç Noktalar | Açıklama |
| :--- | :--- | :--- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/recover`, `POST /auth/password`, `POST /auth/recovery-code`, `DELETE /account` | Cookie oturumu, kurtarma kodu, hesap silme |
| **Profile & Privacy** | `GET /profile`, `PATCH /profile`, `GET /privacy`, `PATCH /privacy`, `POST /privacy/block/:userId`, `GET /users/search?q=`, `GET /users/:username` | `@kullaniciadi`, gizlilik ve engelleme |
| **Habits & Check-ins** | `GET /habits`, `POST /habits`, `PATCH /habits/:id`, `POST /habits/:id/versions`, `DELETE /habits/:id`, `PUT /habits/:id/check-ins/:day` | CRUD, bugünden ileri kural versiyonu, OCC check-in |
| **Stats & Sync** | `GET /stats?period=week|month|year`, `POST /sync/migrate-guest`, `GET /backup/export`, `POST /backup/import` | Dönem analitiği, misafir aktarımı, JSON yedek |
| **Friends & Groups** | `GET /friends`, `POST /friends/requests`, `POST /friends/requests/:id/respond`, `DELETE /friends/:userId`, `GET /groups`, `POST /groups`, `GET /groups/:id`, `PATCH /groups/:id`, `POST /groups/:id/leave`, `POST /groups/:id/transfer`, `POST /groups/:id/reactions` | Arkadaşlık, grup yaşam döngüsü, matris ve teşvik |
| **Invites & Push** | `POST /invites`, `GET /invites/:token`, `POST /invites/:token/respond`, `GET /notifications`, `POST /notifications/read-all`, `PATCH /notifications/preferences`, `POST /push/subscribe` | Davet linkleri, bildirim merkezi, Web Push |

- **Standart Hata Zarfı:** Tüm 4xx/5xx yanıtları tek şemada döner:
  `{ "error": { "code": "CONFLICT_REVISION", "message": "Kayıt başka bir cihazda güncellendi.", "details": { "serverRevision": 4 }, "requestId": "..." } }`

---

## 5. Çevrimdışı Öncelikli (Offline-First) & OCC Eşitleme Protokolü

1. Her check-in yazımı önce yerel TanStack Query önbelleğini günceller (`<100ms`), ardından benzersiz `idempotency_key` ve bilinen son `revision` ile kuyruğa girer.
2. Ağ yoksa mutasyon IndexedDB `pending_mutations` deposuna yazılır ve TopBar'da `SyncStatusDot` (`Çevrimdışı`) görünür.
3. Ağ geldiğinde veya sekme görünür olduğunda (`visibilitychange` — v1'deki kör `setInterval` polling yerine) kuyruk sırayla gönderilir.
4. Sunucudaki `revision` istemcinin gönderdiğinden büyükse `409 Conflict` döner; kullanıcıya tek satırlık `InlineBanner` ile **"Cihazdakini Koru / Sunucudakini Al"** seçeneği sunulur.

---

## 6. Güvenlik ve Gizlilik Matrisi

- **Oturum:** `__Host-pace_session` (`HttpOnly`, `Secure`, `SameSite=Lax`, 30 gün).
- **Şifreleme:** `PBKDF2-SHA256` (600.000 iterasyon, benzersiz salt).
- **Middleware:** `default-src 'self'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Origin` / `Sec-Fetch-Site` CSRF doğrulaması, IP/E-posta tabanlı `rate_limits`.
- **Yetkilendirme:** Kullanıcı yalnızca kendi alışkanlıklarını ve üyesi olduğu grupların `group_members` verisini okuyabilir; engellenen kullanıcıların profili ve davetleri `403/404` döner.

---

## 7. Mimari Karar Kayıtları (ADR) ve Tersine Risk Analizi (Pre-Mortem)

- **ADR-01:** SSR (Next.js) yerine Vite SPA + PWA; çünkü uygulama oturum/yerel veri odaklıdır ve offline-first zorunludur.
- **ADR-02:** `functions/api/[[path]].js` monolitinden modüler Hono + Zod yapısına geçiş; tip ve sözleşme hatalarını derleme anında yakalamak için.
- **ADR-03:** `habit_versions` korunur, `debt`/`progression` kaldırılır; geçmiş veri doğruluğu karmaşıklık olmadan korunur.

### Tersine Risk Analizi (1 Yıl Sonra Sistemi Ne Öldürebilir?)
1. **Risk:** v1 -> yeni veri migrasyonunda eski `checkins` veya `group_checkins` kayıtlarının çiftlenmesi/kaybolması.  
   *Erken Uyarı:* Migrasyon sonrası satır sayısı uyumsuzluğu. *Önlem:* İdempotent `INSERT OR IGNORE` + staging D1 üzerinde gerçek yedekle prova.
2. **Risk:** Çevrimdışı kuyrukta biriken mutasyonların sırasız gönderilmesiyle `409` döngüsü.  
   *Erken Uyarı:* Sentry'de artan `CONFLICT_REVISION` oranı (`>%2`). *Önlem:* `(habit_id, habit_date)` bazlı kuyruk sıkıştırma (coalescing — aynı günün son değerini tut).
3. **Risk:** Sosyal bildirim/push işçisinin sessiz saatleri aşması.  
   *Erken Uyarı:* Kullanıcıların push iznini kapatma oranında artış. *Önlem:* Sunucu tarafında kullanıcının `timezone` değeriyle zorunlu `isWithinQuietHours` kontrolü + birim testleri.
