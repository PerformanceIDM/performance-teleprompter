"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getCurrentUserEmail, isSupabaseConfigured, signOut } from "@/lib/store";

export default function Header() {
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const [configured] = useState(() => isSupabaseConfigured());

  useEffect(() => {
    void getCurrentUserEmail().then(setEmail);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-lg font-black text-white">
            P
          </span>
          <span className="text-base font-bold tracking-tight text-white sm:text-lg">
            <span className="hidden min-[430px]:inline">Performance </span>
            <span className="text-red-500">Teleprompter</span>
          </span>
        </Link>
        <nav className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            className={`hidden rounded-full px-3 py-2 text-sm font-semibold sm:block ${
              pathname === "/" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            Roteiros
          </Link>
          <Link
            href="/settings"
            className={`rounded-full px-3 py-2 text-sm font-semibold ${
              pathname === "/settings" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            Ajustes
          </Link>
          {email ? (
            <button
              type="button"
              onClick={() => {
                void signOut().then(() => window.location.reload());
              }}
              className="rounded-full bg-zinc-800 px-3 py-2 text-sm font-semibold text-zinc-200 hover:bg-zinc-700"
              title={email}
            >
              Sair
            </button>
          ) : (
            <Link
              href="/login"
              className="rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-500"
            >
              {configured ? "Entrar" : "Entrar"}
            </Link>
          )}
        </nav>
      </div>
      {!configured && (
        <div className="border-t border-zinc-800/80 bg-zinc-900/80 px-4 py-1.5 text-center text-xs text-zinc-400">
          Modo local — configure o Supabase para sincronizar seus roteiros entre dispositivos.{" "}
          <Link href="/settings" className="font-semibold text-red-400 underline">
            Como configurar
          </Link>
        </div>
      )}
    </header>
  );
}
