"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Header from "@/components/Header";
import {
  createScript,
  deleteScript,
  duplicateScript,
  listScripts,
  pendingSyncCount,
  type Script,
} from "@/lib/store";
import { formatDateTime, wordCount } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const [scripts, setScripts] = useState<Script[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const list = await listScripts();
    setScripts(list);
    setPending(pendingSyncCount());
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // setState dentro do callback da promise: acontece após o efeito,
    // não como parte síncrona dele.
    listScripts().then((list) => {
      if (cancelled) return;
      setScripts(list);
      setPending(pendingSyncCount());
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleNew = async () => {
    const script = await createScript("Roteiro sem título", "");
    router.push(`/editor/${script.id}`);
  };

  const handleDelete = async (id: string) => {
    await deleteScript(id);
    setConfirmDelete(null);
    void refresh();
  };

  const filtered = scripts.filter(
    (s) =>
      s.title.toLowerCase().includes(query.toLowerCase()) ||
      s.content.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="flex min-h-full flex-col bg-zinc-950">
      <Header />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">Meus roteiros</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Escreva, leia no teleprompter e grave — tudo em um só lugar.
            </p>
          </div>
          <button
            type="button"
            onClick={handleNew}
            data-testid="btn-new-script"
            className="min-h-12 rounded-full bg-red-600 px-6 text-base font-bold text-white hover:bg-red-500 active:scale-95"
          >
            ＋ Novo roteiro
          </button>
        </div>

        {pending > 0 && (
          <p className="rounded-xl border border-amber-600/50 bg-amber-950/50 px-4 py-2 text-sm text-amber-200">
            {pending} {pending === 1 ? "alteração" : "alterações"} aguardando sincronização
            com o Supabase.
          </p>
        )}

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Pesquisar roteiros…"
          aria-label="Pesquisar roteiros"
          data-testid="search-scripts"
          className="min-h-12 w-full rounded-full border border-zinc-800 bg-zinc-900 px-5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-red-600 focus:outline-none"
        />

        {loading ? (
          <p className="py-10 text-center text-zinc-400">Carregando roteiros…</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/50 px-6 py-12 text-center">
            {scripts.length === 0 ? (
              <>
                <p className="text-lg font-semibold text-white">Nenhum roteiro ainda</p>
                <p className="mt-2 text-sm text-zinc-400">
                  Toque em “Novo roteiro”, escreva ou cole seu texto e inicie o teleprompter.
                </p>
                <button
                  type="button"
                  onClick={handleNew}
                  className="mt-5 min-h-12 rounded-full bg-red-600 px-6 text-base font-bold text-white hover:bg-red-500"
                >
                  ＋ Criar meu primeiro roteiro
                </button>
              </>
            ) : (
              <p className="text-zinc-400">Nenhum roteiro encontrado para “{query}”.</p>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-3" data-testid="script-list">
            {filtered.map((script) => (
              <li
                key={script.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5"
                data-testid="script-item"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/editor/${script.id}`}
                      className="block truncate text-lg font-bold text-white hover:text-red-400"
                    >
                      {script.title || "Roteiro sem título"}
                    </Link>
                    <p className="mt-1 line-clamp-2 text-sm text-zinc-400">
                      {script.content.trim()
                        ? script.content.trim().slice(0, 160)
                        : "Roteiro vazio — toque em Editar para escrever."}
                    </p>
                    <p className="mt-2 text-xs text-zinc-500">
                      Editado em {formatDateTime(script.updated_at)} ·{" "}
                      {wordCount(script.content)} palavras
                      {script.localOnly ? " · somente neste dispositivo" : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/prompter/${script.id}`}
                      data-testid={`btn-read-${script.id}`}
                      className="inline-flex min-h-11 items-center rounded-full bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-500"
                    >
                      ▶ Ler
                    </Link>
                    <Link
                      href={`/record/${script.id}`}
                      className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
                    >
                      ● Gravar
                    </Link>
                    <Link
                      href={`/editor/${script.id}`}
                      className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
                    >
                      Editar
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        void duplicateScript(script.id).then(() => refresh());
                      }}
                      className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
                      aria-label={`Duplicar ${script.title}`}
                    >
                      ⧉
                    </button>
                    {confirmDelete === script.id ? (
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(script.id)}
                          className="inline-flex min-h-11 items-center rounded-full bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-600"
                          data-testid="btn-confirm-delete"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-3 text-sm text-zinc-200"
                        >
                          ✕
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(script.id)}
                        className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-400 hover:bg-zinc-700 hover:text-red-400"
                        aria-label={`Excluir ${script.title}`}
                      >
                        🗑
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <footer className="px-4 pb-6 text-center text-xs text-zinc-600">
        Performance Teleprompter — seus vídeos ficam no seu dispositivo; nada é enviado
        ao servidor.
      </footer>
    </div>
  );
}
