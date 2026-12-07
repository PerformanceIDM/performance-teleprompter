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
}

export default function Recorder({ overlay, controls }: RecorderProps) {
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
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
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
    <div className="flex h-full w-full flex-col gap-3" data-testid="recorder">
      {/* Preview da câmera */}
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-black">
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
          <div className="absolute inset-0 flex items-center justify-center bg-zinc-950 p-6">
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

        {/* Teleprompter sobreposto */}
        {overlay && (
          <div className="absolute inset-x-0 top-0 bottom-24 z-10 sm:bottom-28">
            {overlay}
          </div>
        )}

        {/* Indicador de gravação */}
        {recording && (
          <div className="absolute left-4 top-4 z-20 flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-bold text-white">
            <span className="h-3 w-3 animate-pulse rounded-full bg-red-600" />
            REC {formatDuration(recordSeconds)}
          </div>
        )}
      </div>

      {/* Controles da câmera */}
      <div className="flex flex-wrap items-center justify-center gap-2 px-2">
        {devices.length > 1 && (
          <select
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="min-h-12 rounded-full border border-zinc-700 bg-zinc-900 px-4 text-sm text-zinc-100"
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
          className="min-h-12 rounded-full bg-zinc-800 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
          data-testid="btn-flip-camera"
        >
          ⇄ Trocar câmera
        </button>
        <button
          type="button"
          onClick={startCamera}
          className="min-h-12 rounded-full bg-zinc-800 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700"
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
          >
            ⬇ Baixar vídeo
          </a>
        )}
      </div>

      {mimeType && (
        <p className="text-center text-xs text-zinc-500">
          Formato de gravação detectado: {mimeType}
        </p>
      )}

      {/* Controles externos do teleprompter */}
      {controls && <div className="px-2 pb-2">{controls}</div>}
    </div>
  );
}
