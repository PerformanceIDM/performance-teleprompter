"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  formatDuration,
  wordCount,
  estimatedSeconds,
  type PrompterSettings,
} from "@/lib/types";
import VoiceFollow from "./VoiceFollow";

export interface TeleprompterHandle {
  play: () => void;
  pause: () => void;
  toggle: () => void;
  restart: () => void;
  speedUp: () => void;
  speedDown: () => void;
  isPlaying: () => boolean;
}

interface TeleprompterProps {
  content: string;
  settings: PrompterSettings;
  onSettingsChange: (s: PrompterSettings) => void;
  onExit?: () => void;
  /** "full": barra de controles completa · "minimal": só play/pausa e velocidade · "none": sem controles (controle externo via ref) */
  controls?: "full" | "minimal" | "none";
  className?: string;
}

const WPM_STEP = 10;
const WPM_MIN = 60;
const WPM_MAX = 300;

const Teleprompter = forwardRef<TeleprompterHandle, TeleprompterProps>(
  function Teleprompter(
    { content, settings, onSettingsChange, onExit, controls = "full", className = "" },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const paraRefs = useRef<Array<HTMLParagraphElement | null>>([]);
    const rafRef = useRef<number>(0);
    const lastTimeRef = useRef<number>(0);
    const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
    const playingRef = useRef(false);
    const settingsRef = useRef(settings);
    settingsRef.current = settings;

    const [playing, setPlaying] = useState(false);
    const [finished, setFinished] = useState(false);
    const [progress, setProgress] = useState(0);
    const [elapsed, setElapsed] = useState(0);
    const [activePara, setActivePara] = useState(0);
    const [voiceMode, setVoiceMode] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const paragraphs = useMemo(
      () => content.split(/\n\s*\n/).filter((p) => p.trim() !== ""),
      [content]
    );
    const words = useMemo(() => wordCount(content), [content]);
    const totalSeconds = useMemo(
      () => estimatedSeconds(content, settings.wpm),
      [content, settings.wpm]
    );

    // Com inversão vertical, a rolagem começa no fim e diminui.
    const direction = settings.flipVertical ? -1 : 1;

    const maxScroll = useCallback(() => {
      const el = containerRef.current;
      if (!el) return 0;
      return Math.max(0, el.scrollHeight - el.clientHeight);
    }, []);

    const updateHighlight = useCallback(() => {
      const el = containerRef.current;
      if (!el || paragraphs.length === 0) return;
      const guidePx = (settingsRef.current.guideY / 100) * el.clientHeight;
      let best = 0;
      let bestDist = Infinity;
      paraRefs.current.forEach((p, i) => {
        if (!p) return;
        const center = p.offsetTop + p.offsetHeight / 2;
        const viewportY = settingsRef.current.flipVertical
          ? el.clientHeight - (center - el.scrollTop)
          : center - el.scrollTop;
        const d = Math.abs(viewportY - guidePx);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      setActivePara((prev) => (prev === best ? prev : best));
    }, [paragraphs.length]);

    /* ------------------------- núcleo da rolagem ------------------------- */
    const tick = useCallback(
      (now: number) => {
        const el = containerRef.current;
        if (!el) return;
        const dt = Math.min(0.1, (now - lastTimeRef.current) / 1000 || 0);
        lastTimeRef.current = now;

        if (playingRef.current && !voiceMode) {
          const max = maxScroll();
          if (max > 0 && words > 0) {
            // Velocidade derivada do tempo restante: mantém o ritmo em ppm
            // mesmo quando a velocidade muda no meio da leitura.
            const prog =
              direction > 0 ? el.scrollTop / max : 1 - el.scrollTop / max;
            const remainingWords = Math.max(0, words * (1 - prog));
            const remainingSeconds = Math.max(
              1,
              (remainingWords / settingsRef.current.wpm) * 60
            );
            const remainingDistance =
              direction > 0 ? max - el.scrollTop : el.scrollTop;
            const pxPerSec = remainingDistance / remainingSeconds;
            el.scrollTop += direction * pxPerSec * dt;
            setElapsed((e) => e + dt);
          }
          const done =
            direction > 0
              ? el.scrollTop >= max - 1
              : el.scrollTop <= 1;
          if (max > 0 && done) {
            playingRef.current = false;
            setPlaying(false);
            setFinished(true);
            setProgress(1);
          }
        }

        const max = maxScroll();
        if (max > 0) {
          setProgress(
            direction > 0
              ? Math.min(1, el.scrollTop / max)
              : Math.min(1, 1 - el.scrollTop / max)
          );
        }
        updateHighlight();
        rafRef.current = requestAnimationFrame(tick);
      },
      [direction, maxScroll, updateHighlight, voiceMode, words]
    );

    useEffect(() => {
      lastTimeRef.current = performance.now();
      rafRef.current = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafRef.current);
    }, [tick]);

    /* ------------------------------ ações ------------------------------ */
    const setPlayingState = useCallback((next: boolean) => {
      playingRef.current = next;
      setPlaying(next);
      if (next) setFinished(false);
    }, []);

    const play = useCallback(() => {
      const el = containerRef.current;
      if (el && finished) {
        el.scrollTop = direction > 0 ? 0 : maxScroll();
        setElapsed(0);
        setFinished(false);
      }
      setPlayingState(true);
    }, [direction, finished, maxScroll, setPlayingState]);

    const pause = useCallback(() => setPlayingState(false), [setPlayingState]);

    const toggle = useCallback(() => {
      if (playingRef.current) pause();
      else play();
    }, [pause, play]);

    const restart = useCallback(() => {
      const el = containerRef.current;
      if (el) el.scrollTop = direction > 0 ? 0 : maxScroll();
      setElapsed(0);
      setFinished(false);
      setProgress(0);
      setPlayingState(true);
    }, [direction, maxScroll, setPlayingState]);

    const changeWpm = useCallback(
      (delta: number) => {
        const next = Math.min(
          WPM_MAX,
          Math.max(WPM_MIN, settingsRef.current.wpm + delta)
        );
        onSettingsChange({ ...settingsRef.current, wpm: next });
      },
      [onSettingsChange]
    );

    useImperativeHandle(ref, () => ({
      play,
      pause,
      toggle,
      restart,
      speedUp: () => changeWpm(WPM_STEP),
      speedDown: () => changeWpm(-WPM_STEP),
      isPlaying: () => playingRef.current,
    }));

    /* --------------------------- atalhos de teclado --------------------------- */
    useEffect(() => {
      const handler = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        if (e.code === "Space") {
          e.preventDefault();
          toggle();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          changeWpm(WPM_STEP);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          changeWpm(-WPM_STEP);
        } else if (e.key === "r" || e.key === "R") {
          restart();
        } else if (e.key === "Escape") {
          onExit?.();
        }
      };
      window.addEventListener("keydown", handler);
      return () => window.removeEventListener("keydown", handler);
    }, [toggle, changeWpm, restart, onExit]);

    /* --------------------- wake lock + tela cheia --------------------- */
    useEffect(() => {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: string) => Promise<{ release: () => Promise<void> }> };
      };
      const acquire = async () => {
        if (!playing || !nav.wakeLock) return;
        try {
          wakeLockRef.current = await nav.wakeLock.request("screen");
        } catch {
          wakeLockRef.current = null;
        }
      };
      const release = async () => {
        try {
          await wakeLockRef.current?.release();
        } catch {
          /* ignora */
        }
        wakeLockRef.current = null;
      };
      if (playing) acquire();
      else release();
      const onVisibility = () => {
        if (document.visibilityState === "visible" && playingRef.current) acquire();
      };
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        document.removeEventListener("visibilitychange", onVisibility);
        release();
      };
    }, [playing]);

    useEffect(() => {
      const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
      document.addEventListener("fullscreenchange", onChange);
      return () => document.removeEventListener("fullscreenchange", onChange);
    }, []);

    const toggleFullscreen = useCallback(() => {
      const el = wrapperRef.current;
      if (!el) return;
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      } else {
        el.requestFullscreen?.().catch(() => undefined);
      }
    }, []);

    // Posição inicial correta quando a inversão vertical está ativa.
    useEffect(() => {
      const el = containerRef.current;
      if (el && settings.flipVertical) el.scrollTop = maxScroll();
    }, [settings.flipVertical, maxScroll, content]);

    /* --------------------- acompanhamento por voz --------------------- */
    const paraWordStarts = useMemo(() => {
      const starts: number[] = [];
      let acc = 0;
      for (const p of paragraphs) {
        starts.push(acc);
        acc += wordCount(p);
      }
      return starts;
    }, [paragraphs]);

    const handleVoiceMatch = useCallback(
      (wordIndex: number) => {
        const el = containerRef.current;
        if (!el || paragraphs.length === 0) return;
        let paraIdx = 0;
        for (let i = 0; i < paraWordStarts.length; i++) {
          if (paraWordStarts[i] <= wordIndex) paraIdx = i;
        }
        const paraEl = paraRefs.current[paraIdx];
        if (!paraEl) return;
        const guidePx = (settingsRef.current.guideY / 100) * el.clientHeight;
        const target =
          direction > 0
            ? paraEl.offsetTop - guidePx
            : paraEl.offsetTop - guidePx;
        el.scrollTop = Math.max(0, Math.min(maxScroll(), target));
        setElapsed(((wordIndex / Math.max(1, words)) * totalSeconds) || 0);
        setProgress(wordIndex / Math.max(1, words));
      },
      [paraWordStarts, paragraphs.length, direction, maxScroll, totalSeconds, words]
    );

    /* ------------------------------- render ------------------------------- */
    const bgOpacity = settings.backgroundOpacity / 100;
    const textOpacity = settings.textOpacity / 100;
    const isOverlay = controls !== "full";

    const transformParts: string[] = [];
    if (settings.mirror) transformParts.push("scaleX(-1)");
    // A inversão vertical é aplicada no contêiner de rolagem (ver nota no README):
    // assim a ordem de leitura e a direção da rolagem continuam corretas.

    return (
      <div
        ref={wrapperRef}
        className={`relative flex h-full w-full flex-col overflow-hidden bg-black ${className}`}
        style={{ backgroundColor: settings.backgroundColor }}
        data-testid="teleprompter"
      >
        {/* Guia de leitura */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-0 right-0 z-20 border-y-2 border-red-600/60 bg-red-600/[0.07]"
          style={{ top: `${settings.guideY}%`, height: `${settings.fontSize * settings.lineHeight + 16}px`, transform: "translateY(-50%)" }}
        />

        {/* Área de rolagem */}
        <div
          ref={containerRef}
          data-testid="prompter-scroll"
          onScroll={updateHighlight}
          className="prompter-scroll flex-1 overflow-y-auto overscroll-contain"
          style={{
            transform: settings.flipVertical ? "scaleY(-1)" : undefined,
            opacity: bgOpacity,
            scrollbarWidth: "none",
          }}
        >
          <div
            className="mx-auto"
            style={{
              maxWidth: settings.columnWidth,
              paddingLeft: settings.sideMargin,
              paddingRight: settings.sideMargin,
              paddingTop: "45vh",
              paddingBottom: "55vh",
              transform: transformParts.join(" ") || undefined,
            }}
          >
            {paragraphs.length === 0 ? (
              <p
                className="text-center opacity-60"
                style={{ fontSize: settings.fontSize, color: settings.fontColor }}
              >
                Roteiro vazio.
              </p>
            ) : (
              paragraphs.map((para, i) => (
                <p
                  key={i}
                  ref={(el) => {
                    paraRefs.current[i] = el;
                  }}
                  className="whitespace-pre-wrap break-words transition-colors duration-300"
                  style={{
                    fontSize: settings.fontSize,
                    lineHeight: settings.lineHeight,
                    color: settings.fontColor,
                    textAlign: settings.textAlign,
                    marginBottom: settings.fontSize * 0.9,
                    opacity:
                      settings.highlightLine && i === activePara
                        ? 1 * textOpacity
                        : 0.55 * textOpacity,
                    textShadow:
                      settings.highlightLine && i === activePara
                        ? "0 0 24px rgba(225,29,72,0.35)"
                        : undefined,
                  }}
                >
                  {para}
                </p>
              ))
            )}
          </div>
        </div>

        {/* Barra de progresso */}
        <div className="relative z-30 h-1.5 w-full bg-zinc-800">
          <div
            className="h-full bg-red-600 transition-[width] duration-150"
            style={{ width: `${Math.round(progress * 100)}%` }}
            data-testid="progress-bar"
          />
        </div>

        {/* Controles */}
        {controls !== "none" && (
          <div
            className={`relative z-30 flex flex-col gap-3 border-t border-zinc-800 bg-zinc-950/95 px-4 py-3 backdrop-blur ${
              isOverlay ? "text-sm" : ""
            }`}
          >
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={toggle}
                data-testid="btn-play-pause"
                className="min-h-12 min-w-12 rounded-full bg-red-600 px-6 text-base font-bold text-white hover:bg-red-500 active:scale-95"
                aria-label={playing ? "Pausar" : "Iniciar"}
              >
                {playing ? "⏸ Pausar" : "▶ Iniciar"}
              </button>
              <button
                type="button"
                onClick={restart}
                data-testid="btn-restart"
                className="min-h-12 rounded-full bg-zinc-800 px-5 text-base font-semibold text-zinc-100 hover:bg-zinc-700 active:scale-95"
              >
                ↺ Reiniciar
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => changeWpm(-WPM_STEP)}
                  data-testid="btn-slower"
                  className="min-h-12 min-w-12 rounded-full bg-zinc-800 text-xl font-bold text-zinc-100 hover:bg-zinc-700 active:scale-95"
                  aria-label="Diminuir velocidade"
                >
                  −
                </button>
                <span className="min-w-24 text-center text-sm text-zinc-300">
                  <strong className="text-base text-white">{settings.wpm}</strong> ppm
                </span>
                <button
                  type="button"
                  onClick={() => changeWpm(WPM_STEP)}
                  data-testid="btn-faster"
                  className="min-h-12 min-w-12 rounded-full bg-zinc-800 text-xl font-bold text-zinc-100 hover:bg-zinc-700 active:scale-95"
                  aria-label="Aumentar velocidade"
                >
                  +
                </button>
              </div>
              {controls === "full" && (
                <>
                  <button
                    type="button"
                    onClick={() => setVoiceMode((v) => !v)}
                    className={`min-h-12 rounded-full px-4 text-sm font-semibold active:scale-95 ${
                      voiceMode
                        ? "bg-red-600 text-white"
                        : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                    }`}
                    data-testid="btn-voice"
                  >
                    🎙 Voz {voiceMode ? "ligada" : "desligada"}
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="min-h-12 rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700 active:scale-95"
                  >
                    {isFullscreen ? "⤢ Sair da tela cheia" : "⤢ Tela cheia"}
                  </button>
                  {onExit && (
                    <button
                      type="button"
                      onClick={onExit}
                      className="min-h-12 rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700 active:scale-95"
                    >
                      ✕ Sair
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-sm text-zinc-400">
              <span data-testid="progress-label">
                Progresso: {Math.round(progress * 100)}%
              </span>
              <span data-testid="elapsed-label">
                Decorrido: {formatDuration(elapsed)}
              </span>
              <span data-testid="estimated-label">
                Estimado: {formatDuration(totalSeconds)} ({words} palavras)
              </span>
              {finished && (
                <span className="font-semibold text-red-400">Fim do roteiro ✓</span>
              )}
            </div>

            {controls === "full" && (
              <div className="flex items-center gap-2">
                <label htmlFor="wpm-slider" className="text-xs text-zinc-400">
                  Velocidade
                </label>
                <input
                  id="wpm-slider"
                  type="range"
                  min={WPM_MIN}
                  max={WPM_MAX}
                  step={5}
                  value={settings.wpm}
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      wpm: Number(e.target.value),
                    })
                  }
                  className="h-2 flex-1 accent-red-600"
                  data-testid="wpm-slider"
                />
                <span className="w-16 text-right text-xs text-zinc-400">
                  {settings.wpm} ppm
                </span>
              </div>
            )}

            {voiceMode && (
              <VoiceFollow
                words={content}
                enabled={voiceMode}
                onMatch={handleVoiceMatch}
              />
            )}
          </div>
        )}
      </div>
    );
  }
);

export default Teleprompter;
