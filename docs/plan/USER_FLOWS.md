# PACE — Kullanıcı Akışları ve Senaryo Tasarımı (Mermaid Flowcharts)

> **Kapsam:** Bu doküman PACE'nin tüm temel kullanıcı senaryolarını (11 zorunlu senaryo + Çevrimdışı/Çakışma Kurtarma) ekranlar arası geçişler, karar noktaları, sistem yanıtları ve hata durumlarıyla birlikte **Mermaid `flowchart TD`** formatında tanımlar.

---

## 1. İlk Açılış ve Onboarding (`/onboarding` -> `/`)

```mermaid
flowchart TD
  Start(["Uygulama Açılışı"]) --> CheckAuth{"Oturum veya Yerel Veri Var mı?"}
  CheckAuth -- "Evet" --> Today["Ekran: Bugün (/)"]
  CheckAuth -- "Hayır" --> Step1["Ekran: Onboarding Adım 1 (/onboarding)"]
  Step1 -->|"Atla"| InitGuest["IndexedDB Misafir Deposu Başlat"]
  InitGuest --> Today
  Step1 -->|"Başla"| Step2["Onboarding Adım 2: 1-3 Şablon Seç"]
  Step1 -->|"Zaten hesabım var"| Auth["Ekran: Giriş Yap (/auth)"]
  Step2 -->|"Şablon Seç + Devam Et"| WriteLocal["Seçilen Alışkanlıkları IndexedDB'ye Yaz"]
  WriteLocal -->|"Başarılı"| Today
  WriteLocal -->|"Depolama Hatası"| StorageErr["InlineBanner: Tarayıcı depolama alanı kapalı"]
  Step2 -->|"Seçmeden Devam Et"| InitGuest
```

| Aksiyon | Sistem Yanıtı | Kalıcı Sonuç | Hata Durumu |
| :--- | :--- | :--- | :--- |
| `Başla` / `Atla` | 2 adımlı onboarding veya doğrudan `/` geçişi | `onboarding_completed = true` | IndexedDB izni yoksa bellek içi geçici mod uyarısı |
| `Seçilenlerle Devam Et` | Seçili şablonlar yerel alışkanlık olarak oluşturulur | `habits` IndexedDB tablosuna yazılır | Depolama doluysa `StorageErr` |

---

## 2. Kayıt, Giriş ve Misafir Veri Aktarımı (`/auth` -> `/`)

```mermaid
flowchart TD
  AuthEntry(["/auth Ekranı"]) --> Mode{"Sekme Seçimi"}
  Mode -- "Giriş Yap" --> LoginForm["E-posta + Şifre Gir"]
  Mode -- "Kayıt Ol" --> RegForm["E-posta + Şifre (8+ krk) Gir"]
  Mode -- "Şifremi Unuttum" --> RecForm["E-posta + Kurtarma Kodu + Yeni Şifre"]

  LoginForm --> ValidateL{"İstemci Zod Doğrulama"}
  RegForm --> ValidateR{"İstemci Zod Doğrulama"}
  ValidateL -- "Hata" --> FieldErr["Alan Altı Inline Hata + İlk Hatalı Alana Odak"]
  ValidateR -- "Hata" --> FieldErr

  ValidateL -- "Geçerli" --> PostLogin["POST /api/v1/auth/login"]
  ValidateR -- "Geçerli" --> PostReg["POST /api/v1/auth/register"]
  RecForm --> PostRec["POST /api/v1/auth/recover"]

  PostLogin -- "401 / 429" --> ApiErr["Inline Hata: Bilgiler hatalı veya çok fazla deneme"]
  PostReg -- "409" --> EmailTaken["Inline Hata: Bu e-posta zaten kayıtlı"]
  PostRec -- "400" --> RecErr["Inline Hata: Kurtarma kodu geçersiz"]

  PostLogin -- "200 OK" --> CheckGuest{"Yerel Misafir Verisi Var mı?"}
  PostReg -- "201 Created" --> ShowRecovery["Kurtarma Kodunu Göster ve Onaylat"]
  ShowRecovery --> CheckGuest
  PostRec -- "200 OK" --> CheckGuest

  CheckGuest -- "Hayır" --> CheckInvite{"Bekleyen /invite/:token Var mı?"}
  CheckGuest -- "Evet" --> MigrateModal["Modal: X Yerel Alışkanlığı Hesaba Aktar?"]
  MigrateModal -- "Onayla ve Aktar" --> PostImport["POST /api/v1/sync/migrate-guest"]
  PostImport -- "200 OK" --> ClearGuest["Yerel Misafir Bayrağını Temizle"]
  PostImport -- "Hata" --> RetryMigrate["Misafir Verisi Korunur · Tekrar Dene"]
  ClearGuest --> CheckInvite
  MigrateModal -- "Cihazda Tut" --> CheckInvite

  CheckInvite -- "Evet" --> InviteView["Ekran: Davet Önizleme (/invite/:token)"]
  CheckInvite -- "Hayır" --> Today["Ekran: Bugün (/)"]
```

---

## 3. Profil Oluşturma ve `@kullaniciadi` Belirleme

```mermaid
flowchart TD
  Trigger(["/profile veya Sosyal Davet Aksiyonu"]) --> HasUser{"Oturum Açık mı?"}
  HasUser -- "Hayır (Misafir)" --> Auth["/auth Ekranına Yönlendir"]
  HasUser -- "Evet" --> HasHandle{"@kullaniciadi Tanımlı mı?"}
  HasHandle -- "Evet" --> ProfilePage["Ekran: /settings/profile"]
  HasHandle -- "Hayır" --> HandleSheet["Bottom Sheet / Form: @kullaniciadi Belirle"]
  HandleSheet --> InputHandle["3-24 krk (a-z, 0-9, _) Gir"]
  InputHandle --> PatchProfile["PATCH /api/v1/profile"]
  PatchProfile -- "409 Çakışma" --> HandleTaken["Inline Hata: Bu kullanıcı adı alınmış"]
  PatchProfile -- "400 Geçersiz" --> HandleInvalid["Inline Hata: Yalnızca küçük harf, rakam ve _"]
  PatchProfile -- "200 OK" --> ProfileSaved["Toast: Profil güncellendi"]
  ProfileSaved --> ReturnFlow["Önceki Akışa Dön (Sosyal veya Profil)"]
```

---

## 4. İlk Alışkanlığı Oluşturma (`/habits/new`)

```mermaid
flowchart TD
  OpenNew(["FAB (+) veya + Yeni Alışkanlık"]) --> Form["Ekran: /habits/new"]
  Form --> ChipOrCustom{"Hızlı Şablon Çipi Seçildi mi?"}
  ChipOrCustom -- "Evet" --> AutoFill["Ad, Tür, Hedef ve Birim Otomatik Doldurulur"]
  ChipOrCustom -- "Hayır" --> ManualFill["Ad + Tür (İkili/Miktar) + Sıklık Gir"]
  AutoFill --> OptionalGroup["İsteğe Bağlı: Hatırlatma Saati / Grup Seç"]
  ManualFill --> OptionalGroup
  OptionalGroup --> Submit["Kaydet Butonu"]
  Submit --> Validate{"Zod Şema Doğrulama"}
  Validate -- "Hata" --> FocusErr["Hatalı Alana Odaklan ve Mesaj Göster"]
  Validate -- "Geçerli" --> IsAuth{"Oturum Açık mı?"}
  IsAuth -- "Hayır (Misafir)" --> SaveIDB["IndexedDB'ye Kaydet"]
  IsAuth -- "Evet" --> Optimistic["Yerel Önbelleğe Ekle + POST /api/v1/habits"]
  Optimistic -- "201 Created" --> ToastDone["Toast: Alışkanlık eklendi"]
  Optimistic -- "Ağ Hatası" --> QueueOffline["Çevrimdışı Kuyruğa Al + SyncStatusDot"]
  SaveIDB --> ReturnToday["Ekran: Bugün (/)"]
  ToastDone --> ReturnToday
  QueueOffline --> ReturnToday
```

---

## 5. Günlük Alışkanlık Tamamlama (`/`)

```mermaid
flowchart TD
  Today(["Ekran: Bugün (/)"]) --> SelectDay["Haftalık Şeritten Gün Seç (Varsayılan: Bugün)"]
  SelectDay --> TapAction{"Alışkanlık Türü Nedir?"}

  TapAction -- "İkili (check)" --> ToggleTap["Onay Kutusuna Tek Dokunuş"]
  ToggleTap --> NextVal1["Değer: 0 <-> 1"]

  TapAction -- "Miktar (quantity)" --> QtyAction{"Etkileşim Türü"}
  QtyAction -- "+1 / -1 Stepper" --> StepVal["Değer +/- 1 Güncelle"]
  QtyAction -- "Sayıya Tıkla" --> Popover["Hızlı Sayısal Giriş Popover"]
  Popover --> NextVal2["Yeni Miktarı Onayla"]

  NextVal1 --> CheckLimit{"at_most Limiti Aşıldı mı?"}
  StepVal --> CheckLimit
  NextVal2 --> CheckLimit

  CheckLimit -- "Evet" --> WarnBadge["Kartta 'Limit aşıldı' Uyarı Rozeti Göster"]
  CheckLimit -- "Hayır" --> OptimisticUI["Anında UI Güncelle (<100ms) + ProgressRing Yenile"]
  WarnBadge --> OptimisticUI

  OptimisticUI --> PutCheckin["PUT /api/v1/habits/:id/check-ins/:day (Idempotency-Key + revision)"]
  PutCheckin -- "200 OK" --> Synced["Sessiz Onay (Tüm Gün Tamamsa Sakin Özet Vurgusu)"]
  PutCheckin -- "409 Conflict" --> ConflictBanner["InlineBanner: Başka cihazda güncellendi · Yenile"]
  PutCheckin -- "Çevrimdışı / 5xx" --> OfflineQueue["Zustand + IndexedDB Kuyruğuna Al"]
  OfflineQueue --> SyncDot["TopBar: Çevrimdışı · Yerelde saklandı"]
```

---

## 6. Alışkanlık Düzenleme, Duraklatma, Arşivleme ve Silme

```mermaid
flowchart TD
  Detail(["Ekran: Alışkanlık Detayı (/habits/:id)"]) --> Menu{"Kullanıcı İşlemi"}
  Menu -- "Düzenle" --> EditView["Ekran: /habits/:id/edit"]
  EditView --> SaveRule["Kaydet -> POST /api/v1/habits/:id/versions (bugünden ileri)"]
  SaveRule -- "200 OK" --> BackDetail["/habits/:id (Geçmiş Korundu)"]
  SaveRule -- "400" --> FormErr["Alan Hatası Göster"]

  Menu -- "Duraklat / Devam Et" --> PatchPause["PATCH /api/v1/habits/:id (paused)"]
  PatchPause --> PauseToast["Toast: Duraklatıldı (Seri korunur)"]

  Menu -- "Arşivle" --> PatchArchive["PATCH /api/v1/habits/:id (archived_at)"]
  PatchArchive --> UndoToast["Toast: Arşivlendi · Geri Al"]
  UndoToast -- "Geri Al" --> Restore["PATCH /api/v1/habits/:id (archived_at: null)"]
  UndoToast -- "Süre Doldu" --> HabitsList["Ekran: /habits"]

  Menu -- "Kalıcı Sil" --> ConfirmModal["ConfirmationDialog: Tüm geçmiş silinecek"]
  ConfirmModal -- "Vazgeç" --> Detail
  ConfirmModal -- "Silmeyi Onayla" --> DelReq["DELETE /api/v1/habits/:id"]
  DelReq -- "200 OK" --> HabitsList
```

---

## 7. Takvim ve İlerleme İstatistiklerini Görüntüleme (`/progress`)

```mermaid
flowchart TD
  Progress(["Ekran: İlerleme (/progress)"]) --> Period{"Dönem Seçimi"}
  Period -- "Hafta / Ay / Yıl" --> QueryStats["GET /api/v1/stats?period=..."]
  QueryStats -- "Yükleniyor" --> Skeleton["SkeletonLoader Kartları"]
  QueryStats -- "Hata" --> ErrState["ErrorState + Yeniden Dene"]
  QueryStats -- "200 OK" --> RenderCharts["StatTile + TrendAreaChart + CalendarHeatmap + Kırılım"]

  RenderCharts --> TapDay["Isı Haritasında Bir Güne Tıkla"]
  TapDay --> DayTooltip["O Günün Tamamlanan/Planlı Özeti Göster"]

  RenderCharts --> TapHabit["Kırılım Satırından Alışkanlığa Tıkla"]
  TapHabit --> HabitDetail["Ekran: /habits/:id"]
```

---

## 8. Arkadaş Ekleme ve Davet Gönderme (`/social` -> `Arkadaşlar`)

```mermaid
flowchart TD
  Social(["Ekran: /social (Arkadaşlar Sekmesi)"]) --> AuthCheck{"Oturum ve @kullaniciadi Var mı?"}
  AuthCheck -- "Hayır" --> PromptHandle["Giriş veya @kullaniciadi Belirleme Akışı"]
  AuthCheck -- "Evet" --> Action{"Eylem Seçimi"}

  Action -- "Kullanıcı Adı Ara" --> SearchInput["@kullaniciadi Yaz (Debounce 300ms)"]
  SearchInput --> GetUsers["GET /api/v1/users/search?q=..."]
  GetUsers -- "Bulunamadı" --> EmptySearch["Sonuç yok · Davet linki paylaş önerisi"]
  GetUsers -- "Bulundu" --> SendReq["Arkadaş Ekle -> POST /api/v1/friends/requests"]
  SendReq -- "403 Gizlilik" --> PrivacyErr["Toast: Bu kullanıcı arkadaşlık isteği kabul etmiyor"]
  SendReq -- "201 Created" --> ReqSent["Buton Durumu: İstek Gönderildi"]

  Action -- "Davet Linki Paylaş" --> CreateLink["POST /api/v1/invites (type: friend)"]
  CreateLink --> ShareSheet["Link Kopyalandı / Web Share API"]

  Action -- "Gelen İstek" --> Respond{"Kabul Et / Reddet"}
  Respond -- "Kabul Et" --> AcceptReq["POST /api/v1/friends/requests/:id/respond"]
  AcceptReq --> FriendAdded["Arkadaş Listesine Eklendi + Profil Açılabilir"]
  Respond -- "Reddet" --> DeclineReq["İstek Kaldırılır"]
```

---

## 9. Grup Oluşturma ve Ortak Alışkanlık Yönetimi

```mermaid
flowchart TD
  GroupNew(["/social -> + Yeni Grup (/social/groups/new)"]) --> GroupForm["Grup Adı + Açıklama Gir"]
  GroupForm --> CreateGroup["POST /api/v1/groups"]
  CreateGroup -- "201 Created" --> GroupDetail["Ekran: /social/groups/:id"]

  GroupDetail --> SubAction{"Grup İşlemi"}
  SubAction -- "Davet Et" --> GenInvite["POST /api/v1/invites (type: group)"]
  GenInvite --> ShareUrl["/invite/:token Paylaş"]
  ShareUrl --> InviteeOpen["Alıcı /invite/:token Açar"]
  InviteeOpen --> Preview["GET /api/v1/invites/:token"]
  Preview -- "410 Süresi Dolmuş" --> ExpiredCard["Hata Kartı: Bağlantı geçersiz"]
  Preview -- "200 OK" --> JoinBtn["Katıl Butonu -> POST /api/v1/invites/:token/respond"]
  JoinBtn --> GroupDetail

  SubAction -- "Gruba Alışkanlık Ekle" --> NewGroupHabit["/habits/new?groupId=:id"]
  SubAction -- "Ortak Check-in" --> GroupCheckin["PUT /api/v1/habits/:id/check-ins/:day"]
  GroupCheckin --> UpdateMatrix["Haftalık Grup Matrisi Güncellenir"]

  SubAction -- "Üye Teşviki" --> CheerBtn["Alkışla / Dürt -> POST /api/v1/groups/:id/reactions"]
  CheerBtn -- "429 Günlük Limit" --> LimitToast["Toast: Bugünkü teşvik limitine ulaştın"]
  CheerBtn -- "201 Created" --> SentToast["Toast: Teşvik gönderildi"]

  SubAction -- "Ayrıl / Sahiplik Devret" --> LeaveCheck{"Grup Sahibi misin?"}
  LeaveCheck -- "Evet ve Başka Üye Var" --> TransferFirst["Önce Başka Üyeye Sahiplik Devret"]
  LeaveCheck -- "Hayır veya Tek Üye" --> LeaveReq["POST /api/v1/groups/:id/leave"]
```

---

## 10. Bildirim ve Hatırlatma Ayarları (`/settings/notifications` & `/notifications`)

```mermaid
flowchart TD
  NotifSettings(["Ekran: /settings/notifications"]) --> TogglePush{"Web Push Anahtarını Aç"}
  TogglePush --> CheckSupport{"Tarayıcı Push Destekliyor mu?"}
  CheckSupport -- "Hayır" --> UnsupportedNote["Bilgi: Bu tarayıcı Web Push desteklemiyor; uygulama içi bildirimler aktif"]
  CheckSupport -- "Evet" --> AskPerm["Notification.requestPermission()"]
  AskPerm -- "Denied (Reddedildi)" --> DeniedBanner["InlineBanner: Tarayıcı ayarlarından bildirim izni ver"]
  AskPerm -- "Granted (İzin Verildi)" --> Subscribe["PushManager.subscribe -> POST /api/v1/push/subscribe"]
  Subscribe -- "200 OK" --> SavePrefs["Hatırlatma Saati & Sessiz Saatler -> PATCH /api/v1/notifications/preferences"]
  SavePrefs --> SavedToast["Toast: Bildirim tercihleri kaydedildi"]

  BellTap(["TopBar Zil İkonu"]) --> NotifCenter["Ekran: /notifications"]
  NotifCenter --> ReadAll["Tümünü Okundu İşaretle -> POST /api/v1/notifications/read-all"]
```

---

## 11. Profil, Gizlilik, Güvenlik ve Veri Yedekleme (`/settings/*`)

```mermaid
flowchart TD
  Settings(["Ekran: /profile -> Ayar Alt Sayfaları"]) --> Branch{"Ayar Kategorisi"}

  Branch -- "Gizlilik (/settings/privacy)" --> PrivacyOpts["Profil Görünürlüğü + Davet İzinleri + Engellenenler"]
  PrivacyOpts --> PatchPrivacy["PATCH /api/v1/privacy"]

  Branch -- "Güvenlik (/settings/security)" --> SecOpts{"İşlem"}
  SecOpts -- "Şifre Değiştir" --> PassReq["POST /api/v1/auth/password"]
  SecOpts -- "Kurtarma Kodu Yenile" --> RecGen["POST /api/v1/auth/recovery-code"]
  SecOpts -- "Tüm Oturumları Kapat" --> RevokeAll["POST /api/v1/auth/logout-all"]

  Branch -- "Veri (/settings/data)" --> DataOpts{"İşlem"}
  DataOpts -- "JSON Dışa Aktar" --> ExportJson["GET /api/v1/backup/export -> .json İndir"]
  DataOpts -- "JSON İçe Aktar" --> FilePick["Dosya Seç -> Şema Önizleme -> POST /api/v1/backup/import"]
  DataOpts -- "Hesabı Kalıcı Sil" --> DelConfirm["Şifre + Onay Metni -> DELETE /api/v1/account"]
```

---

## 12. Çevrimdışı Kullanım ve Eşitleme Çakışması Kurtarma

```mermaid
flowchart TD
  OfflineAction(["Çevrimdışı Check-in / Düzenleme"]) --> SaveIDB["IndexedDB Kuyruğuna Yaz (idempotency_key + base_revision)"]
  SaveIDB --> NetworkEvent{"Bağlantı Geldi / Sekme Odaklandı"}
  NetworkEvent --> FlushQueue["Sırayla Sunucuya Gönder"]
  FlushQueue -- "200 OK" --> RemoveQueue["Kuyruktan Sil + SyncStatusDot Gizle"]
  FlushQueue -- "409 Conflict" --> ShowConflict["InlineBanner: Çakışma tespit edildi"]
  ShowConflict --> UserChoice{"Kullanıcı Seçimi"}
  UserChoice -- "Cihazdaki Değeri Koru" --> ForceRetry["Güncel revision ile Tekrar Gönder"]
  UserChoice -- "Sunucudakini Al" --> DiscardLocal["Yerel Taslağı Sil + Sunucu Verisini Çek"]
```
