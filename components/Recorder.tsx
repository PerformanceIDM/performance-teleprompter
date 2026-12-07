"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatDuration } from "@/lib/types";

const MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
];

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const type of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      /* ignora */
    }
  }
  return "";
}

function mimeExtension(mime: string): string {
  if (mime.includes("mp4")) return "mp4";
  return "webm";
}

interface RecorderProps {
  /** Conteúdo sobreposto ao preview (ex.: o teleprompter). */
  overlay?: ReactNode;
  /** Controles externos (ex.: botões grandes do teleprompter). */
  controls?: ReactNode;
  /** Barra superior flutuante (ex.: voltar / título). */
  topBar?: ReactNode;
}

export default function Recorder({ overlay, controls, topBar }: RecorderProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoName, setVideoName] = useState("");
  const [dockVisible, setDockVisible] = useState(true);
  const [dockHeight, setDockHeight] = useState(176);
  const dockRef = useRef<HTMLDivElement>(null);
  const [supported] = useState(
    () =>
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia)
  );
  const [mimeType, setMimeType] = useState(() => pickMimeType());

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = useCallback(async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      return;
    }
    try {
      // Para a câmera anterior antes de trocar.
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraOn(true);
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === "videoinput"));
      } catch {
        /* ignora */
      }
    } catch (err) {
      const e = err as DOMException;
      if (e?.name === "NotAllowedError") {
        setCameraError(
          "Permissão de câmera negada. Toque no ícone de cadeado na barra de endereços, libere câmera e microfone e tente novamente."
        );
      } else if (e?.name === "NotFoundError") {
        setCameraError("Nenhuma câmera foi encontrada neste dispositivo.");
      } else {
        setCameraError(`Não foi possível acessar a câmera (${e?.name ?? "erro desconhecido"}).`);
      }
      setCameraOn(false);
    }
  }, [deviceId, facingMode]);

  // Liga a câmera automaticamente ao abrir a tela (e ao trocar de câmera).
  // O setTimeout separa o início da câmera da execução síncrona do efeito.
  useEffect(() => {
    const t = window.setTimeout(() => {
      void startCamera();
    }, 0);
    return () => window.clearTimeout(t);
  }, [startCamera]);

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || recording) return;
    if (typeof MediaRecorder === "undefined") {
      setCameraError("Gravação de vídeo não é suportada neste navegador.");
      return;
    }
    try {
      chunksRef.current = [];
      const mime = pickMimeType();
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      setMimeType(recorder.mimeType || mime);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "video/webm",
        });
        const url = URL.createObjectURL(blob);
        setVideoUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return url;
        });
        const ext = mimeExtension(recorder.mimeType || "video/webm");
        setVideoName(`performance-teleprompter-${new Date().toISOString().replace(/[:.]/g, "-")}.${ext}`);
      };
      recorder.start(500);
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setCameraError("Não foi possível iniciar a gravação neste navegador.");
    }
  }, [recording]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    setRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  // Mede a altura real do dock (que varia conforme a quebra de linha dos
  // botões em cada largura de tela) e reserva exatamente esse espaço para
  // ele, para o texto do teleprompter nunca passar por baixo dos botões.
  useEffect(() => {
    if (!dockVisible) return;
    const el = dockRef.current;
    if (!el) return;
    const measure = () => setDockHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dockVisible]);

  if (!supported) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
          <p className="text-lg font-semibold text-white">Câmera não suportada</p>
          <p className="mt-2 text-sm text-zinc-400">
            Este navegador não permite acesso à câmera (getUserMedia). Use o
            Chrome, Edge ou Safari atualizado — e, de preferência, acesse por
            HTTPS. O teleprompter continua funcionando normalmente sem a câmera.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-black"
      data-testid="recorder"
    >
      {/* Câmera em tela cheia */}
      <video
        ref={videoRef}
        playsInline
        muted
        className="absolute inset-0 h-full w-full object-cover"
        style={{ transform: facingMode === "user" ? "scaleX(-1)" : undefined }}
        data-testid="camera-preview"
      />
      {!cameraOn && !cameraError && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-950">
          <p className="text-sm text-zinc-400">Ativando câmera…</p>
        </div>
      )}
      {cameraError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-zinc-950 p-6">
          <div className="max-w-md text-center">
            <p className="text-base font-semibold text-white">Câmera indisponível</p>
            <p className="mt-2 text-sm text-zinc-400">{cameraError}</p>
            <button
              type="button"
              onClick={startCamera}
              className="mt-4 min-h-12 rounded-full bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-500"
              data-testid="btn-retry-camera"
            >
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      {/* Sombra suave atrás do texto para ele continuar legível sobre a
          câmera clara. É só um efeito na tela: a gravação registra apenas
          o stream da câmera, então nada disso entra no vídeo final. */}
      {overlay && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-2/5 bg-gradient-to-b from-black/70 via-black/35 to-transparent"
        />
      )}

      {/* Teleprompter sobreposto — ocupa a tela toda quando o dock está oculto.
          Quando o dock está visível, termina exatamente onde ele começa. */}
      {overlay && (
        <div
          className="absolute inset-x-0 top-0 z-10"
          style={{ bottom: dockVisible ? dockHeight : 0 }}
        >
          {overlay}
        </div>
      )}

      {/* Barra superior flutuante */}
      {topBar && (
        <div className="absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3 pb-8 pt-3">
          {topBar}
        </div>
      )}

      {/* Indicador de gravação */}
      {recording && (
        <div className="absolute right-4 top-16 z-20 flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-bold text-white">
          <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" />
          REC {formatDuration(recordSeconds)}
        </div>
      )}

      {/* Dock de controles flutuante */}
      {dockVisible ? (
        <div
          ref={dockRef}
          className="absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-3 pb-3 pt-10"
        >
          {controls && <div className="mb-3 flex justify-center">{controls}</div>}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {devices.length > 1 && (
              <select
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="min-h-12 max-w-40 rounded-full border border-zinc-700 bg-zinc-900/90 px-4 text-sm text-zinc-100"
                aria-label="Selecionar câmera"
                data-testid="camera-select"
              >
                <option value="">Câmera padrão</option>
                {devices.map((d, i) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Câmera ${i + 1}`}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                setFacingMode((f) => (f === "user" ? "environment" : "user"));
                setDeviceId("");
              }}
              className="min-h-12 rounded-full bg-zinc-800/90 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
              data-testid="btn-flip-camera"
            >
              ⇄ Trocar câmera
            </button>
            <button
              type="button"
              onClick={startCamera}
              className="min-h-12 rounded-full bg-zinc-800/90 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
            >
              {cameraOn ? "⟳ Reiniciar câmera" : "📷 Ativar câmera"}
            </button>
            {!recording ? (
              <button
                type="button"
                onClick={startRecording}
                disabled={!cameraOn}
                className="min-h-12 rounded-full bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-40"
                data-testid="btn-start-recording"
              >
                ● Iniciar gravação
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="min-h-12 rounded-full bg-red-600 px-6 text-sm font-bold text-white hover:bg-red-500"
                data-testid="btn-stop-recording"
              >
                ■ Parar gravação ({formatDuration(recordSeconds)})
              </button>
            )}
            {videoUrl && (
              <a
                href={videoUrl}
                download={videoName}
                className="inline-flex min-h-12 items-center rounded-full bg-emerald-600 px-6 text-sm font-bold text-white hover:bg-emerald-500"
                data-testid="btn-download-video"
                title={mimeType ? `Formato: ${mimeType}` : undefined}
              >
                ⬇ Baixar vídeo
              </a>
            )}
          </div>
          <div className="mt-2 text-center">
            <button
              type="button"
              onClick={() => setDockVisible(false)}
              className="rounded-full bg-black/50 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
              data-testid="btn-hide-dock"
            >
              Ocultar controles ↓
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setDockVisible(true)}
          className="absolute bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/60 px-5 py-2.5 text-xs font-semibold text-zinc-200 hover:text-white"
          data-testid="btn-show-dock"
        >
          Mostrar controles ↑
        </button>
      )}
    </div>
  );
}
