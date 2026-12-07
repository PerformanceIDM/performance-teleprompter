"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { updateScript, type Script } from "@/lib/store";
import { estimatedSeconds, formatDuration, wordCount } from "@/lib/types";

type SaveState = "saved" | "saving" | "error";

interface ScriptEditorProps {
  script: Script;
  onSaved?: (script: Script) => void;
}

/**
 * Editor de roteiro com salvamento automático (debounce de 800 ms).
 */
export default function ScriptEditor({ script, onSaved }: ScriptEditorProps) {
  const [title, setTitle] = useState(script.title);
  const [content, setContent] = useState(script.content);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestRef = useRef({ title, content });
  const idRef = useRef(script.id);
  // Refs sincronizados em efeito, nunca durante a renderização.
  useEffect(() => {
    latestRef.current = { title, content };
    idRef.current = script.id;
  }, [title, content, script.id]);

  const doSave = useCallback(async () => {
    const { title: t, content: c } = latestRef.current;
    setSaveState("saving");
    try {
      const updated = await updateScript(idRef.current, { title: t, content: c });
      if (updated) {
        setSaveState("saved");
        setSavedAt(
          new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
        );
        onSaved?.(updated);
      }
    } catch {
      setSaveState("error");
    }
  }, [onSaved]);

  const scheduleSave = useCallback(() => {
    dirtyRef.current = true;
    setSaveState("saving");
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      dirtyRef.current = false;
      void doSave();
    }, 800);
  }, [doSave]);

  // Salva ao sair da página caso haja alteração pendente.
  useEffect(() => {
    const onUnload = () => {
      if (dirtyRef.current) void doSave();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [doSave]);

  const words = wordCount(content);

  return (
    <div className="flex h-full flex-col gap-3" data-testid="script-editor">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            scheduleSave();
          }}
          placeholder="Título do roteiro"
          aria-label="Título do roteiro"
          data-testid="script-title"
          className="min-h-12 min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-lg font-bold text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none"
        />
        <span
          className={`text-sm ${
            saveState === "error" ? "text-red-400" : "text-zinc-400"
          }`}
          data-testid="save-status"
          role="status"
        >
          {saveState === "saving"
            ? "Salvando…"
            : saveState === "error"
              ? "Erro ao salvar — tentando de novo…"
              : savedAt
                ? `Salvo às ${savedAt}`
                : "Salvo"}
        </span>
      </div>

      <textarea
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          scheduleSave();
        }}
        placeholder="Escreva ou cole seu roteiro aqui…&#10;&#10;Separe os parágrafos com uma linha em branco."
        aria-label="Texto do roteiro"
        data-testid="script-content"
        className="min-h-0 flex-1 resize-none rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-base leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-red-600 focus:outline-none sm:p-5 sm:text-lg"
      />

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-400">
        <span data-testid="word-count">{words} palavras</span>
        <span>
          Tempo estimado de leitura: {formatDuration(estimatedSeconds(content, 140))} (a 140 ppm)
        </span>
        <span>{content.length} caracteres</span>
      </div>
    </div>
  );
}
