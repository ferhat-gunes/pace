import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { useNavigation, clearInviteQuery } from './state/useNavigation.js';
import { useGamification } from './state/useGamification.js';
import { localDateIso } from './lib/date.js';
import { checkAndTriggerDailyReminder, updateAppBadge, fetchSocialInbox, dismissNudge } from './lib/notifications.js';
import { stateFor, isPlannedOn } from './lib/rules.js';
import { useHabits } from './state/useHabits.js';
import * as api from './lib/api.js';
import Sidebar from './components/Navigation/Sidebar.jsx';
import TopBar from './components/Navigation/TopBar.jsx';
import MobileNav from './components/Navigation/MobileNav.jsx';
import TodayView from './components/TodayView.jsx';
import HabitsView from './components/HabitsView.jsx';
import HabitFormView from './components/HabitFormView.jsx';
import HabitDetailView from './components/HabitDetailView.jsx';
import { ErrorBoundary } from './components/Common/ErrorBoundary.jsx';
import { useDialogAccessibility } from './state/useDialogAccessibility.js';
import UpdateBanner from './components/Navigation/UpdateBanner.jsx';
import PwaInstallBanner from './components/Navigation/PwaInstallBanner.jsx';
import { InlineFeedback, Button, LoadingState, ErrorState } from './components/ui/index.js';
import PaceMascot, { emitPaceyReaction } from './components/Mascot/PaceMascot.jsx';

// Code splitting for secondary routes
const ProgressView = lazy(() => import('./components/ProgressView.jsx'));
const SettingsView = lazy(() => import('./components/SettingsView.jsx'));
const AuthModal = lazy(() => import('./components/AuthModal.jsx'));
const UsernamePromptModal = lazy(() => import('./components/UsernamePromptModal.jsx'));
const HabitInviteModal = lazy(() => import('./components/HabitInviteModal.jsx'));
const InvitePreviewModal = lazy(() => import('./components/InvitePreviewModal.jsx'));

export default function App() {
  useDialogAccessibility();
  const [currentView, setView] = useNavigation(); // 'today' | 'habits' | 'progress' | 'settings' | 'habit-form' | 'habit-detail'
  const [detailHabitId, setDetailHabitId] = useState(null);
  const [formReturnView, setFormReturnView] = useState('today');
  const [isAuthModalOpen, setAuthModalOpen] = useState(false);
  const [inviteToken, setInviteToken] = useState(null);
  const [previewInvite, setPreviewInvite] = useState(null);
  const [inviteModalHabit, setInviteModalHabit] = useState(null);
  const [usernamePrompt, setUsernamePrompt] = useState(null);
  const [editingHabit, setEditingHabit] = useState(null);
  const [signOutError, setSignOutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [pendingAction,setPendingAction] = useState(null);
  const [authMode,setAuthMode] = useState('login');
  const [capabilities,setCapabilities] = useState({email_code_enabled:false,push_enabled:false});
  const [socialInbox,setSocialInbox] = useState([]);
  const [createdHabitToast, setCreatedHabitToast] = useState(null);
  const [migrationRequest,setMigrationRequest] = useState(null);
  const [migrationBusy,setMigrationBusy] = useState(false);
  const [migrationError,setMigrationError] = useState('');

  const {
    habits,
    checkins,
    participantCheckins,
    inviteInbox,
    refreshInviteInbox,
    user,
    guestMode, guestBackup, serverGamification, confirmedCheckins, guestDraftCount, migrateGuestToCloud, setAuthRequired,
    setUser,
    weekStart,
    updateWeekStart,
    loading,
    syncState,
    loadError,
    selectedDate,
    setSelectedDate,
    filterMode,
    setFilterMode,
    todayHabits,
    completionStats,
    logCheckin,
    entryStates, pendingEntries, retryEntry, undoEntry, storageError, clearLocalData,
    updateHabit, togglePause,
    addHabit,
    archiveHabit,
    restoreHabit,
    deleteHabit,
    leaveHabit,
    removeParticipant,
    updateUsername,
    lastArchivedHabit,
    setLastArchivedHabit,
    importBackup,
    loadData,
  } = useHabits();

  const inboxOwner=useRef(null);inboxOwner.current=api.isDemo()?'demo-user':user?.id;
  const confirmed = confirmedCheckins || checkins.filter(c => !c.sync_status || c.sync_status === 'saved');
  const gamification = useGamification(confirmed, habits, serverGamification, Boolean(user && !api.isDemo()), user?.id || (api.isDemo() ? 'demo-user' : 'guest'), weekStart);
  useEffect(() => {
    Promise.resolve(api.getAuthCapabilities?.()).then(res => { if(res) setCapabilities({email_code_enabled:Boolean(res.email_code_enabled),push_enabled:Boolean(res.push_enabled)}); }).catch(()=>{});
  }, []);
  const refreshInbox = useCallback(async () => {
    const id=api.isDemo()?'demo-user':user?.id;
    if(!id){setSocialInbox([]);return;}
    const items=await fetchSocialInbox(id);if(inboxOwner.current===id)setSocialInbox(items);
  }, [user?.id]);
  useEffect(()=>{let active=true;const refresh=async()=>{if(active){await refreshInbox();await refreshInviteInbox();}};void refresh();const timer=setInterval(refresh,30000);return()=>{active=false;clearInterval(timer)}},[refreshInbox,refreshInviteInbox]);
  const dismissInbox = id => { dismissNudge(id);setSocialInbox(items=>items.filter(item=>item.id!==id)); };
  useEffect(()=>{
    const today=localDateIso();
    const unfinished=habits.filter(h=>isPlannedOn(h,today,confirmed,weekStart)&&stateFor(h,today,confirmed,weekStart).status!=='done').length;
    updateAppBadge(unfinished);const remind=()=>{try{checkAndTriggerDailyReminder(habits,confirmed)}catch{}};remind();
    const timer=setInterval(remind,60000);return()=>clearInterval(timer);
  },[habits,confirmedCheckins,weekStart]);
  useEffect(()=>{
    const today=localDateIso();
    const planned=habits.filter(h=>isPlannedOn(h,today,confirmed,weekStart));
    if(planned.length && planned.every(h=>stateFor(h,today,confirmed,weekStart).status==='done')){
      gamification.awardAllDoneBonus(today);
      emitPaceyReaction({ mood: 'happy', move: 'hop', duration: 1500 });
    }
  },[habits,confirmedCheckins,weekStart,gamification.awardAllDoneBonus]);

  // Check URL query parameters for deep linking (e.g. ?join= or ?invite=)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('join') || params.get('invite');
      if (['login','register'].includes(params.get('auth'))) {setAuthMode(params.get('auth'));setAuthModalOpen(true);}
      const requestedView=params.get('view');
      if(!location.hash&&['today','habits','progress','settings'].includes(requestedView))setView(requestedView);
      if (token) {
        setInviteToken(token);
        setPreviewInvite({ token, item: null });
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (!createdHabitToast) return;
    const timer = setTimeout(() => setCreatedHabitToast(null), 5000);
    return () => clearTimeout(timer);
  }, [createdHabitToast]);

  const handleCompositeKeys = e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const item = e.target.closest('[role="tab"], [role="radio"]');
    const group = item?.closest('[role="tablist"], [role="radiogroup"]');
    if (!item || !group) return;
    const items = [...group.querySelectorAll('[role="tab"], [role="radio"]')].filter(el => !el.disabled);
    const index = items.indexOf(item);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (['ArrowLeft','ArrowUp'].includes(e.key) ? -1 : 1) + items.length) % items.length;
    e.preventDefault();
    items[next]?.focus();
    items[next]?.click();
  };

  const openAuth = (mode='login') => { if(api.demoMode){api.exitDemo();return;}setAuthMode(typeof mode==='string'?mode:'login');setAuthModalOpen(true); };
  const openCreateHabit = () => {
    if(!api.demoMode&&!user&&!guestMode){setPendingAction('createHabit');openAuth();return;}
    setEditingHabit(null);
    setFormReturnView(currentView === 'habit-form' || currentView === 'habit-detail' ? 'today' : currentView);
    setView('habit-form');
  };
  const openHabitDetail = (habit) => {
    if (!habit?.id) return;
    setDetailHabitId(habit.id);
    if (currentView !== 'habit-detail' && currentView !== 'habit-form') {
      setFormReturnView(currentView);
    }
    setView('habit-detail');
  };
  const openEditHabit = (habit, fromView = 'habit-detail') => {
    if (!habit?.id) return;
    setEditingHabit(habit);
    setFormReturnView(fromView);
    setView('habit-form');
  };
  const addStarterHabits = async (presets=[],{authorized=false}={}) => {
    if(!authorized&&!api.demoMode&&!user&&!guestMode){setPendingAction({type:'presets',presets});openAuth();return;}
    for(const preset of presets)await addHabit({name:preset.name,tracking:preset.tracking||'check',direction:preset.direction||'at_least',unit:preset.unit||'',target:preset.target||1,schedule:preset.schedule||{type:'daily'},progression:preset.progression||{enabled:false,step:0,cap:null},debt:preset.debt||{enabled:false,cap:null},start_date:selectedDate});
  };
  const handleAddHabit = async (payload) => {
    const created = await addHabit(payload);
    if (created && user && !guestMode && !api.demoMode) {
      setCreatedHabitToast(created);
    }
    return created;
  };
  const confirmGuestMigration=async()=>{if(migrationBusy)return;setMigrationBusy(true);setMigrationError('');try{const result=await migrateGuestToCloud?.({confirmed:true});if(result?.success===false)throw new Error(result.error||'Yerel kayıtlar aktarılamadı.');setMigrationRequest(null);await loadData();}catch(error){setMigrationError(error.message)}finally{setMigrationBusy(false)}};

  const handleSignOut = async ({accountDeleted=false} = {}) => {
    if(signingOut)return;
    if(api.demoMode){api.exitDemo();return;}
    if(!accountDeleted&&pendingEntries?.length){setSignOutError('Önce eşitleme bekleyen kayıtlarını yeniden gönder veya geri al; taslakların korunuyor.');return;}
    setSigningOut(true);setSignOutError('');
    try {
      if(!accountDeleted)await api.request('auth/logout',{method:'POST',body:'{}'});
      try { clearLocalData?.({discardPending:accountDeleted}); }
      catch { setSignOutError('Oturum kapatıldı; tarayıcı yerel kopyayı silemedi. Paylaşılan cihazda site verilerini temizleyebilirsin.'); }
      finally { setUser(null);setView('today'); }
      await loadData();
    } catch(err){setSignOutError('Çıkış yapılamadı: '+err.message)}
    finally{setSigningOut(false)}
  };

  const openInviteForHabit = (habit) => {
    if (!habit?.id || guestMode) return;
    if (!user && !api.isDemo()) {
      openAuth('login');
      return;
    }
    if (!user?.username && !api.isDemo()) {
      setUsernamePrompt({
        reason: 'Arkadaş davet etmek için önce benzersiz bir @kullanıcıadı belirlemelisin.',
        onDone: () => setInviteModalHabit(habit),
      });
      return;
    }
    setInviteModalHabit(habit);
  };

  const hasPendingEntries = Boolean(pendingEntries?.length > 0);
  const hasSyncWarning = /kaydedilemedi|Arşivlenemedi|Geri yüklenemedi|Kayıt değişti|Cihazda bekliyor/.test(syncState);
  const hasMigrationRequest = Boolean(migrationRequest);
  const hasMissingUsername = Boolean(user && !api.demoMode && !user.username);
  const hasDemoMode = Boolean(api.demoMode);
  const hasGuestMode = Boolean(guestMode && !api.demoMode);

  const activeNonErrorBanner = hasPendingEntries
    ? 'pending'
    : hasSyncWarning
      ? 'sync'
      : hasMigrationRequest
        ? 'migration'
        : hasMissingUsername
          ? 'username'
          : hasDemoMode
            ? 'demo'
            : hasGuestMode
              ? 'guest'
              : 'pwa';

  return (
    <div id="app" onKeyDown={handleCompositeKeys} className="app-shell">
      <a href="#main-content" className="skip-link">
        Ana içeriğe atla
      </a>

      <Sidebar currentView={currentView} setView={setView} syncState={syncState} user={user} onOpenAuth={openAuth} />

      <div className="main-area">
        <TopBar
          setView={setView}
          user={user}
          onOpenAuth={openAuth}
          syncState={syncState}
          socialInbox={socialInbox}
          onDismissInbox={dismissInbox}
          inviteInbox={inviteInbox}
          inviteToken={inviteToken}
          onOpenInvite={(token, item) => setPreviewInvite({ token, item })}
          streak={gamification.streak} streakFreezes={gamification.streakFreezes} isStreakFrozenToday={gamification.isStreakFrozenToday} buyStreakFreeze={gamification.buyStreakFreeze} gems={gamification.gems} level={gamification.level} xp={gamification.xp}
        />

        <main id="main-content" className="content-wrap" tabIndex={-1}>
          <ErrorBoundary key={currentView}>
          {storageError && <InlineFeedback tone="error" role="alert">{storageError}</InlineFeedback>}
          {signOutError && <InlineFeedback tone="error" role="alert">{signOutError}</InlineFeedback>}
          {activeNonErrorBanner === 'pending' && (
            <InlineFeedback tone="neutral">
              <strong>{pendingEntries.length} kayıt eşitleme bekliyor</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                {pendingEntries.map(e => (
                  <div className="pending-entry" key={JSON.stringify([e.id, e.day])}>
                    <span className="mono">{habits.find(h => h.id === e.id)?.name || 'Alışkanlık'} · {e.day}: {e.value} — {e.status === 'conflict' ? 'Başka cihazda değişti' : e.error || 'Kaydediliyor…'}</span>
                    {['error', 'conflict'].includes(e.status) && (
                      <Button variant="tertiary" size="sm" onClick={() => retryEntry(e.id, e.day)}>Taslağı yeniden gönder</Button>
                    )}
                  </div>
                ))}
              </div>
            </InlineFeedback>
          )}
          {activeNonErrorBanner === 'sync' && (
            <InlineFeedback tone="neutral" role="status">{syncState}</InlineFeedback>
          )}
          {activeNonErrorBanner === 'migration' && (
            <InlineFeedback
              tone="neutral"
              action={
                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  <Button variant="primary" size="sm" disabled={migrationBusy} onClick={confirmGuestMigration}>
                    {migrationBusy ? 'Aktarılıyor…' : 'Onayla ve hesabıma aktar'}
                  </Button>
                  <Button variant="tertiary" size="sm" disabled={migrationBusy} onClick={() => setMigrationRequest(null)}>
                    Şimdilik cihazda tut
                  </Button>
                </div>
              }
            >
              <strong>{migrationRequest.count || guestDraftCount} yerel alışkanlığı hesabına aktarmak ister misin?</strong> Aktarım onaylanana kadar misafir kayıtların bu cihazda korunur.
              {migrationError && <div role="alert" style={{ marginTop: 'var(--space-1)' }}>{migrationError}</div>}
            </InlineFeedback>
          )}
          {!(hasPendingEntries || hasSyncWarning || hasMigrationRequest) && (
            <UpdateBanner blocked={currentView === 'habit-form' || isAuthModalOpen || hasPendingEntries} />
          )}
          {activeNonErrorBanner === 'username' && (
            <InlineFeedback
              tone="neutral"
              role="status"
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    setUsernamePrompt({
                      reason: 'Arkadaşlarınla ortak alışkanlık takibi ve davetler için bir @kullaniciadi belirle.',
                      onDone: null,
                    })
                  }
                >
                  Kullanıcı Adı Oluştur
                </Button>
              }
            >
              <strong>Kullanıcı adını henüz belirlemedin</strong> — Arkadaşlarını davet etmek ve listelerde e-postan yerine <code>@kullaniciadi</code> ile görünmek için hemen oluştur.
            </InlineFeedback>
          )}
          {activeNonErrorBanner === 'demo' && (
            <InlineFeedback
              tone="neutral"
              action={<Button variant="tertiary" size="md" onClick={api.exitDemo}>Kendi hesabıma geç</Button>}
            >
              <strong>Örnek görünüm</strong> — Kayıtlar yalnızca bu tarayıcıda saklanır.
            </InlineFeedback>
          )}
          {activeNonErrorBanner === 'guest' && (
            <InlineFeedback
              tone="neutral"
              action={<Button variant="tertiary" size="sm" onClick={() => openAuth('register')}>Hesap oluştur</Button>}
            >
              <strong>Misafir olarak deniyorsun</strong> — Alışkanlıkların bu cihazda saklanır. Hesabına aktarım için girişten sonra ayrıca onayın alınır.
            </InlineFeedback>
          )}
          {activeNonErrorBanner === 'pwa' && <PwaInstallBanner />}
          {createdHabitToast && (
            <InlineFeedback
              tone="signal"
              role="status"
              action={
                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const target = createdHabitToast;
                      setCreatedHabitToast(null);
                      openInviteForHabit(target);
                    }}
                  >
                    Arkadaş Davet Et
                  </Button>
                  <Button variant="tertiary" size="sm" onClick={() => setCreatedHabitToast(null)}>
                    Kapat
                  </Button>
                </div>
              }
            >
              <strong>{createdHabitToast.name}</strong> eklendi. İstersen arkadaşını davet edip birlikte takip edebilirsin.
            </InlineFeedback>
          )}
          {loadError && (
            <ErrorState
              title={loadError.unauthorized ? 'Alışkanlıkların için giriş yap' : 'Veriler yüklenemedi'}
              message={loadError.unauthorized ? 'Hesabına giriş yaparak kayıtlarına ulaşabilirsin.' : loadError.message}
              onRetry={loadError.unauthorized ? openAuth : loadData}
              retryLabel={loadError.unauthorized ? 'Giriş yap' : 'Yeniden dene'}
              action={loadError.unauthorized ? (
                <Button variant="tertiary" size="sm" onClick={api.startDemo}>Örnek görünümü dene</Button>
              ) : null}
            />
          )}
          {loading && habits.length === 0 ? (
            <LoadingState label="Alışkanlıklar yükleniyor…" />
          ) : (
            <>
              {currentView === 'today' && (
                <TodayView
                  selectedDate={selectedDate}
                  setSelectedDate={setSelectedDate}
                  todayHabits={todayHabits}
                  habits={habits}
                  checkins={checkins}
                  participantCheckins={participantCheckins}
                  user={user}
                  logCheckin={logCheckin}
                  gamification={gamification}
                  onAddStarterHabits={addStarterHabits} guestMode={guestMode&&!api.demoMode} onOpenAuth={openAuth}
                  entryStates={entryStates} retryEntry={retryEntry} undoEntry={undoEntry}
                  completionStats={completionStats}
                  filterMode={filterMode}
                  setFilterMode={setFilterMode}
                  onOpenAddModal={openCreateHabit}
                  onOpenHabitDetail={openHabitDetail}
                  weekStart={weekStart}
                />
              )}

              {currentView === 'habits' && (
                <HabitsView
                  habits={habits}
                  onOpenAddModal={openCreateHabit}
                  onOpenHabitDetail={openHabitDetail}
                  restoreHabit={restoreHabit}
                  lastArchivedHabit={lastArchivedHabit}
                  setLastArchivedHabit={setLastArchivedHabit}
                />
              )}

              {currentView === 'habit-detail' && (
                <HabitDetailView
                  habit={habits.find((h) => h.id === detailHabitId) || null}
                  checkins={checkins}
                  participantCheckins={participantCheckins}
                  user={user}
                  guestMode={guestMode && !api.demoMode}
                  weekStart={weekStart}
                  onBack={() => setView(formReturnView === 'habit-detail' || formReturnView === 'habit-form' ? 'today' : formReturnView)}
                  onEdit={(h) => openEditHabit(h, 'habit-detail')}
                  onTogglePause={togglePause}
                  onArchiveHabit={archiveHabit}
                  onRestoreHabit={restoreHabit}
                  onDeleteHabit={deleteHabit}
                  onLeaveHabit={leaveHabit}
                  onRemoveParticipant={removeParticipant}
                  onInviteHabit={openInviteForHabit}
                />
              )}

              {currentView === 'habit-form' && (
                <HabitFormView
                  habit={editingHabit ? (habits.find((h) => h.id === editingHabit.id) || editingHabit) : null}
                  initialDate={selectedDate}
                  user={user}
                  guestMode={guestMode && !api.demoMode}
                  onBack={(target) => setView(typeof target === 'string' ? target : (formReturnView || 'today'))}
                  onUpdateHabit={updateHabit}
                  onAddHabit={handleAddHabit}
                  onTogglePause={togglePause}
                  onArchiveHabit={archiveHabit}
                  onRestoreHabit={restoreHabit}
                  onInviteHabit={openInviteForHabit}
                />
              )}

              <Suspense fallback={<LoadingState label="Yükleniyor…" />}>
                {currentView === 'progress' && (
                  <ProgressView habits={habits} checkins={checkins} weekStart={weekStart} gamification={gamification} />
                )}

                {currentView === 'settings' && (
                  <SettingsView
                    user={user} setUser={setUser} guestMode={guestMode} guestBackup={guestBackup} onOpenAuth={openAuth} pushEnabled={capabilities.push_enabled}
                    habits={habits}
                    checkins={checkins}
                    weekStart={weekStart}
                    updateWeekStart={updateWeekStart}
                    updateUsername={updateUsername}
                    importBackup={importBackup}
                    pendingEntries={pendingEntries} syncState={syncState}
                    onClearLocalData={clearLocalData} signingOut={signingOut}
                    onSignOut={handleSignOut}
                  />
                )}
              </Suspense>
            </>
          )}
          </ErrorBoundary>
        </main>
      </div>

      <MobileNav currentView={currentView} activeParentView={formReturnView} setView={setView} />
      <PaceMascot currentView={currentView} />

      <Suspense fallback={null}>
        {isAuthModalOpen && (
          <AuthModal
            isOpen={isAuthModalOpen}
            initialMode={authMode} emailCodeEnabled={capabilities.email_code_enabled} guestHabitsCount={guestMode&&!api.demoMode?habits.length:0}
            onClose={() => setAuthModalOpen(false)}
            onAuthSuccess={async(u) => {
              setUser(u);setAuthRequired?.(false);await loadData();
              const migration=await migrateGuestToCloud?.();if(migration?.requiresConfirmation)setMigrationRequest(migration);
              const url=new URL(location.href);url.searchParams.delete('auth');history.replaceState({},'',url.pathname+url.search+url.hash);
              if(pendingAction==='createHabit'){setPendingAction(null);setEditingHabit(null);setFormReturnView('today');setView('habit-form');}
              else if(pendingAction?.type==='presets'){const presets=pendingAction.presets;setPendingAction(null);await addStarterHabits(presets,{authorized:true});}
              void refreshInbox();
              void refreshInviteInbox();
            }}
          />
        )}

        {usernamePrompt && (
          <UsernamePromptModal
            open={Boolean(usernamePrompt)}
            reason={usernamePrompt.reason}
            onClose={() => setUsernamePrompt(null)}
            onSaveUsername={async (nextUsername) => {
              await updateUsername(nextUsername);
              const done = usernamePrompt.onDone;
              setUsernamePrompt(null);
              done?.();
            }}
          />
        )}

        {inviteModalHabit && (
          <HabitInviteModal
            open={Boolean(inviteModalHabit)}
            habit={inviteModalHabit}
            onClose={() => setInviteModalHabit(null)}
            onRequireUsername={() => {
              const target = inviteModalHabit;
              setInviteModalHabit(null);
              setUsernamePrompt({
                reason: 'Arkadaş davet etmek için önce benzersiz bir @kullanıcıadı belirlemelisin.',
                onDone: () => setInviteModalHabit(target),
              });
            }}
          />
        )}

        {previewInvite && (
          <InvitePreviewModal
            open={Boolean(previewInvite)}
            token={previewInvite.token}
            initialInvite={previewInvite.item}
            user={user}
            onClose={() => {
              setPreviewInvite(null);
              if (inviteToken && previewInvite.token === inviteToken) {
                setInviteToken(null);
                clearInviteQuery();
              }
            }}
            onRequireAuth={() => {
              setAuthMode('login');
              setAuthModalOpen(true);
            }}
            onRequireUsername={() => {
              const current = previewInvite;
              setPreviewInvite(null);
              setUsernamePrompt({
                reason: 'Daveti kabul etmek için önce benzersiz bir @kullanıcıadı belirlemelisin.',
                onDone: () => setPreviewInvite(current),
              });
            }}
            onAccepted={async (res) => {
              setPreviewInvite(null);
              setInviteToken(null);
              clearInviteQuery();
              await loadData();
              await refreshInviteInbox();
              if (res?.habit_id) {
                setDetailHabitId(res.habit_id);
                setFormReturnView('today');
                setView('habit-detail');
              }
            }}
            onDeclined={async () => {
              setPreviewInvite(null);
              if (inviteToken && previewInvite.token === inviteToken) {
                setInviteToken(null);
                clearInviteQuery();
              }
              await refreshInviteInbox();
            }}
          />
        )}
      </Suspense>
    </div>
  );
}
