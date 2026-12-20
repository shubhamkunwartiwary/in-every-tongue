import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES } from './data/languages.js';
import { createExperience } from './three/createExperience.js';
import { mulberry32 } from './three/typography.js';

const PHRASES = LANGUAGES.length;

/** Interleave scripts so the ticker feels like a world tour, not a list. */
function buildTickerOrder() {
  const random = mulberry32(417);
  const items = LANGUAGES.map((entry, index) => ({ entry, index }));
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.map(({ entry }) => entry);
}

function RoseMark({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <path
            key={angle}
            d="M20 20C14.6 16.7 13.6 8.7 20 3.4c6.4 5.3 5.4 13.3 0 16.6Z"
            transform={`rotate(${angle} 20 20)`}
          />
        ))}
      </g>
      <circle cx="20" cy="20" r="2.1" fill="currentColor" />
    </svg>
  );
}

function BloomIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse
            key={angle}
            cx="12"
            cy="6.5"
            rx="2.55"
            ry="4"
            transform={`rotate(${angle} 12 12)`}
          />
        ))}
        <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5.2 12a6.8 6.8 0 1 0 2-4.8" />
        <path d="M5 4.6v4.3h4.3" />
      </g>
    </svg>
  );
}

function MouseIcon() {
  return (
    <svg className="hint-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <rect x="7.6" y="2.8" width="8.8" height="14" rx="4.4" />
        <path d="M12 6v2.7" />
        <path d="M9.2 20.2 7.8 21.5M14.8 20.2l1.4 1.3" />
      </g>
    </svg>
  );
}

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [ui, setUi] = useState({
    introActive: true,
    captionOpacity: 0,
    hintOpacity: 1,
    introProgress: 0,
    bloomOpen: true,
  });

  const ticker = useMemo(buildTickerOrder, []);
  const phrase = ticker[phraseIndex];

  const handleState = useCallback((next) => {
    setUi((previous) => ({ ...previous, ...next }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    let engine = null;

    const fonts = Promise.allSettled([
      document.fonts.load('500 48px "Cormorant Garamond"'),
      document.fonts.load('600 48px "Cormorant Garamond"'),
      document.fonts.load('italic 500 48px "Cormorant Garamond"'),
      document.fonts.load('500 14px "Manrope"'),
    ]).then(() => document.fonts.ready);

    fonts.catch(() => {}).then(() => {
      if (cancelled) return;
      try {
        engine = createExperience({
          canvas: canvasRef.current,
          onState: handleState,
          onReady: () => {
            if (!cancelled) setReady(true);
          },
          onFatal: () => {
            if (!cancelled) setFailed(true);
          },
        });
        engineRef.current = engine;
      } catch (error) {
        console.error('Could not grow the rose:', error);
        if (!cancelled) setFailed(true);
      }
    });

    return () => {
      cancelled = true;
      engine?.dispose?.();
      engineRef.current = null;
    };
  }, [handleState]);

  useEffect(() => {
    if (!ready || failed) return undefined;
    const id = window.setInterval(() => {
      setPhraseIndex((index) => (index + 1) % PHRASES);
    }, 3200);
    return () => window.clearInterval(id);
  }, [ready, failed]);

  const replay = useCallback(() => {
    engineRef.current?.replay?.();
  }, []);

  const toggleBloom = useCallback(() => {
    engineRef.current?.toggleBloom?.();
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === 'r' || event.key === 'R') {
        replay();
      } else if (event.key === ' ' && !(target instanceof HTMLButtonElement)) {
        event.preventDefault();
        toggleBloom();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [replay, toggleBloom]);

  const controlsVisible = ready && !failed;
  const tickerVisible = controlsVisible && !ui.introActive;

  return (
    <div className={`app ${ready ? 'is-ready' : ''} ${failed ? 'is-failed' : ''}`}>
      <canvas
        ref={canvasRef}
        className="stage"
        role="img"
        aria-label="A three-dimensional rose with pink petals made from the words I love you in 117 languages, with a green stem and leaves. Drag to turn it, scroll to move closer where you point, and right-drag to pan."
      />

      <div className="stage-glow" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <header className="topbar">
        <a className="brand" href="/" aria-label="In Every Tongue, home">
          <RoseMark className="brand-mark" />
          <span className="brand-copy">
            <span className="brand-name">In Every Tongue</span>
            <span className="brand-sub">A rose written in 117 languages</span>
          </span>
        </a>
      </header>

      <div
        className="hint"
        style={{ opacity: controlsVisible ? ui.hintOpacity : 0 }}
        aria-hidden="true"
      >
        <MouseIcon />
        <span className="hint-long">Drag to turn. Scroll to zoom. Right-drag to pan.</span>
        <span className="hint-short">Drag to turn. Pinch to zoom. Two-finger drag to pan.</span>
      </div>

      <section
        className="ticker"
        style={{ opacity: tickerVisible ? 1 : 0 }}
        aria-label="A phrase from the rose"
      >
        <div className="ticker-head">
          <span className="ticker-count">
            {String(phraseIndex + 1).padStart(3, '0')}
            <span className="ticker-total"> / {PHRASES}</span>
          </span>
          <span className="ticker-native">{phrase.native}</span>
        </div>
        <div className="ticker-body" key={phrase.code}>
          <p className="ticker-phrase" lang={phrase.code} dir={phrase.rtl ? 'rtl' : 'ltr'}>
            {phrase.text}
          </p>
          <p className="ticker-language">{phrase.language}</p>
        </div>
      </section>

      <p
        className="caption"
        style={{
          opacity: controlsVisible ? ui.captionOpacity : 0,
          '--caption-y': `${((1 - ui.captionOpacity) * 10).toFixed(2)}px`,
        }}
      >
        <span>Love has no language,</span>
        <span> yet every language knows how to express it.</span>
        <span className="caption-sign">I Love you my khuii</span>
      </p>

      <div className="actions" style={{ opacity: controlsVisible ? 1 : 0 }}>
        <button
          type="button"
          className="action action-primary"
          onClick={toggleBloom}
          aria-pressed={!ui.bloomOpen}
          aria-label={ui.bloomOpen ? 'Fold the rose into a bud' : 'Open the rose into full bloom'}
          title={ui.bloomOpen ? 'Fold the rose (Space)' : 'Open the rose (Space)'}
        >
          <BloomIcon />
          <span className="action-label">{ui.bloomOpen ? 'Fold the rose' : 'Open the rose'}</span>
        </button>
        <button
          type="button"
          className="action"
          onClick={replay}
          aria-label="Replay the opening bloom"
          title="Replay the bloom (R)"
        >
          <ReplayIcon />
          <span className="action-label">Replay</span>
        </button>
      </div>

      <div
        className="intro-rail"
        aria-hidden="true"
        style={{
          opacity: ui.introActive ? 1 : 0,
          transform: `scaleX(${Math.max(0.0001, 1 - ui.introProgress)})`,
        }}
      />

      <div
        className={`loader ${ready ? 'is-hidden' : ''} ${failed ? 'has-failed' : ''}`}
        role="status"
        aria-live="polite"
        aria-hidden={ready}
      >
        {failed ? (
          <div className="loader-fail">
            <RoseMark className="loader-mark" />
            <p className="loader-kicker">The rose could not open</p>
            <h1 className="loader-title">This experience needs WebGL.</h1>
            <p className="loader-note">
              Open this page in a recent browser with hardware acceleration turned on.
            </p>
            <button type="button" className="text-button" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <RoseMark className="loader-mark" />
            <p className="loader-kicker">Gathering 117 love letters</p>
            <p className="loader-title">In Every Tongue</p>
          </>
        )}
      </div>
    </div>
  );
}
