"use client";

export const dynamic = "force-dynamic";


import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Recorder from "@/components/Recorder";
import Teleprompter, { type TeleprompterHandle } from "@/components/Teleprompter";
import { getScript, loadSettings, saveSettings, type Script } from "@/lib/store";
import type { PrompterSettings } from "@/lib/types";

export default function RecordPage() {
  const params = useParams();
  const id = String(params.id);
  const router = useRouter();
  const prompterRef = useRef<TeleprompterHandle>(null);
  const [script, setScript] = useState<Script | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [settings, setSettings] = useState<PrompterSettings>(() => loadSettings());
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getScript(id).then((s) => {
      if (cancelled) return;
      if (s) setScript(s);
      else setNotFound(true);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Sincroniza o estado do botão com o teleprompter.
  useEffect(() => {
    const t = window.setInterval(() => {
      setPlaying(prompterRef.current?.isPlaying() ?? false);
    }, 300);
    return () => window.clearInterval(t);
  }, []);

  const handleSettingsChange = (next: PrompterSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  if (notFound) {
    return (
      <div className="flex h-dvh items-center justify-center bg-black p-6 text-center">
        <div>
          <p className="text-xl font-bold text-white">Roteiro não encontrado</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-red-600 px-6 py-3 font-bold text-white">
            ← Voltar
          </Link>
        </div>
      </div>
    );
  }

  if (!script) {
    return (
      <div className="flex h-dvh items-center justify-center bg-black">
        <p className="text-zinc-400">Preparando gravação…</p>
      </div>
    );
  }

  const overlaySettings: PrompterSettings = {
    ...settings,
    // No modo gravação o texto flutua sobre a câmera: fundo transparente
    // para a imagem aparecer atrás do texto. A opacidade do fundo fica em
    // 100% porque ela é aplicada ao contêiner de rolagem — se fosse menor,
    // o texto também ficaria transparente.
    backgroundColor: "transparent",
    backgroundOpacity: 100,
    fontSize: Math.min(settings.fontSize, 34),
    guideY: 22,
  };

  return (
    <div className="h-dvh w-full overflow-hidden bg-black">
      <Recorder
        topBar={
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.push(`/editor/${id}`)}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-black/50 px-4 text-sm font-semibold text-zinc-200 backdrop-blur hover:bg-black/70"
            >
              ← Editar
            </button>
            <h1 className="min-w-0 flex-1 truncate text-base font-bold text-white drop-shadow sm:text-lg">
              Gravando: {script.title || "Roteiro sem título"}
            </h1>
            <Link
              href={`/prompter/${id}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-black/50 px-4 text-sm font-semibold text-zinc-200 backdrop-blur hover:bg-black/70"
            >
              Só teleprompter
            </Link>
          </div>
        }
        overlay={
          <Teleprompter
            ref={prompterRef}
            content={script.content}
            settings={overlaySettings}
            onSettingsChange={handleSettingsChange}
            controls="none"
          />
        }
        controls={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => prompterRef.current?.toggle()}
              data-testid="btn-record-play-pause"
              className="min-h-14 min-w-14 rounded-full bg-red-600 px-7 text-base font-bold text-white hover:bg-red-500 active:scale-95"
            >
              {playing ? "⏸ Pausar texto" : "▶ Iniciar texto"}
            </button>
            <button
              type="button"
              onClick={() => prompterRef.current?.speedDown()}
              className="min-h-14 min-w-14 rounded-full bg-zinc-800/90 text-xl font-bold text-zinc-100 hover:bg-zinc-700 active:scale-95"
              aria-label="Diminuir velocidade"
            >
              −
            </button>
            <span className="min-w-20 text-center text-sm text-zinc-300">
              <strong className="text-base text-white">{settings.wpm}</strong> ppm
            </span>
            <button
              type="button"
              onClick={() => prompterRef.current?.speedUp()}
              className="min-h-14 min-w-14 rounded-full bg-zinc-800/90 text-xl font-bold text-zinc-100 hover:bg-zinc-700 active:scale-95"
              aria-label="Aumentar velocidade"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => prompterRef.current?.restart()}
              className="min-h-14 rounded-full bg-zinc-800/90 px-5 text-base font-semibold text-zinc-100 hover:bg-zinc-700 active:scale-95"
            >
              ↺ Reiniciar
            </button>
          </div>
        }
      />
    </div>
  );
}
