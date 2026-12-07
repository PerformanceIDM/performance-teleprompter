"use client";

export const dynamic = "force-dynamic";


import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import ScriptEditor from "@/components/ScriptEditor";
import { getScript, type Script } from "@/lib/store";

export default function EditorPage() {
  const params = useParams();
  const id = String(params.id);
  const router = useRouter();
  const [script, setScript] = useState<Script | null>(null);
  const [notFound, setNotFound] = useState(false);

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

  if (notFound) {
    return (
      <div className="flex min-h-full flex-col bg-zinc-950">
        <Header />
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 px-4 py-10 text-center">
          <p className="text-xl font-bold text-white">Roteiro não encontrado</p>
          <p className="text-sm text-zinc-400">
            Ele pode ter sido excluído ou pertencer a outra conta.
          </p>
          <Link
            href="/"
            className="min-h-12 rounded-full bg-red-600 px-6 py-3 text-base font-bold text-white hover:bg-red-500"
          >
            ← Voltar aos roteiros
          </Link>
        </main>
      </div>
    );
  }

  if (!script) {
    return (
      <div className="flex min-h-full flex-col bg-zinc-950">
        <Header />
        <main className="flex flex-1 items-center justify-center">
          <p className="text-zinc-400">Carregando editor…</p>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-zinc-950">
      <Header />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-4 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-200 hover:bg-zinc-700"
          >
            ← Roteiros
          </button>
          <div className="ml-auto flex flex-wrap gap-2">
            <Link
              href={`/record/${script.id}`}
              className="inline-flex min-h-12 items-center rounded-full bg-zinc-800 px-5 text-sm font-bold text-zinc-100 hover:bg-zinc-700"
            >
              ● Gravar
            </Link>
            <Link
              href={`/prompter/${script.id}`}
              data-testid="btn-start-prompter"
              className="inline-flex min-h-12 items-center rounded-full bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-500"
            >
              ▶ Iniciar teleprompter
            </Link>
          </div>
        </div>
        <div className="min-h-[60vh] flex-1">
          <ScriptEditor script={script} onSaved={setScript} />
        </div>
        <p className="text-center text-xs text-zinc-500">
          Salvamento automático — não precisa clicar em salvar. Atalhos no
          teleprompter: Espaço (pausar/continuar), ↑ ↓ (velocidade), R
          (reiniciar), Esc (sair).
        </p>
      </main>
    </div>
  );
}
