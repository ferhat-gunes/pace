import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import './pace-mascot.css';

const LOCKED_GAZE_MOODS = new Set([
  'left',
  'right',
  'down',
  'think',
  'upleft',
  'shy',
  'blink',
  'sad',
  'worried',
  'anxious',
  'asleep',
  'away',
  'scan',
]);

const SLEEPY_AFTER_MS = 5000;
const ASLEEP_AFTER_MS = 12000;
const AWAY_FOR_MS = 4000;
const SHY_FOR_MS = 1500;

function cubicEaseInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function isFinePointer() {
  try {
    return Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
  } catch {
    return false;
  }
}

function isReducedMotion() {
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function getSafeBand() {
  const topbar = document.querySelector('.topbar');
  const mobileNav = document.querySelector('.mobile-nav');
  const topbarRect = topbar?.getBoundingClientRect();
  const mobileRect = mobileNav?.getBoundingClientRect();
  const top = Math.max(8, (topbarRect && topbarRect.height > 0 ? topbarRect.bottom : 0) + 8);
  const hasMobileNav = mobileRect && mobileRect.height > 0 && mobileRect.top < window.innerHeight;
  const bottom = hasMobileNav ? Math.max(top + 80, mobileRect.top - 12) : window.innerHeight - 8;
  return { top, bottom, center: (top + bottom) / 2 };
}

function readDockSize(dock) {
  if (!dock) return 48;
  const rect = dock.getBoundingClientRect();
  if (rect.width > 4) return rect.width;
  const raw = getComputedStyle(dock).getPropertyValue('--pacey-size');
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 48;
}

export function emitPaceyReaction(detail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('pacey:react', { detail }));
}

export default function PaceMascot({ currentView }) {
  const [activeDock, setActiveDock] = useState(null);
  const [idleStage, setIdleStage] = useState(0); // 0: awake, 1: sleepy, 2: asleep
  const [hovered, setHovered] = useState(false);
  const [reaction, setReaction] = useState(null); // { mood, move }
  const [moveAnim, setMoveAnim] = useState('');
  const [dragState, setDragState] = useState({ dragging: false, shaken: 0, away: false });
  const [flight, setFlight] = useState(null); // { x, y, size, lookX, lookY }

  const paceyRef = useRef(null);
  const activeDockRef = useRef(null);
  const hoveredPerchRef = useRef(null);
  const forcedPerchRef = useRef(null);
  const reactionTimerRef = useRef(0);
  const moveTimerRef = useRef(0);
  const sleepyTimerRef = useRef(0);
  const asleepTimerRef = useRef(0);
  const awayTimerRef = useRef(0);
  const flightRafRef = useRef(0);
  const springRafRef = useRef(0);
  const dragPhysicsRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    lastX: 0,
    lastT: 0,
    lastSign: 0,
    lastFlipT: 0,
    shaken: 0,
    moved: false,
  });

  // Resolve priority mood identically to HeyFonty's E(state) precedence
  const seatMood = activeDock?.getAttribute('data-pacey-mood') || '';
  const resolvedMood = (() => {
    if (dragState.away) return 'away';
    if (dragState.dragging) return dragState.shaken >= 3 ? 'anxious' : 'wow';
    if (reaction?.mood) return reaction.mood;
    if (seatMood === 'scan') return 'scan';
    if (hovered) return 'wow';
    if (idleStage === 2) return 'asleep';
    if (idleStage === 1) return 'sleepy';
    return seatMood || '';
  })();

  const resolvedMove = reaction?.move || moveAnim || '';

  const triggerMove = useCallback((name, duration = 360) => {
    window.clearTimeout(moveTimerRef.current);
    setMoveAnim(name);
    moveTimerRef.current = window.setTimeout(() => {
      setMoveAnim('');
    }, duration);
  }, []);

  const triggerReaction = useCallback((nextMood, nextMove = '', duration = 950) => {
    window.clearTimeout(reactionTimerRef.current);
    setIdleStage(0);
    setReaction({ mood: nextMood, move: nextMove });
    if (duration > 0) {
      reactionTimerRef.current = window.setTimeout(() => {
        setReaction(null);
      }, duration);
    }
  }, []);

  const flyToDock = useCallback(
    (nextDock, { instant = false, postMove = 'land' } = {}) => {
      if (!nextDock || nextDock === activeDockRef.current) return;
      const prevDock = activeDockRef.current;
      activeDockRef.current = nextDock;

      if (!prevDock || !prevDock.isConnected || instant || isReducedMotion()) {
        if (flightRafRef.current) window.cancelAnimationFrame(flightRafRef.current);
        setFlight(null);
        setActiveDock(nextDock);
        return;
      }

      const fromRect = prevDock.getBoundingClientRect();
      const toRect = nextDock.getBoundingClientRect();
      const fromSize = readDockSize(prevDock);
      const toSize = readDockSize(nextDock);

      if (!fromRect.width || !toRect.width) {
        setFlight(null);
        setActiveDock(nextDock);
        return;
      }

      const x1 = fromRect.left + fromRect.width / 2;
      const y1 = fromRect.top + fromRect.height / 2;
      const x2 = toRect.left + toRect.width / 2;
      const y2 = toRect.top + toRect.height / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);

      if (dist < 10) {
        setFlight(null);
        setActiveDock(nextDock);
        return;
      }

      const duration = 460 * Math.max(0.7, Math.min(1.4, 0.7 + dist / 2400));
      const rawLift = Math.max(24, Math.min(180, dist * 0.22));
      const maxTopClearance = Math.max(16, Math.min(y1, y2) - toSize * 0.6);
      const lift = Math.min(rawLift, maxTopClearance);
      const lookX = dist > 1 ? Math.max(-1, Math.min(1, dx / dist)) : 0;
      const lookY = dist > 1 ? Math.max(-1, Math.min(1, dy / dist)) : 0;

      if (flightRafRef.current) window.cancelAnimationFrame(flightRafRef.current);
      setActiveDock(nextDock);
      const startTime = performance.now();

      const step = (now) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        const eased = cubicEaseInOut(rawT);
        const arcY = -Math.sin(Math.PI * rawT) * lift;
        const cx = x1 + dx * eased;
        const cy = y1 + dy * eased + arcY;
        const size = fromSize + (toSize - fromSize) * eased;

        if (rawT < 1) {
          setFlight({ x: cx, y: cy, size, lookX, lookY });
          flightRafRef.current = window.requestAnimationFrame(step);
        } else {
          flightRafRef.current = 0;
          setFlight(null);
          if (postMove === 'hop') {
            triggerReaction('happy', 'hop', 920);
          } else if (postMove) {
            triggerMove(postMove, 340);
          }
        }
      };

      flightRafRef.current = window.requestAnimationFrame(step);
    },
    [triggerMove, triggerReaction]
  );

  // Evaluate best visible dock (W() selection algorithm with hysteresis)
  const evaluateDocks = useCallback(
    ({ instant = false } = {}) => {
      if (dragPhysicsRef.current.active) return;

      // Ignore docks inside inert/hidden trees; prefer open modal docks if any exist
      const modal = document.querySelector('.modal-overlay [data-pacey-dock]');
      if (modal) {
        flyToDock(modal, { instant });
        return;
      }

      const band = getSafeBand();
      const allDocks = [...document.querySelectorAll('[data-pacey-dock]')].filter((el) => {
        if (el.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        const host = el.closest('[data-pacey-host]') || el.parentElement;
        if (!host) return false;
        const hr = host.getBoundingClientRect();
        return hr.width > 0 && hr.height > 0;
      });

      if (allDocks.length === 0) return;

      const overlapRatio = (el) => {
        const ref = el.getAttribute('data-pacey-dock') === 'perch' ? el.closest('[data-pacey-host]') || el : el;
        const r = ref.getBoundingClientRect();
        if (r.height <= 0) return 0;
        const visibleTop = Math.max(band.top, r.top);
        const visibleBottom = Math.min(band.bottom, r.bottom);
        return Math.max(0, (visibleBottom - visibleTop) / Math.min(r.height, band.bottom - band.top));
      };

      // 1. Forced reaction perch (e.g., habit just completed on mobile/desktop)
      if (forcedPerchRef.current && forcedPerchRef.current.isConnected && overlapRatio(forcedPerchRef.current) >= 0.25) {
        flyToDock(forcedPerchRef.current, { instant, postMove: 'hop' });
        return;
      }

      // 2. Active hovered/focused perch (>= 40% visible)
      if (hoveredPerchRef.current && hoveredPerchRef.current.isConnected && overlapRatio(hoveredPerchRef.current) >= 0.4) {
        flyToDock(hoveredPerchRef.current, { instant });
        return;
      }

      // 3. Nearest visible 'seat' to safe-band vertical center (with 80px hysteresis)
      const seats = allDocks.filter((d) => d.getAttribute('data-pacey-dock') === 'seat');
      const visibleSeats = seats
        .map((el) => {
          const r = el.getBoundingClientRect();
          const cy = r.top + r.height / 2;
          return { el, dist: Math.abs(cy - band.center), overlap: overlapRatio(el) };
        })
        .filter((item) => item.overlap >= 0.45)
        .sort((a, b) => a.dist - b.dist);

      if (visibleSeats.length > 0) {
        const current = activeDockRef.current;
        const currentEntry = visibleSeats.find((s) => s.el === current);
        const best = visibleSeats[0];
        if (currentEntry && currentEntry.dist - best.dist < 80) {
          return;
        }
        flyToDock(best.el, { instant });
        return;
      }

      // 4. Fallback: highest overlap seat or any connected seat
      const fallback = (seats.length ? seats : allDocks)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { el, dist: Math.abs(r.top + r.height / 2 - band.center) };
        })
        .sort((a, b) => a.dist - b.dist)[0];

      if (fallback) {
        flyToDock(fallback.el, { instant });
      }
    },
    [flyToDock]
  );

  // Idle timers (5s -> sleepy, 12s -> asleep)
  useEffect(() => {
    if (isReducedMotion()) return undefined;

    let lastReset = 0;
    const scheduleIdle = () => {
      window.clearTimeout(sleepyTimerRef.current);
      window.clearTimeout(asleepTimerRef.current);
      sleepyTimerRef.current = window.setTimeout(() => {
        setIdleStage((prev) => (prev < 1 ? 1 : prev));
      }, SLEEPY_AFTER_MS);
      asleepTimerRef.current = window.setTimeout(() => {
        setIdleStage(2);
      }, ASLEEP_AFTER_MS);
    };

    const wakeUp = () => {
      const now = performance.now();
      setIdleStage((prev) => {
        if (prev !== 0) {
          lastReset = 0;
          return 0;
        }
        return prev;
      });
      if (now - lastReset < 250) return;
      lastReset = now;
      scheduleIdle();
    };

    scheduleIdle();
    window.addEventListener('pointermove', wakeUp, { passive: true });
    window.addEventListener('pointerdown', wakeUp, { passive: true });
    window.addEventListener('scroll', wakeUp, { passive: true });
    window.addEventListener('keydown', wakeUp, { passive: true });

    return () => {
      window.clearTimeout(sleepyTimerRef.current);
      window.clearTimeout(asleepTimerRef.current);
      window.removeEventListener('pointermove', wakeUp);
      window.removeEventListener('pointerdown', wakeUp);
      window.removeEventListener('scroll', wakeUp);
      window.removeEventListener('keydown', wakeUp);
    };
  }, []);

  const lastPointerRef = useRef({ x: 0, y: 0, active: false });

  const applyCurrentPointerGaze = useCallback(() => {
    if (!lastPointerRef.current.active || !isFinePointer() || isReducedMotion()) return;
    const el = paceyRef.current;
    if (!el || LOCKED_GAZE_MOODS.has(el.getAttribute('data-mood') || '')) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const dx = lastPointerRef.current.x - (rect.left + rect.width / 2);
    const dy = lastPointerRef.current.y - (rect.top + rect.height / 2);
    const r = Math.hypot(dx, dy);
    if (r < 0.5) {
      el.style.setProperty('--pacey-look-x', '0');
      el.style.setProperty('--pacey-look-y', '0');
      return;
    }
    const radius = Math.max(140, rect.width * 0.75);
    const scale = Math.min(1, r / radius);
    el.style.setProperty('--pacey-look-x', ((dx / r) * scale).toFixed(2));
    el.style.setProperty('--pacey-look-y', ((dy / r) * scale).toFixed(2));
  }, []);

  useEffect(() => {
    if (!flight && activeDock) {
      applyCurrentPointerGaze();
    }
  }, [activeDock, flight, applyCurrentPointerGaze]);

  // Eye tracking (desktop cursor radial tracking + mobile scroll-velocity glance)
  useEffect(() => {
    if (isReducedMotion()) return undefined;

    let rafId = 0;
    let scrollTimer = 0;
    let lastScrollY = window.scrollY || 0;

    const writeGaze = (lx, ly) => {
      const el = paceyRef.current;
      if (!el) return;
      el.style.setProperty('--pacey-look-x', lx.toFixed(2));
      el.style.setProperty('--pacey-look-y', ly.toFixed(2));
    };

    const flushGaze = () => {
      rafId = 0;
      applyCurrentPointerGaze();
    };

    const onPointerMove = (e) => {
      if (!isFinePointer()) return;
      lastPointerRef.current = { x: e.clientX, y: e.clientY, active: true };
      if (!rafId) rafId = window.requestAnimationFrame(flushGaze);
    };

    const onScroll = () => {
      if (isFinePointer()) {
        if (lastPointerRef.current.active && !rafId) {
          rafId = window.requestAnimationFrame(flushGaze);
        }
        return;
      }
      const nextY = window.scrollY || 0;
      const deltaY = nextY - lastScrollY;
      lastScrollY = nextY;
      const el = paceyRef.current;
      if (!el || LOCKED_GAZE_MOODS.has(el.getAttribute('data-mood') || '')) return;
      const glance = Math.max(-1, Math.min(1, deltaY / 30));
      writeGaze(0, glance);
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => writeGaze(0, 0), 500);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(scrollTimer);
    };
  }, [applyCurrentPointerGaze]);

  // Scroll, resize, DOM mutation & hover perch / cheer listeners
  useEffect(() => {
    let throttleTimer = 0;
    let debounceTimer = 0;
    let hoverInTimer = 0;
    let hoverOutTimer = 0;
    let lastEval = 0;

    const scheduleEval = () => {
      const now = performance.now();
      if (now - lastEval >= 80 && !throttleTimer) {
        lastEval = now;
        evaluateDocks();
      } else if (!throttleTimer) {
        throttleTimer = window.setTimeout(() => {
          throttleTimer = 0;
          lastEval = performance.now();
          evaluateDocks();
        }, 80);
      }
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => evaluateDocks(), 120);
    };

    const onPointerOver = (e) => {
      const cheerEl = e.target.closest?.('[data-pacey-cheer]');
      if (cheerEl) {
        const move = cheerEl.getAttribute('data-pacey-cheer') === 'hop' ? 'hop' : '';
        triggerReaction('happy', move, 0);
      }

      if (e.pointerType !== 'mouse') return;
      const host = e.target.closest?.('[data-pacey-host]');
      const perch = host?.querySelector?.(':scope > [data-pacey-dock="perch"]');
      if (perch) {
        window.clearTimeout(hoverOutTimer);
        window.clearTimeout(hoverInTimer);
        hoverInTimer = window.setTimeout(() => {
          hoveredPerchRef.current = perch;
          evaluateDocks();
        }, 70);
      }
    };

    const onPointerOut = (e) => {
      const cheerEl = e.target.closest?.('[data-pacey-cheer]');
      if (cheerEl && (!e.relatedTarget || !cheerEl.contains(e.relatedTarget))) {
        setReaction((prev) => (prev?.mood === 'happy' ? null : prev));
      }

      if (e.pointerType !== 'mouse') return;
      const host = e.target.closest?.('[data-pacey-host]');
      if (host && (!e.relatedTarget || !host.contains(e.relatedTarget))) {
        window.clearTimeout(hoverInTimer);
        window.clearTimeout(hoverOutTimer);
        hoverOutTimer = window.setTimeout(() => {
          hoveredPerchRef.current = null;
          evaluateDocks();
        }, 260);
      }
    };

    const onFocusIn = (e) => {
      const cheerEl = e.target.closest?.('[data-pacey-cheer]');
      if (cheerEl) {
        const move = cheerEl.getAttribute('data-pacey-cheer') === 'hop' ? 'hop' : '';
        triggerReaction('happy', move, 1100);
      }
    };

    const onCustomReact = (e) => {
      const { mood = 'happy', move = 'hop', hostEl = null, duration = 1100 } = e.detail || {};
      if (hostEl) {
        const perch = hostEl.querySelector?.('[data-pacey-dock="perch"]');
        if (perch) {
          forcedPerchRef.current = perch;
          evaluateDocks();
          window.setTimeout(() => {
            if (forcedPerchRef.current === perch) {
              forcedPerchRef.current = null;
              evaluateDocks();
            }
          }, Math.max(1400, duration));
        }
      }
      triggerReaction(mood, move, duration);
    };

    // Initial mount placement (instant, no jump on first paint)
    evaluateDocks({ instant: true });

    const observer = new MutationObserver(() => {
      if (!activeDockRef.current || !activeDockRef.current.isConnected) {
        evaluateDocks({ instant: !activeDockRef.current });
      } else {
        scheduleEval();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener('scroll', scheduleEval, { passive: true });
    window.addEventListener('resize', scheduleEval, { passive: true });
    document.addEventListener('pointerover', onPointerOver, { passive: true });
    document.addEventListener('pointerout', onPointerOut, { passive: true });
    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('pacey:react', onCustomReact);

    return () => {
      observer.disconnect();
      window.clearTimeout(throttleTimer);
      window.clearTimeout(debounceTimer);
      window.clearTimeout(hoverInTimer);
      window.clearTimeout(hoverOutTimer);
      window.removeEventListener('scroll', scheduleEval);
      window.removeEventListener('resize', scheduleEval);
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('pacey:react', onCustomReact);
    };
  }, [evaluateDocks, triggerReaction]);

  // Re-evaluate docks cleanly when route/view changes
  useEffect(() => {
    hoveredPerchRef.current = null;
    forcedPerchRef.current = null;
    const id = window.requestAnimationFrame(() => evaluateDocks());
    return () => window.cancelAnimationFrame(id);
  }, [currentView, evaluateDocks]);

  // Pointer interactions on Pacey itself: click/tap cheer + desktop drag & shake damped spring
  const handlePointerDown = (e) => {
    if (dragState.away) return;
    const canDrag =
      isFinePointer() &&
      !isReducedMotion() &&
      Boolean(activeDockRef.current?.hasAttribute('data-pacey-drag'));

    const st = dragPhysicsRef.current;
    if (springRafRef.current) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = 0;
    }

    st.startX = e.clientX;
    st.startY = e.clientY;
    st.moved = false;

    if (!canDrag) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    st.active = true;
    st.pointerId = e.pointerId;
    st.x = 0;
    st.y = 0;
    st.vx = 0;
    st.vy = 0;
    st.lastX = e.clientX;
    st.lastT = performance.now();
    st.lastSign = 0;
    st.lastFlipT = 0;
    st.shaken = 0;
    setDragState((prev) => ({ ...prev, dragging: true, shaken: 0 }));
  };

  const handlePointerMove = (e) => {
    const st = dragPhysicsRef.current;
    if (!st.active || e.pointerId !== st.pointerId) return;

    const now = performance.now();
    const dt = Math.max(0.004, (now - st.lastT) / 1000);
    const vx = (e.clientX - st.lastX) / dt;
    st.x = e.clientX - st.startX;
    st.y = e.clientY - st.startY;
    st.vx = vx;

    if (Math.hypot(st.x, st.y) > 5) st.moved = true;

    if (Math.abs(vx) > 900) {
      const sign = Math.sign(vx);
      if (st.lastSign !== 0 && sign !== st.lastSign && now - st.lastFlipT < 450) {
        st.shaken += 1;
        setDragState((prev) => ({ ...prev, shaken: st.shaken }));
      }
      st.lastSign = sign;
      st.lastFlipT = now;
    }

    st.lastX = e.clientX;
    st.lastT = now;

    if (paceyRef.current) {
      paceyRef.current.style.transform = `translate3d(${st.x.toFixed(1)}px, ${st.y.toFixed(1)}px, 0)`;
    }
  };

  const handlePointerUp = (e) => {
    const st = dragPhysicsRef.current;
    const wasDragging = st.active && e.pointerId === st.pointerId;
    const movedFar = st.moved || Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 5;

    if (wasDragging) {
      st.active = false;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      const totalShakes = st.shaken;
      setDragState((prev) => ({ ...prev, dragging: false, shaken: 0 }));

      // 1/120s substepped damped spring back to (0, 0): stiffness 260, damping 15, mass 1
      let lastFrame = performance.now();
      let accumulator = 0;
      const stepDt = 1 / 120;

      const tickSpring = (now) => {
        accumulator += Math.min(0.05, (now - lastFrame) / 1000);
        lastFrame = now;
        while (accumulator >= stepDt) {
          const ax = -260 * st.x - 15 * st.vx;
          const ay = -260 * st.y - 15 * st.vy;
          st.vx += ax * stepDt;
          st.vy += ay * stepDt;
          st.x += st.vx * stepDt;
          st.y += st.vy * stepDt;
          accumulator -= stepDt;
        }
        if (Math.hypot(st.x, st.y) > 0.35 || Math.hypot(st.vx, st.vy) > 4) {
          if (paceyRef.current) {
            paceyRef.current.style.transform = `translate3d(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px, 0)`;
          }
          springRafRef.current = window.requestAnimationFrame(tickSpring);
        } else {
          springRafRef.current = 0;
          st.x = 0;
          st.y = 0;
          if (paceyRef.current) {
            paceyRef.current.style.transform = '';
          }
        }
      };
      springRafRef.current = window.requestAnimationFrame(tickSpring);

      if (totalShakes >= 6) {
        window.clearTimeout(awayTimerRef.current);
        setDragState({ dragging: false, shaken: 0, away: true });
        awayTimerRef.current = window.setTimeout(() => {
          setDragState({ dragging: false, shaken: 0, away: false });
          triggerReaction('shy', '', SHY_FOR_MS);
        }, AWAY_FOR_MS);
        return;
      }
    }

    if (!movedFar && !dragState.away) {
      e.stopPropagation();
      triggerReaction('happy', 'hop', 920);
    }
  };

  return (
    <>
      {activeDock &&
        createPortal(
          <span
            ref={paceyRef}
            className="pacey"
            data-pacey=""
            data-mood={resolvedMood || undefined}
            data-move={resolvedMove || undefined}
            data-flying={flight ? 'true' : undefined}
            data-dragging={dragState.dragging ? 'true' : undefined}
            aria-hidden="true"
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHovered(true);
            }}
            onPointerLeave={() => setHovered(false)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <i />
            <i />
          </span>,
          activeDock
        )}

      {flight &&
        createPortal(
          <div
            className="pacey-flight"
            aria-hidden="true"
            style={{
              fontSize: `${flight.size.toFixed(1)}px`,
              transform: `translate3d(${(flight.x - flight.size / 2).toFixed(1)}px, ${(flight.y - flight.size / 2).toFixed(1)}px, 0)`,
            }}
          >
            <span
              className="pacey"
              style={{
                '--pacey-look-x': flight.lookX.toFixed(2),
                '--pacey-look-y': flight.lookY.toFixed(2),
                fontSize: '1em',
              }}
            >
              <i />
              <i />
            </span>
          </div>,
          document.body
        )}
    </>
  );
}
