"use client";

import type { PrompterSettings } from "@/lib/types";

interface SettingsPanelProps {
  settings: PrompterSettings;
  onChange: (s: PrompterSettings) => void;
  /** mostra também o controle de velocidade (ppm) */
  showSpeed?: boolean;
}

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  onChange,
  testId,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  testId?: string;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm text-zinc-300">
        <span>{label}</span>
        <span className="font-semibold text-white">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-2 w-full accent-red-600"
        data-testid={testId}
      />
    </label>
  );
}

export default function SettingsPanel({ settings, onChange, showSpeed = true }: SettingsPanelProps) {
  const set = (patch: Partial<PrompterSettings>) => onChange({ ...settings, ...patch });

  return (
    <div className="flex flex-col gap-5" data-testid="settings-panel">
      {showSpeed && (
        <SliderRow
          label="Velocidade de leitura"
          value={settings.wpm}
          display={`${settings.wpm} palavras/min`}
          min={60}
          max={300}
          step={5}
          onChange={(v) => set({ wpm: v })}
          testId="setting-wpm"
        />
      )}
      <SliderRow
        label="Tamanho da fonte"
        value={settings.fontSize}
        display={`${settings.fontSize}px`}
        min={20}
        max={96}
        onChange={(v) => set({ fontSize: v })}
        testId="setting-font-size"
      />
      <SliderRow
        label="Espaçamento entre linhas"
        value={settings.lineHeight}
        display={`${settings.lineHeight.toFixed(2)}×`}
        min={1}
        max={2.5}
        step={0.05}
        onChange={(v) => set({ lineHeight: v })}
        testId="setting-line-height"
      />
      <SliderRow
        label="Largura da coluna de leitura"
        value={settings.columnWidth}
        display={`${settings.columnWidth}px`}
        min={400}
        max={1400}
        step={50}
        onChange={(v) => set({ columnWidth: v })}
        testId="setting-column-width"
      />
      <SliderRow
        label="Margens laterais"
        value={settings.sideMargin}
        display={`${settings.sideMargin}px`}
        min={8}
        max={160}
        onChange={(v) => set({ sideMargin: v })}
        testId="setting-side-margin"
      />
      <SliderRow
        label="Posição da guia de leitura"
        value={settings.guideY}
        display={`${settings.guideY}% da altura`}
        min={15}
        max={70}
        onChange={(v) => set({ guideY: v })}
        testId="setting-guide-y"
      />
      <SliderRow
        label="Opacidade do fundo"
        value={settings.backgroundOpacity}
        display={`${settings.backgroundOpacity}%`}
        min={0}
        max={100}
        onChange={(v) => set({ backgroundOpacity: v })}
        testId="setting-bg-opacity"
      />
      <SliderRow
        label="Opacidade do texto"
        value={settings.textOpacity}
        display={`${settings.textOpacity}%`}
        min={20}
        max={100}
        onChange={(v) => set({ textOpacity: v })}
        testId="setting-text-opacity"
      />

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm text-zinc-300">Cor da fonte</span>
          <input
            type="color"
            value={settings.fontColor}
            onChange={(e) => set({ fontColor: e.target.value })}
            className="mt-1 h-12 w-full cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900"
            data-testid="setting-font-color"
          />
        </label>
        <label className="block">
          <span className="text-sm text-zinc-300">Cor de fundo</span>
          <input
            type="color"
            value={settings.backgroundColor}
            onChange={(e) => set({ backgroundColor: e.target.value })}
            className="mt-1 h-12 w-full cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900"
            data-testid="setting-bg-color"
          />
        </label>
      </div>

      <div>
        <span className="text-sm text-zinc-300">Alinhamento do texto</span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(["left", "center"] as const).map((align) => (
            <button
              key={align}
              type="button"
              onClick={() => set({ textAlign: align })}
              className={`min-h-11 rounded-full text-sm font-semibold ${
                settings.textAlign === align
                  ? "bg-red-600 text-white"
                  : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
              }`}
            >
              {align === "left" ? "⬅ Esquerda" : "↔ Centralizado"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200">
          <input
            type="checkbox"
            checked={settings.highlightLine}
            onChange={(e) => set({ highlightLine: e.target.checked })}
            className="h-5 w-5 accent-red-600"
          />
          Destacar a linha atual (guia de leitura)
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200">
          <input
            type="checkbox"
            checked={settings.mirror}
            onChange={(e) => set({ mirror: e.target.checked })}
            className="h-5 w-5 accent-red-600"
          />
          Modo espelho (inversão horizontal — para teleprompter com vidro)
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-zinc-900 px-4 py-2 text-sm text-zinc-200">
          <input
            type="checkbox"
            checked={settings.flipVertical}
            onChange={(e) => set({ flipVertical: e.target.checked })}
            className="h-5 w-5 accent-red-600"
          />
          Inversão vertical (experimental — vira o texto; use só com espelhos
          que invertem na vertical)
        </label>
      </div>
    </div>
  );
}
