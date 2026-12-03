import React, { useEffect, useId, useRef, useState } from 'react';

const GLYPH_P =
  'M62 -169V258V528H194L196 378L214 376Q223 432 246 469Q269 506 305.5 524Q342 542 389 542Q459 542 509.5 508Q560 474 587 411Q614 348 614 260Q614 182 590.5 120Q567 58 519.5 22Q472 -14 399 -14Q350 -14 316 3.5Q282 21 258.5 55Q235 89 219 140H200Q206 113 211 85Q216 57 219.5 31Q223 5 223 -19V-169ZM340 113Q373 113 396.5 131Q420 149 433 182Q446 215 446 259Q446 306 432.5 339.5Q419 373 394 391.5Q369 410 336 410Q305 410 283.5 396.5Q262 383 248.5 361.5Q235 340 229 316Q223 292 223 271V249Q223 230 228 211Q233 192 243 174.5Q253 157 267 143Q281 129 299.5 121Q318 113 340 113Z';

const GLYPH_A =
  'M186 -14Q142 -14 108 3.5Q74 21 55 54.5Q36 88 36 136Q36 181 53.5 210.5Q71 240 104.5 257.5Q138 275 185 286.5Q232 298 292 307Q321 312 340.5 316.5Q360 321 370 331Q380 341 380 360Q380 385 362 403Q344 421 304 421Q276 421 253.5 411Q231 401 215 382Q199 363 191 336L49 378Q62 420 85.5 451Q109 482 142 502.5Q175 523 217.5 532.5Q260 542 308 542Q388 542 438.5 516.5Q489 491 513.5 437.5Q538 384 538 300V219Q538 183 539.5 146.5Q541 110 543.5 73.5Q546 37 550 0H408Q404 23 400 55.5Q396 88 394 122H375Q361 84 334.5 52.5Q308 21 270.5 3.5Q233 -14 186 -14ZM259 100Q277 100 295.5 106.5Q314 113 331 124.5Q348 136 362 153Q376 170 383 190L381 269L403 264Q384 252 361 245Q338 238 314.5 234Q291 230 268.5 225.5Q246 221 228.5 214Q211 207 201 195Q191 183 191 162Q191 134 210 117Q229 100 259 100Z';

const GLYPH_C =
  'M311 -14Q243 -14 191 5Q139 24 104 59.5Q69 95 50.5 145Q32 195 32 257Q32 321 50.5 373Q69 425 104 463Q139 501 190 521.5Q241 542 307 542Q373 542 421 521Q469 500 499.5 462Q530 424 541 374L392 324Q389 357 376 378Q363 399 342.5 408.5Q322 418 298 418Q273 418 254 408Q235 398 222 378Q209 358 202 329.5Q195 301 195 264Q195 211 208.5 175.5Q222 140 248.5 122Q275 104 313 104Q352 104 374 120Q396 136 406 159.5Q416 183 418 206L558 175Q554 138 538.5 103.5Q523 69 493 42.5Q463 16 418.5 1Q374 -14 311 -14Z';

// Bricolage Grotesque ExtraBold 800 'e' outer silhouette + filled upper dome + preserved smiling aperture
const GLYPH_E_FACE =
  'M313 -14Q247 -14 195 3.5Q143 21 106.5 55Q70 89 51 139Q32 189 32 254Q32 317 50.5 370Q69 423 103.5 461.5Q138 500 188.5 521Q239 542 302 542Q366 542 414.5 521.5Q463 501 494.5 461Q526 421 541 363.5Q556 306 551 204Q492 166 418 166Q342 166 277 206V142Q340 100 422 100Q478 100 526 125Q510 74 480 42Q450 10 409 -2Q368 -14 313 -14Z';

export default function PaceLogo({ live = true, className = '' }) {
  const svgRef = useRef(null);
  const clipId = useId();
  const [mood, setMood] = useState('idle');

  useEffect(() => {
    if (!live || typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const isFinePointer = () => Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
    let rafId = 0;
    let pointerX = 0;
    let pointerY = 0;
    let scrollTimer = 0;
    let lastScrollY = window.scrollY || 0;

    const applyGaze = (lx, ly) => {
      const el = svgRef.current;
      if (!el) return;
      el.style.setProperty('--logo-look-x', lx.toFixed(2));
      el.style.setProperty('--logo-look-y', ly.toFixed(2));
    };

    const flushPointer = () => {
      rafId = 0;
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      // Center of 'e' is around 87% across the wordmark width and 42% down
      const cx = rect.left + rect.width * 0.87;
      const cy = rect.top + rect.height * 0.42;
      const dx = pointerX - cx;
      const dy = pointerY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.5) {
        applyGaze(0, 0);
        return;
      }
      const radius = Math.max(140, rect.width * 0.9);
      const scale = Math.min(1, dist / radius);
      applyGaze((dx / dist) * scale, (dy / dist) * scale);
    };

    const onPointerMove = (e) => {
      if (!isFinePointer()) return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (!rafId) rafId = window.requestAnimationFrame(flushPointer);
    };

    const onScroll = () => {
      if (isFinePointer()) return;
      const nextY = window.scrollY || 0;
      const deltaY = nextY - lastScrollY;
      lastScrollY = nextY;
      const glance = Math.max(-1, Math.min(1, deltaY / 32));
      applyGaze(0, glance);
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => applyGaze(0, 0), 480);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(scrollTimer);
    };
  }, [live]);

  useEffect(() => {
    if (mood !== 'happy') return undefined;
    const t = window.setTimeout(() => setMood('idle'), 820);
    return () => window.clearTimeout(t);
  }, [mood]);

  return (
    <span
      className={`pace-wordmark-wrap ${className}`.trim()}
      data-logo-mood={mood}
      onPointerEnter={(e) => {
        if (live && e.pointerType === 'mouse' && mood !== 'happy') setMood('wow');
      }}
      onPointerLeave={() => {
        if (mood === 'wow') setMood('idle');
      }}
      onClick={() => {
        if (live) setMood('happy');
      }}
    >
      <svg
        ref={svgRef}
        className="pace-wordmark"
        viewBox="62 -554 2096 732"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <clipPath id={clipId}>
            <ellipse cx="1938" cy="-342" rx="186" ry="142" />
          </clipPath>
        </defs>
        <g transform="scale(1,-1)" fill="currentColor">
          <path d={GLYPH_P} />
          <path d={GLYPH_A} transform="translate(570,0)" />
          <path d={GLYPH_C} transform="translate(1100,0)" />
          <path d={GLYPH_E_FACE} transform="translate(1600,0)" />
        </g>
        <g clipPath={`url(#${clipId})`}>
          <g className="pace-wordmark__eyes">
            {mood === 'happy' ? (
              <>
                <path
                  d="M 1848 -324 A 42 42 0 0 1 1932 -324"
                  fill="none"
                  stroke="var(--pacey-eye, #FFFFFF)"
                  strokeWidth="26"
                  strokeLinecap="round"
                />
                <path
                  d="M 1960 -324 A 42 42 0 0 1 2044 -324"
                  fill="none"
                  stroke="var(--pacey-eye, #FFFFFF)"
                  strokeWidth="26"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <rect
                  className="pace-wordmark__eye"
                  x="1845"
                  y={mood === 'wow' ? '-404' : '-394'}
                  width="89"
                  height={mood === 'wow' ? '126' : '110'}
                  rx="44.5"
                  fill="var(--pacey-eye, #FFFFFF)"
                />
                <rect
                  className="pace-wordmark__eye"
                  x="1957"
                  y={mood === 'wow' ? '-404' : '-394'}
                  width="89"
                  height={mood === 'wow' ? '126' : '110'}
                  rx="44.5"
                  fill="var(--pacey-eye, #FFFFFF)"
                />
              </>
            )}
          </g>
        </g>
      </svg>
      <span className="sr-only">PACE</span>
    </span>
  );
}
