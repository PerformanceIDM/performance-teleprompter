export interface Script {
  id: string;
  user_id: string | null;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
  /** true quando o roteiro existe apenas no dispositivo (sem Supabase) */
  localOnly?: boolean;
}

export interface PrompterSettings {
  /** palavras por minuto (60–300) */
  wpm: number;
  fontSize: number; // px
  fontColor: string;
  backgroundColor: string;
  lineHeight: number; // multiplicador
  columnWidth: number; // px (máx)
  textAlign: "left" | "center";
  sideMargin: number; // px
  /** posição vertical da guia de leitura, 0–100 (% da altura) */
  guideY: number;
  backgroundOpacity: number; // 0–100
  mirror: boolean;
  flipVertical: boolean;
  highlightLine: boolean;
  /** transparência do texto no modo gravação (0–100) */
  textOpacity: number;
}

export const DEFAULT_SETTINGS: PrompterSettings = {
  wpm: 140,
  fontSize: 44,
  fontColor: "#ffffff",
  backgroundColor: "#000000",
  lineHeight: 1.5,
  columnWidth: 900,
  textAlign: "center",
  sideMargin: 32,
  guideY: 38,
  backgroundOpacity: 100,
  mirror: false,
  flipVertical: false,
  highlightLine: true,
  textOpacity: 100,
};

export const SETTINGS_KEY = "pt-prompter-settings-v1";
export const LOCAL_SCRIPTS_KEY = "pt-scripts-v1";
export const LOCAL_QUEUE_KEY = "pt-sync-queue-v1";

export function wordCount(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return text.trim() === "" ? 0 : words.length;
}

export function estimatedSeconds(text: string, wpm: number): number {
  const words = wordCount(text);
  if (words === 0 || wpm <= 0) return 0;
  return Math.round((words / wpm) * 60);
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

/** Normaliza texto para comparação de fala: minúsculas, sem acentos/pontuação. */
export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}
