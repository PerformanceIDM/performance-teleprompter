"use client";

export const dynamic = "force-dynamic";


import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import SettingsPanel from "@/components/SettingsPanel";
import Teleprompter from "@/components/Teleprompter";
import { getScript, loadSettings, saveSettings, type Script } from "@/lib/store";
import type { PrompterSettings } from "@/lib/types";

export default function PrompterPage() {
  const params = useParams();
  const id = String(params.id);
  const router = useRouter();
  const [script, setScript] = useState<Script | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [settings, setSettings] = useState<PrompterSettings>(() => loadSettings());
  const [showSettings, setShowSettings] = useState(false);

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

  const handleSettingsChange = (next: PrompterSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const exit = () => router.push(`/editor/${id}`);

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
        <p className="text-zinc-400">Carregando teleprompter…</p>
      </div>
    );
  }

  return (
    <div className="relative flex h-dvh flex-col bg-black">
      <div className="min-h-0 flex-1">
        <Teleprompter
          content={script.content}
          settings={settings}
          onSettingsChange={handleSettingsChange}
          onExit={exit}
          controls="full"
        />
      </div>

      {/* Botão de ajustes flutuante */}
      <button
        type="button"
        onClick={() => setShowSettings((v) => !v)}
        className="absolute right-4 top-4 z-40 min-h-11 rounded-full bg-zinc-900/90 px-4 text-sm font-semibold text-zinc-100 shadow-lg ring-1 ring-zinc-700 backdrop-blur hover:bg-zinc-800"
        data-testid="btn-toggle-settings"
      >
        ⚙ Ajustes
      </button>

      {/* Painel de ajustes */}
      {showSettings && (
        <aside className="absolute bottom-0 right-0 top-0 z-50 w-full max-w-md overflow-y-auto border-l border-zinc-800 bg-zinc-950/97 p-5 shadow-2xl backdrop-blur">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Ajustes do teleprompter</h2>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="min-h-11 min-w-11 rounded-full bg-zinc-800 text-lg text-zinc-200 hover:bg-zinc-700"
              aria-label="Fechar ajustes"
            >
              ✕
            </button>
          </div>
          <SettingsPanel settings={settings} onChange={handleSettingsChange} />
          <div className="mt-5 flex gap-2">
            <Link
              href={`/record/${script.id}`}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-red-600 px-4 text-sm font-bold text-white hover:bg-red-500"
            >
              ● Gravar com câmera
            </Link>
            <Link
              href={`/editor/${script.id}`}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
            >
              Editar roteiro
            </Link>
          </div>
        </aside>
      )}
    </div>
  );
}
