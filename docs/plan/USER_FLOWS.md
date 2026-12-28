# PACE — Kullanıcı Akışları ve Senaryo Tasarımı (Mermaid Flowcharts)

> **Kapsam:** Bu doküman PACE'nin kullanıcı senaryolarını ekranlar arası geçişler, karar noktaları, sistem yanıtları ve hata durumlarıyla birlikte **Mermaid `flowchart TD`** formatında tanımlar. Rotalar `src/app/router.tsx` ile, metinler uygulama ekranlarıyla hizalıdır.

---

## 1. İlk Açılış ve Onboarding (`/onboarding` -> `/`)

```mermaid
flowchart TD
  Start(["Uygulama Açılışı"]) --> CheckAuth{"Oturum var mı veya onboarding tamam / yerel alışkanlık var mı?"}
  CheckAuth -- "Evet" --> Today["Ekran: Bugün (/)"]
  CheckAuth -- "Hayır" --> Step1["Ekran: Onboarding Adım 1 (/onboarding)"]
  Step1 -->|"Atla"| SkipFlag["onboardingCompleted = true"]
  SkipFlag --> Today
  Step1 -->|"Başla"| Step2["Onboarding Adım 2: Şablon Seç"]
  Step1 -->|"Zaten hesabım var · Giriş yap"| Auth["Ekran: /auth"]
  Step2 -->|"Zaten hesabım var · Giriş yap"| Auth
  Step2 -->|"Seçilenlerle Devam Et (N)"| WriteLocal["Seçilen şablonları yerel alışkanlık olarak yaz"]
  WriteLocal --> Today
  Step2 -->|"Kendi alışkanlığımı ekleyeceğim"| SkipFlag
  Step2 -->|"4. şablon"| LimitHint["En fazla 3 alışkanlık seçebilirsin."]
  Step1 -->|"storageError"| StorageErr["InlineBanner: Tarayıcı depolama alanı kullanılamıyor; kayıtlar bu oturumda tutulacak."]
  Step2 -->|"storageError"| StorageErr
  Today -->|"storageError"| StorageErr
```

| Aksiyon | Sistem Yanıtı | Kalıcı Sonuç | Hata Durumu |
| :--- | :--- | :--- | :--- |
| `Atla` | Doğrudan `/` | `onboardingCompleted = true` | Depolama yoksa Bugün'de `storageError` bandı |
| `Seçilenlerle Devam Et (N)` | Seçili şablonlar yerel alışkanlık olur | `habits` yazılır, `/` | Aynı `storageError` bandı Bugün'de |
| `Kendi alışkanlığımı ekleyeceğim` | Seçim yokken `/` | `onboardingCompleted = true` | — |

Adım 1: `Sakin ve sürdürülebilir bir düzen kur.` Adım 2: `Başlangıç için 1–3 alışkanlık seç`. En fazla 3 şablon seçilir. Varsayılan seçim `Su İç` ve `Kitap Oku`.

---

## 2. Kayıt, Giriş (Varsayılan E-posta OTP + Opsiyonel Şifre) ve Misafir Veri Aktarımı (`/auth` -> `/`)

```mermaid
flowchart TD
  AuthEntry(["/auth"]) --> Mode{"Yöntem"}
  Mode -- "Varsayılan: E-posta ile Giriş / Kayıt" --> SendOTP["E-posta Gir -> Doğrulama Kodu Gönder"]
  SendOTP --> VerifyOTP["6 Haneli Kod -> Doğrula ve Devam Et"]
  Mode -- "Şifre ile gir" --> LoginForm["E-posta + Şifre -> Giriş Yap"]

  VerifyOTP -- "Hata" --> ApiErr["InlineBanner hata · Kodu tekrar gönder / Tekrar gönder (Ns)"]
  LoginForm -- "Hata" --> ApiErr

  VerifyOTP -- "Yeni kullanıcı" --> AutoHandle["Otomatik @kullaniciadi · toast Hoş geldin"]
  VerifyOTP -- "Mevcut" --> AfterAuth["syncFromServer"]
  LoginForm -- "200 OK" --> AfterAuth
  AutoHandle --> AfterAuth

  AfterAuth --> Redirect{"?redirect= / pace_pending_redirect / pace:pending_invite_token güvenli iç yol mu?"}
  Redirect -- "Evet" --> Target["Kayıtlı iç rotaya git"]
  Redirect -- "Hayır" --> Today["Ekran: Bugün (/)"]
  Today --> GuestBanner{"pendingMigrationCount > 0?"}
  GuestBanner -- "Evet" --> MigrateBanner["Bugün: Tümünü Aktar / Aynı Adları Atla / Cihazda Tut"]
  GuestBanner -- "Hayır" --> TodayIdle["Bugün listesi"]
```

Auth bilgi bandı (misafir alışkanlık varsa): `Cihazındaki N yerel alışkanlık giriş sonrası onayınla hesabına aktarılacak.`  
`Misafir Olarak Devam Et` ve geri ok `/` açar. Şifre sıfırlama `/auth` üzerinde değil, `/settings/account` içindedir.

---

## 3. `@kullaniciadi` Yönetimi (Otomatik Atama + Onaylı 1 Kez Değişim)

```mermaid
flowchart TD
  Signup(["OTP ile kayıt tamamlandı"]) --> Auto["Otomatik @kullaniciadi atanır"]
  Auto --> Account["Profil ve Ayarlar -> Hesap ve Güvenlik (/settings/account)"]
  Account --> Guest{"Oturum var mı?"}
  Guest -- "Hayır" --> NeedAuth["Banner: Profil bilgileri... Giriş Yap"]
  Guest -- "Evet" --> ChangedBefore{"usernameChangedAt dolu mu?"}
  ChangedBefore -- "Evet" --> Locked["Kullanıcı Adı kilitli"]
  ChangedBefore -- "Hayır" --> Edit["Yeni kullanıcı adı gir"]
  Edit --> Confirm["ConfirmationDialog: Kullanıcı adı sabitlensin mi?"]
  Confirm -- "Onayla ve Kaydet" --> PatchProfile["PATCH /api/v1/profile -> sabitlenir"]
```

`/settings/profile` ve `/settings/security` canlıda `/settings/account` rotasına yönlenir.

---

## 4. Alışkanlık Envanteri (`/habits`)

```mermaid
flowchart TD
  Habits(["Ekran: Alışkanlıklar (/habits)"]) --> Search["Alışkanlık ara"]
  Search --> Tabs{"Sekme"}
  Tabs -- "Aktif" --> ActiveList["Aktif liste -> /habits/:id"]
  Tabs -- "Ortak" --> SharedList["groupId olanlar"]
  Tabs -- "Mola" --> PauseList["paused olanlar"]
  Tabs -- "Arşiv" --> ArchiveList["archivedAt olanlar"]
  ArchiveList -->|"Geri Yükle"| Restore["restoreHabit · toast geri yüklendi"]
  ActiveList --> NewHabit["Masaüstü: Yeni Alışkanlık -> /habits/new"]
  Habits -->|"Boş Aktif"| EmptyActive["Henüz alışkanlık eklemedin. + Yeni Alışkanlık Ekle"]
```

Boş sekmeler: `Molada alışkanlığın yok.` / `Arşivlenmiş alışkanlığın yok.` / `Henüz ortak alışkanlığın yok.` Arama boşsa `Aramanla eşleşen alışkanlık yok.`

---

## 5. İlk Alışkanlığı Oluşturma ve Düzenleme (`/habits/new`, `/habits/:id/edit`)

```mermaid
flowchart TD
  OpenNew(["FAB (+) / Yeni Alışkanlık / Yeni"]) --> Form["Ekran: /habits/new"]
  Form --> ChipOrCustom{"Hızlı şablon çipi?"}
  ChipOrCustom -- "Evet" --> AutoFill["Su İç / Kitap Oku / Yürüyüş / Erken Yat doldurulur"]
  ChipOrCustom -- "Hayır" --> ManualFill["Ad + Takip Türü + Sıklık"]
  AutoFill --> Qty{"Miktar mı?"}
  ManualFill --> Qty
  Qty -- "Evet" --> QtyOpts["Hedef Tipi · Hedef İlerlemesi · Biriken havuzu"]
  Qty -- "Hayır" --> Optional["Gelişmiş: Hatırlatma Saati / Ortak Grup"]
  QtyOpts --> Optional
  Optional --> Submit["Alışkanlığı Kaydet"]
  Submit --> Validate{"Şema doğrulama"}
  Validate -- "Hata" --> FocusErr["Alan hatası"]
  Validate -- "Geçerli" --> Save["addHabit"]
  Save --> ToastDone["Toast: Yeni alışkanlık eklendi."]
  ToastDone --> ReturnToday["Ekran: Bugün (/)"]

  EditOpen(["/habits/:id Düzenle"]) --> EditForm["/habits/:id/edit"]
  EditForm --> EditSave["Değişiklikleri Kaydet"]
  EditSave --> EditToast["Toast: Alışkanlık kuralları bugünden itibaren güncellendi."]
  EditToast --> BackDetail["/habits/:id"]
```

Düzenlemede bilgi bandı: `Kural değişiklikleri bugünden itibaren geçerlidir; geçmiş kayıtların korunur.`

---

## 6. Günlük Alışkanlık Tamamlama (`/`)

```mermaid
flowchart TD
  Today(["Ekran: Bugün (/)"]) --> WeekNav["Önceki/Sonraki hafta · gün şeridi · Bugüne dön"]
  WeekNav --> Filters["Tümü / Yapılacaklar / Tamamlananlar"]
  Filters --> TapAction{"Alışkanlık türü"}

  TapAction -- "İkili" --> ToggleTap["Onay kutusuna dokun · 0 <-> 1"]
  TapAction -- "Miktar" --> QtyAction{"Etkileşim"}
  QtyAction -- "Stepper" --> StepVal["Hedefe göre adım: 1 / 5 / 25 / 250"]
  QtyAction -- "Sayıya tıkla" --> Popover["Popover: +N · doğrudan değer · Tamam"]
  QtyAction -- "Tamamla (hedef) / Bugün temiz (0)" --> QuickDone["Hedef veya 0 yaz"]

  ToggleTap --> CheckLimit{"at_most limit aşıldı mı?"}
  StepVal --> CheckLimit
  Popover --> CheckLimit
  QuickDone --> CheckLimit
  CheckLimit -- "Evet" --> WarnBadge["Limit aşıldı"]
  CheckLimit -- "Hayır" --> OptimisticUI["Kart + ProgressRing güncellenir"]
  WarnBadge --> OptimisticUI

  OptimisticUI --> PutCheckin["Check-in yaz / kuyruk"]
  PutCheckin -- "409" --> ConflictBanner["ad gün başka cihazda güncellendi · Cihazdakini Koru / Sunucudakini Al"]
  PutCheckin -- "Çevrimdışı" --> SyncDot["SyncStatusDot: Çevrimdışı"]

  Today --> Inactive["Duraklatılanlar & Bitenler"]
  Inactive --> Resume["Devam Et / Özeti Gör"]
  Today --> Comeback["4+ gün ara: Tekrar hoş geldin"]
```

Boş gün: `Bugün için planlı alışkanlığın yok.` + `Yeni Alışkanlık Ekle`. Seçili gün bugün değilse başlık `Günlük Görünüm`.

---

## 7. Alışkanlık Detayı, Duraklatma, Arşivleme ve Silme

```mermaid
flowchart TD
  Detail(["/habits/:id"]) --> Menu{"İşlem"}
  Menu -- "Düzenle" --> EditView["/habits/:id/edit"]
  Menu -- "Diğer işlemler" --> Sheet["Alışkanlık İşlemleri"]
  Sheet -- "Duraklat / Devam Ettir" --> PauseToast["Toast: Alışkanlık duraklatıldı. / devam ettirildi."]
  Sheet -- "Arşivle" --> ArchiveToast["Toast: Alışkanlık arşivlendi."]
  ArchiveToast --> StayOrList["Detayda kalır; geri alma /habits Arşiv veya Arşivden Çıkar"]
  Sheet -- "Arşivden Çıkar" --> RestoreToast["Toast: Alışkanlık arşivden çıkarıldı."]
  Sheet -- "Kalıcı Olarak Sil" --> ConfirmModal["Alışkanlığı kalıcı sil?"]
  ConfirmModal -- "Vazgeç" --> Detail
  ConfirmModal -- "Kalıcı Sil" --> HabitsList["/habits"]

  Detail --> Heat["Son 30 Günlük Tutarlılık"]
  Detail --> Last7["Son 7 Gün Hızlı Düzenleme"]
  Detail --> ProgDone{"Kademeli süre bitti mi?"}
  ProgDone -- "Evet" --> FinishActions["Sabit Devam Et / Yeni Tur Başlat / Arşivle"]
  Detail --> Biriken{"Biriken > 0?"}
  Biriken -- "Evet" --> ResetBiriken["Birikeni Sıfırla"]
```

Ortak alışkanlık yönetimi grup ekranındadır (`/social/groups/:id`); detayda katılımcı listesi yoktur.

---

## 8. İlerleme (`/progress`)

```mermaid
flowchart TD
  Progress(["/progress"]) --> HasHabits{"Alışkanlık var mı?"}
  HasHabits -- "Hayır" --> Empty["Henüz istatistik yok · Bugün'e Git"]
  HasHabits -- "Evet" --> Period{"Hafta / Ay / Yıl"}
  Period --> LocalStats["Yerel periodStatistics"]
  LocalStats --> Render["Tamamlanma · En Uzun Seri · Check-in · Trend · Takvim · Kırılım"]
  Render --> TapDay["Isı haritasında güne dokun"]
  TapDay --> DaySummary["tarih: tamamlanan/planlı (%)"]
  Render --> TapHabit["Kırılım satırı"]
  TapHabit --> HabitDetail["/habits/:id"]
```

Yıllık ısı haritası 84 gün gösterir; dönem istatistiği 365 gündür.

---

## 9. Sosyal: Arkadaşlar, Kullanıcı Profili, Davet (`/social`, `/users/:username`, `/invite/:token`)

```mermaid
flowchart TD
  Social(["/social"]) --> AuthCheck{"Oturum var mı?"}
  AuthCheck -- "Hayır" --> GuestSocial["Sosyal özellikler için giriş yap · Giriş Yap / Kayıt Ol"]
  AuthCheck -- "Evet" --> Tabs{"Gruplar / Arkadaşlar"}

  Tabs -- "Arkadaşlar" --> Search["Kullanıcı adı ara · debounce 250ms · en az 2 karakter"]
  Search --> Found{"Sonuç var mı?"}
  Found -- "Hayır" --> EmptySearch["Sonuç yok · Davet bağlantısı paylaşarak da arkadaş ekleyebilirsin."]
  Found -- "Evet" --> AddBtn["Ekle -> POST friends/requests"]
  AddBtn -- "Hata" --> ApiToast["API hata toast"]
  AddBtn -- "OK" --> ReqSent["Toast: @kullanıcı istek gönderildi"]

  Tabs -- "Arkadaşlar" --> Share["Davet Bağlantısı Paylaş"]
  Share --> InviteUrl["/invite/:token kopyala veya Web Share"]

  Tabs -- "Gelen istek" --> Respond{"Kabul / Reddet"}
  Respond -- "Kabul" --> FriendAdded["Arkadaş eklendi"]
  Respond -- "Reddet" --> DeclineReq["İstek kalkar"]

  FriendAdded --> UserProfile["/users/:username"]
  UserProfile --> ProfileActions["Arkadaş Ekle / İstek Gönderildi / Arkadaşlıktan Çıkar / Engelle"]
```

---

## 10. Davet Önizleme (`/invite/:token`)

```mermaid
flowchart TD
  DeepLink(["/?join= veya /?invite= veya /invite/:token"]) --> Preview["GET davet"]
  Preview -- "Geçersiz" --> Invalid["Davet Geçersiz · Bugün'e Dön"]
  Preview -- "OK" --> Kind{"Grup / Arkadaşlık"}
  Kind --> Guest{"Oturum var mı?"}
  Guest -- "Hayır + Katıl" --> AuthRedirect["/auth?redirect=/invite/:token"]
  Guest -- "Hayır + Reddet" --> Home["/"]
  Guest -- "Evet + zaten üye" --> Already["Zaten bu gruptasın · Gruba Git"]
  Guest -- "Evet" --> Respond["Katıl / Kabul Et veya Reddet"]
  Respond -- "Grup kabul" --> GroupDetail["/social/groups/:id"]
  Respond -- "Arkadaş kabul / red" --> Social["/social"]
```

---

## 11. Grup Oluşturma ve Ortak Alışkanlık (`/social/groups/new`, `/social/groups/:id`)

```mermaid
flowchart TD
  GroupNew(["/social -> Yeni Grup"]) --> GuestGroup{"Oturum var mı?"}
  GuestGroup -- "Hayır" --> GuestSocialNew["Sosyal özellikler için giriş yap · Giriş Yap / Kayıt Ol"]
  GuestGroup -- "Evet" --> GroupForm["/social/groups/new · Grup Adı + Kısa Açıklama"]
  GroupForm --> CreateGroup["POST /api/v1/groups"]
  CreateGroup -- "OK" --> GroupDetail["/social/groups/:id"]
  CreateGroup -- "Hata" --> ToastErr["Grup oluşturulamadı"]

  GroupDetail --> SubAction{"Grup işlemi"}
  SubAction -- "Üye davet et" --> GenInvite["Davet üret · sheet Gruba Davet Et"]
  GenInvite --> ShareUrl["Bağlantıyı Kopyala · 7 gün"]
  ShareUrl --> InviteFlow["/invite/:token"]

  SubAction -- "Gruba Ekle" --> NewGroupHabit["/habits/new?groupId=:id"]
  SubAction -- "İşaretle / Tamamlandı" --> GroupCheckin["Bugünkü check-in"]
  GroupCheckin --> UpdateMatrix["Haftalık Grup Matrisi"]

  SubAction -- "Alkış / Dürt" --> CheerBtn["POST reactions type cheer veya nudge"]
  CheerBtn -- "Hata / 429" --> LimitToast["API hata toast"]
  CheerBtn -- "OK" --> SentToast["Alkış gönderildi. / Nazik dürtme gönderildi."]

  SubAction -- "Grup ayarları" --> SettingsSheet["Ad kaydet · Devret · Çıkar · Gruptan Ayrıl"]
  SettingsSheet -- "Sahip ve başka üye var" --> TransferFirst["Gruptan ayrılmadan önce sahipliği başka bir üyeye devret."]
  SettingsSheet -- "Ayrıl" --> LeaveReq["POST leave"]
  LeaveReq -- "OK" --> SocialBack["/social"]
```

---

## 12. Bildirim Merkezi ve Hatırlatma Ayarları

```mermaid
flowchart TD
  BellTap(["Zil / Bildirimler"]) --> NotifCenter["/notifications"]
  NotifCenter --> Guest{"Oturum var mı?"}
  Guest -- "Hayır" --> EmptyGuest["Bildirimler için giriş yap · Giriş Yap"]
  Guest -- "Evet" --> List["BUGÜN / DÜN / DAHA ÖNCE"]
  List --> ReadAll["Tümünü Okundu İşaretle"]
  List --> OpenItem["groupId -> grup · friend_request -> /social"]
  NotifCenter --> Gear{"pushEnabled?"}
  Gear -- "Evet" --> NotifSettings["/settings/notifications"]

  NotifSettings --> Session{"Oturum?"}
  Session -- "Hayır" --> NeedLogin["Giriş Yap"]
  Session -- "Evet" --> PushState{"Push durumu"}
  PushState -- "Sunucu kapalı" --> ServerOff["Uygulama içi kutu çalışır"]
  PushState -- "Destek yok" --> Unsupported["Cihaz / iOS Ana Ekrana Ekle notu"]
  PushState -- "İzin reddedildi" --> Denied["Tarayıcı site ayarlarından izin"]
  PushState -- "Kapalı" --> Enable["Bu Cihazda Aç -> izin + subscribe"]
  PushState -- "Açık" --> Disable["Bu Cihazda Kapat"]
  Enable --> Prefs["Günlük Hatırlatma · Sessiz Saatler · Tercihleri Kaydet"]
  Prefs --> SavedToast["Bildirim tercihleri kaydedildi."]
```

Profil menüsünde `Bildirimler ve Hatırlatmalar` satırı yalnızca `pushEnabled` iken görünür.

---

## 13. Profil ve Ayarlar (`/profile`, `/settings/*`)

```mermaid
flowchart TD
  Profile(["/profile"]) --> Who{"Oturum?"}
  Who -- "Hayır" --> GuestCard["Misafir Modu · Giriş Yap / Hesap Oluştur"]
  Who -- "Evet" --> UserCard["Kimlik · @kullaniciadi kopyala · Davet Paylaş · eşitleme satırı"]

  Profile --> LocalPrefs["Tema: Sistem/Açık/Koyu · Haftanın İlk Günü"]
  Profile --> Menu{"Ayar satırı"}
  Menu -- "Hesap ve Güvenlik" --> Account["/settings/account"]
  Menu -- "Bildirimler" --> Notif["/settings/notifications"]
  Menu -- "Gizlilik ve Sosyal" --> Privacy["/settings/privacy"]
  Menu -- "Eşitleme ve Veri / Veri ve Yedekleme" --> Data["/settings/data"]

  Account --> AccOps["Görünen ad · kullanıcı adı · yedek şifre / OTP sıfırlama · tüm cihazlardan çıkış · hesabı sil"]
  AccOps -- "Sil + yönetilen grup" --> TransferGroups["Önce grupları devret"]

  Privacy --> PrivOps["Profil görünürlüğü · Arkadaşlık İstekleri · Grup Davetleri · Engellenenler"]
  PrivOps --> PatchPrivacy["PATCH privacy"]

  Data --> DataOps{"İşlem"}
  DataOps -- "Şimdi Eşitle" --> SyncNow["flush + syncFromServer"]
  DataOps -- "JSON Dışa / İçe Aktar" --> Backup["Yerel yedek"]
  DataOps -- "Misafir aktarım" --> Migrate["Tümünü Aktar / Aynı Adları Atla / Yerel Taslakları Sil"]
  DataOps -- "Önbellek / yerel sil" --> ClearLocal["Sıfırla ve Yenile veya Tüm Yerel Verileri Sil"]

  Profile --> Logout["Çıkış Yap · onay diyaloğu"]
  Profile --> Pwa["Ana Ekrana Ekle · Güncelleme · Geri Bildirim ve Destek"]
```

`/settings/appearance` `/profile` üzerine yönlenir. Hesap silme `/settings/account` içindedir; `/settings/data` yedek ve cihaz verisini yönetir.

---

## 14. Çevrimdışı Kullanım ve Eşitleme Çakışması

```mermaid
flowchart TD
  OfflineAction(["Çevrimdışı check-in / düzenleme"]) --> SaveIDB["IndexedDB + bekleyen kuyruk"]
  SaveIDB --> Dot["SyncStatusDot: Çevrimdışı"]
  Dot --> NetworkEvent{"Bağlantı / sekme odağı"}
  NetworkEvent --> FlushQueue["Kuyruğu gönder"]
  FlushQueue -- "200 OK" --> Idle["Nokta gizlenir"]
  FlushQueue -- "409" --> ShowConflict["Bugün veya /settings/data bandı"]
  ShowConflict --> UserChoice{"Seçim"}
  UserChoice -- "Cihazdakini Koru" --> ForceRetry["Yerel değer yeniden gönderilir"]
  UserChoice -- "Sunucudakini Al" --> DiscardLocal["Sunucu değeri alınır"]
```

---

## 15. Bulunamadı Durumları

```mermaid
flowchart TD
  Unknown(["Bilinmeyen rota"]) --> NotFound["Sayfa bulunamadı · Bugün'e Dön"]
  MissingHabit(["/habits/:id yok"]) --> HabitMiss["Alışkanlık bulunamadı · Alışkanlıklara Dön"]
  MissingGroup(["/social/groups/:id yok"]) --> GroupMiss["Grup bulunamadı · Sosyal'e Dön"]
  MissingUser(["/users/:username yok"]) --> UserMiss["Profil bulunamadı · Geri Dön"]
```
