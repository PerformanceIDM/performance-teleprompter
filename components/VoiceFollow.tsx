"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeWords } from "@/lib/types";

/* Tipos mínimos para a Web Speech API (não está no lib.dom de todos os TS). */
interface SpeechRecognitionResultItem {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionResultItem;
  length: number;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function isVoiceSupported(): boolean {
  return getRecognitionCtor() !== null;
}

interface VoiceFollowProps {
  /** Texto completo do roteiro. */
  words: string;
  enabled: boolean;
  /** Chamado com o índice da palavra do roteiro onde a leitura está. */
  onMatch: (wordIndex: number) => void;
}

/**
 * Acompanhamento por voz (experimental).
 * Reconhece a fala com a Web Speech API do navegador e casa as palavras
 * ouvidas com o roteiro usando uma janela deslizante — tolera pausas e
 * pequenas diferenças de pronúncia. Nada é enviado a servidores: o
 * reconhecimento é feito pelo próprio navegador/dispositivo.
 */
export default function VoiceFollow({ words, enabled, onMatch }: VoiceFollowProps) {
  // Suporte detectado na inicialização (valor puro, sem efeito).
  const [status, setStatus] = useState<"idle" | "listening" | "error" | "unsupported">(() =>
    getRecognitionCtor() ? "idle" : "unsupported"
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [lastHeard, setLastHeard] = useState("");
  const scriptWordsRef = useRef<string[]>([]);
  const lastIndexRef = useRef(0);
  const onMatchRef = useRef(onMatch);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldListenRef = useRef(false);

  // Refs sincronizados em efeito, nunca durante a renderização.
  useEffect(() => {
    onMatchRef.current = onMatch;
  }, [onMatch]);

  useEffect(() => {
    scriptWordsRef.current = normalizeWords(words);
    lastIndexRef.current = 0;
  }, [words]);

  useEffect(() => {
    shouldListenRef.current = enabled;
    if (!enabled) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      return;
    }

    const Ctor = getRecognitionCtor();
    if (!Ctor) return; // status já é "unsupported" (definido na inicialização)

    let rec: SpeechRecognitionLike;
    try {
      rec = new Ctor();
    } catch {
      // Caminho de erro da inscrição no sistema externo (SpeechRecognition):
      // o efeito existe justamente para sincronizar com essa API do navegador.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus("unsupported");
      return;
    }
    recognitionRef.current = rec;
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event) => {
      // Usa apenas o resultado mais recente.
      const last = event.results[event.results.length - 1];
      if (!last) return;
      const transcript = last[0]?.transcript ?? "";
      if (!transcript.trim()) return;
      setLastHeard(transcript);
      const heard = normalizeWords(transcript);
      if (heard.length === 0) return;

      const script = scriptWordsRef.current;
      if (script.length === 0) return;
      // Janela deslizante: um pouco antes da última posição até 150 palavras à frente.
      const start = Math.max(0, lastIndexRef.current - 10);
      const end = Math.min(script.length - 1, lastIndexRef.current + 150);
      const tail = heard.slice(-8); // últimas palavras ouvidas
      let bestPos = -1;
      let bestScore = 0;
      for (let p = start; p <= end; p++) {
        let score = 0;
        for (let k = 0; k < tail.length && p + k < script.length; k++) {
          if (script[p + k] === tail[k]) score++;
          else break;
        }
        if (score > bestScore) {
          bestScore = score;
          bestPos = p;
        }
      }
      // Exige ao menos 2 palavras em sequência para evitar saltos falsos.
      if (bestPos >= 0 && bestScore >= 2) {
        lastIndexRef.current = bestPos + bestScore;
        onMatchRef.current(bestPos);
      }
    };

    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setStatus("error");
        setErrorMsg("Permissão de microfone negada. Libere o microfone nas configurações do navegador.");
      } else if (e.error === "no-speech") {
        // Silêncio: ignora, o reconhecimento continua.
      } else if (e.error === "network") {
        setStatus("error");
        setErrorMsg("O reconhecimento de voz precisa de internet neste navegador (serviço do navegador).");
      }
    };

    rec.onend = () => {
      // Alguns navegadores encerram sozinhos: reinicia enquanto o modo estiver ligado.
      if (shouldListenRef.current && status !== "error") {
        try {
          rec.start();
        } catch {
          /* já iniciado */
        }
      }
    };

    try {
      rec.start();
      setStatus("listening");
    } catch {
      setStatus("error");
      setErrorMsg("Não foi possível iniciar o reconhecimento de voz.");
    }

    return () => {
      shouldListenRef.current = false;
      try {
        rec.abort();
      } catch {
        /* ignora */
      }
      recognitionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  if (status === "unsupported") {
    return (
      <div className="rounded-xl border border-amber-600/50 bg-amber-950/60 px-4 py-3 text-sm text-amber-200" data-testid="voice-unsupported">
        ⚠ Reconhecimento de voz não suportado neste navegador — use a rolagem
        automática. (Funciona no Chrome para Android e no Chrome/Edge no
        computador; o Safari tem suporte limitado.)
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="rounded-xl border border-red-600/50 bg-red-950/60 px-4 py-3 text-sm text-red-200" data-testid="voice-error">
        ⚠ Voz indisponível: {errorMsg} A rolagem automática continua funcionando.
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm text-zinc-300" data-testid="voice-status">
      <span className="relative flex h-3 w-3">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
        <span className="relative inline-flex h-3 w-3 rounded-full bg-red-600" />
      </span>
      <span>
        {status === "listening"
          ? "Ouvindo… leia o roteiro e o texto vai acompanhar sua voz."
          : "Ativando microfone…"}
      </span>
      {lastHeard && (
        <span className="truncate text-zinc-500">“{lastHeard}”</span>
      )}
    </div>
  );
}
