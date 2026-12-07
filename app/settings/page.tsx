"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import SettingsPanel from "@/components/SettingsPanel";
import {
  getCurrentUserEmail,
  isSupabaseConfigured,
  loadSettings,
  pendingSyncCount,
  saveSettings,
} from "@/lib/store";
import type { PrompterSettings } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<PrompterSettings>(() => loadSettings());
  const [email, setEmail] = useState<string | null>(null);
  const [configured] = useState(() => isSupabaseConfigured());
  const [pending, setPending] = useState(0);

  useEffect(() => {
    // setState dentro do callback da promise: acontece após o efeito.
    void getCurrentUserEmail().then((mail) => {
      setEmail(mail);
      setPending(pendingSyncCount());
    });
  }, []);

  const handleChange = (next: PrompterSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  return (
    <div className="flex min-h-full flex-col bg-zinc-950">
      <Header />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-6">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Ajustes</h1>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <h2 className="text-lg font-bold text-white">Conta</h2>
          {email ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-sm text-zinc-300">
                Conectado como <strong className="text-white">{email}</strong>
              </p>
              {pending > 0 && (
                <p className="text-sm text-amber-300">
                  {pending} {pending === 1 ? "alteração" : "alterações"} aguardando sincronização.
                </p>
              )}
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-full bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
              >
                Trocar de conta / sair
              </Link>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-sm text-zinc-400">
                {configured
                  ? "Você não está conectado. Entre para sincronizar seus roteiros entre dispositivos."
                  : "Modo local: seus roteiros ficam apenas neste dispositivo."}
              </p>
              <Link
                href="/login"
                className="mt-3 inline-flex min-h-11 items-center rounded-full bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-500"
              >
                {configured ? "Entrar / criar conta" : "Entrar (requer Supabase)"}
              </Link>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <h2 className="text-lg font-bold text-white">Preferências do teleprompter</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Estes ajustes ficam salvos neste dispositivo e valem para todos os roteiros.
          </p>
          <div className="mt-4">
            <SettingsPanel settings={settings} onChange={handleChange} />
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <h2 className="text-lg font-bold text-white">Sincronização com Supabase</h2>
          {configured ? (
            <p className="mt-2 text-sm text-emerald-300">
              ✓ Supabase configurado. Seus roteiros sincronizam quando você está
              conectado.
            </p>
          ) : (
            <div className="mt-2 text-sm leading-relaxed text-zinc-300">
              <p>
                Para sincronizar roteiros entre computador e celular, crie um projeto
                gratuito no Supabase e configure as variáveis de ambiente:
              </p>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-zinc-400">
                <li>
                  Crie um projeto em <strong className="text-zinc-200">supabase.com</strong>{" "}
                  (plano gratuito).
                </li>
                <li>
                  No painel do Supabase, abra o <strong className="text-zinc-200">SQL Editor</strong> e
                  execute o conteúdo do arquivo{" "}
                  <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">supabase/schema.sql</code>{" "}
                  deste repositório (cria a tabela <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">scripts</code> com RLS).
                </li>
                <li>
                  Em <strong className="text-zinc-200">Project Settings → API</strong>, copie a{" "}
                  <em>Project URL</em> e a chave <em>anon public</em>.
                </li>
                <li>
                  Na Vercel (ou no arquivo <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">.env.local</code> em
                  desenvolvimento), defina:
                  <pre className="mt-2 overflow-x-auto rounded-xl bg-zinc-950 p-3 text-xs text-zinc-300">
{`NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon`}
                  </pre>
                </li>
                <li>
                  Em <strong className="text-zinc-200">Authentication → URL Configuration</strong>,
                  adicione a URL do app em produção como <em>Site URL</em> e em{" "}
                  <em>Redirect URLs</em>.
                </li>
              </ol>
              <p className="mt-3 text-zinc-400">
                O passo a passo completo está no{" "}
                <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-100">README.md</code> do
                projeto.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <h2 className="text-lg font-bold text-white">Atalhos de teclado</h2>
          <ul className="mt-2 space-y-1 text-sm text-zinc-400">
            <li><kbd className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-100">Espaço</kbd> — iniciar / pausar</li>
            <li><kbd className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-100">↑</kbd> / <kbd className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-100">↓</kbd> — aumentar / diminuir velocidade</li>
            <li><kbd className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-100">R</kbd> — reiniciar</li>
            <li><kbd className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-100">Esc</kbd> — sair do teleprompter</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
