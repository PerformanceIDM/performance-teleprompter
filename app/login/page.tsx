"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Header from "@/components/Header";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase/client";

type Mode = "login" | "signup" | "reset";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/");
      } else if (mode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage(
          "Conta criada! Verifique seu e-mail para confirmar o cadastro (se a confirmação estiver ativada no Supabase)."
        );
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/login`,
        });
        if (error) throw error;
        setMessage("Enviamos um link de recuperação para o seu e-mail.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col bg-zinc-950">
      <Header />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-white">
            {mode === "login" && "Entrar"}
            {mode === "signup" && "Criar conta"}
            {mode === "reset" && "Recuperar senha"}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {configured
              ? "Sua conta sincroniza os roteiros entre computador e celular."
              : "O Supabase ainda não está configurado neste ambiente."}
          </p>

          {!configured && (
            <div className="mt-5 rounded-xl border border-amber-600/50 bg-amber-950/50 px-4 py-3 text-sm text-amber-200">
              <p className="font-semibold">Modo local ativo</p>
              <p className="mt-1">
                Sem login por enquanto: seus roteiros ficam salvos apenas neste
                dispositivo. Para sincronizar entre dispositivos, configure o
                Supabase (veja o passo a passo em{" "}
                <Link href="/settings" className="font-semibold underline">
                  Ajustes
                </Link>
                ).
              </p>
              <Link
                href="/"
                className="mt-3 inline-flex min-h-11 items-center rounded-full bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-500"
              >
                Continuar sem conta →
              </Link>
            </div>
          )}

          {configured && (
            <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
              <label className="block">
                <span className="text-sm font-semibold text-zinc-300">E-mail</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  autoComplete="email"
                  data-testid="login-email"
                  className="mt-1 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none"
                />
              </label>
              {mode !== "reset" && (
                <label className="block">
                  <span className="text-sm font-semibold text-zinc-300">Senha</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 6 caracteres"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    data-testid="login-password"
                    className="mt-1 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none"
                  />
                </label>
              )}
              {error && (
                <p className="rounded-xl border border-red-600/50 bg-red-950/60 px-4 py-2 text-sm text-red-200" data-testid="login-error">
                  {error}
                </p>
              )}
              {message && (
                <p className="rounded-xl border border-emerald-600/50 bg-emerald-950/60 px-4 py-2 text-sm text-emerald-200">
                  {message}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                data-testid="login-submit"
                className="min-h-12 rounded-full bg-red-600 text-base font-bold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {busy
                  ? "Aguarde…"
                  : mode === "login"
                    ? "Entrar"
                    : mode === "signup"
                      ? "Criar conta"
                      : "Enviar link de recuperação"}
              </button>
            </form>
          )}

          {configured && (
            <div className="mt-5 flex flex-col gap-2 text-center text-sm">
              {mode === "login" && (
                <>
                  <button type="button" onClick={() => setMode("signup")} className="text-red-400 hover:underline">
                    Não tenho conta — criar uma
                  </button>
                  <button type="button" onClick={() => setMode("reset")} className="text-zinc-400 hover:underline">
                    Esqueci minha senha
                  </button>
                </>
              )}
              {mode !== "login" && (
                <button type="button" onClick={() => setMode("login")} className="text-red-400 hover:underline">
                  ← Voltar para o login
                </button>
              )}
              <Link href="/" className="text-zinc-400 hover:underline">
                Continuar sem entrar (modo local)
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
