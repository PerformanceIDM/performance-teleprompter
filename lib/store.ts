import { getSupabaseBrowser, isSupabaseConfigured } from "./supabase/client";
import {
  LOCAL_QUEUE_KEY,
  LOCAL_SCRIPTS_KEY,
  SETTINGS_KEY,
  DEFAULT_SETTINGS,
  type PrompterSettings,
  type Script,
} from "./types";

export { isSupabaseConfigured };
export type { Script } from "./types";

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // armazenamento cheio ou indisponível: ignora silenciosamente
  }
}

/* ------------------------------------------------------------------ */
/* Autenticação                                                        */
/* ------------------------------------------------------------------ */

export async function getCurrentUserId(): Promise<string | null> {
  const supabase = getSupabaseBrowser();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function getCurrentUserEmail(): Promise<string | null> {
  const supabase = getSupabaseBrowser();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.email ?? null;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  const supabase = getSupabaseBrowser();
  if (supabase) await supabase.auth.signOut();
}

/* ------------------------------------------------------------------ */
/* Roteiros — armazenamento local                                      */
/* ------------------------------------------------------------------ */

function listLocalScripts(): Script[] {
  const list = readLocal<Script[]>(LOCAL_SCRIPTS_KEY, []);
  return [...list].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

function saveLocalScripts(list: Script[]): void {
  writeLocal(LOCAL_SCRIPTS_KEY, list);
}

/** Fila simples de operações feitas offline, para sincronizar depois. */
function enqueueSync(op: { type: "upsert" | "delete"; script?: Script; id?: string }): void {
  const queue = readLocal<Array<Record<string, unknown>>>(LOCAL_QUEUE_KEY, []);
  queue.push(op);
  writeLocal(LOCAL_QUEUE_KEY, queue);
}

export function pendingSyncCount(): number {
  return readLocal<unknown[]>(LOCAL_QUEUE_KEY, []).length;
}

/* ------------------------------------------------------------------ */
/* Roteiros — API unificada (Supabase quando possível, local se não)   */
/* ------------------------------------------------------------------ */

export async function listScripts(): Promise<Script[]> {
  const supabase = getSupabaseBrowser();
  const userId = await getCurrentUserId();
  if (supabase && userId) {
    try {
      const { data, error } = await supabase
        .from("scripts")
        .select("*")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false });
      if (!error && data) {
        // Espelha no localStorage para uso offline posterior.
        saveLocalScripts(data as Script[]);
        return data as Script[];
      }
    } catch {
      // cai para o fallback local
    }
  }
  return listLocalScripts();
}

export async function getScript(id: string): Promise<Script | null> {
  const supabase = getSupabaseBrowser();
  const userId = await getCurrentUserId();
  if (supabase && userId) {
    try {
      const { data, error } = await supabase
        .from("scripts")
        .select("*")
        .eq("id", id)
        .eq("user_id", userId)
        .single();
      if (!error && data) return data as Script;
    } catch {
      // fallback local
    }
  }
  return listLocalScripts().find((s) => s.id === id) ?? null;
}

export async function createScript(
  title = "Roteiro sem título",
  content = ""
): Promise<Script> {
  const script: Script = {
    id: uid(),
    user_id: null,
    title,
    content,
    created_at: nowIso(),
    updated_at: nowIso(),
    localOnly: true,
  };
  const supabase = getSupabaseBrowser();
  const userId = await getCurrentUserId();
  if (supabase && userId) {
    const remote: Script = { ...script, user_id: userId, localOnly: false };
    try {
      const { data, error } = await supabase
        .from("scripts")
        .insert(remote)
        .select()
        .single();
      if (!error && data) {
        const list = listLocalScripts();
        saveLocalScripts([data as Script, ...list]);
        return data as Script;
      }
    } catch {
      // salva local e enfileira para sincronizar depois
    }
    enqueueSync({ type: "upsert", script: remote });
  }
  const list = listLocalScripts();
  saveLocalScripts([script, ...list]);
  return script;
}

export async function updateScript(
  id: string,
  patch: Partial<Pick<Script, "title" | "content">>
): Promise<Script | null> {
  const existing = await getScript(id);
  if (!existing) return null;
  const updated: Script = { ...existing, ...patch, updated_at: nowIso() };

  const supabase = getSupabaseBrowser();
  const userId = await getCurrentUserId();
  if (supabase && userId && !existing.localOnly) {
    try {
      const { error } = await supabase
        .from("scripts")
        .update({ title: updated.title, content: updated.content, updated_at: updated.updated_at })
        .eq("id", id)
        .eq("user_id", userId);
      if (error) throw error;
    } catch {
      enqueueSync({ type: "upsert", script: updated });
    }
  } else if (supabase && userId && existing.localOnly) {
    // Roteiro criado localmente antes do login: tenta subir na primeira edição.
    try {
      const { error } = await supabase.from("scripts").insert({
        id: updated.id,
        user_id: userId,
        title: updated.title,
        content: updated.content,
        created_at: updated.created_at,
        updated_at: updated.updated_at,
      });
      if (!error) updated.localOnly = false;
      else enqueueSync({ type: "upsert", script: updated });
    } catch {
      enqueueSync({ type: "upsert", script: updated });
    }
  }

  const list = listLocalScripts().map((s) => (s.id === id ? updated : s));
  saveLocalScripts(list);
  return updated;
}

export async function deleteScript(id: string): Promise<void> {
  const supabase = getSupabaseBrowser();
  const userId = await getCurrentUserId();
  if (supabase && userId) {
    try {
      await supabase.from("scripts").delete().eq("id", id).eq("user_id", userId);
    } catch {
      enqueueSync({ type: "delete", id });
    }
  }
  saveLocalScripts(listLocalScripts().filter((s) => s.id !== id));
}

export async function duplicateScript(id: string): Promise<Script | null> {
  const original = await getScript(id);
  if (!original) return null;
  return createScript(`${original.title} (cópia)`, original.content);
}

/* ------------------------------------------------------------------ */
/* Configurações do teleprompter (persistidas localmente)              */
/* ------------------------------------------------------------------ */

export function loadSettings(): PrompterSettings {
  const stored = readLocal<Partial<PrompterSettings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(settings: PrompterSettings): void {
  writeLocal(SETTINGS_KEY, settings);
}
