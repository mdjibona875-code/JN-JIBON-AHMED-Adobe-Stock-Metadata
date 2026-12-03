import React, { useState } from 'react';
import {
  ChevronDown,
  FileImage,
  MessageSquareText,
  Settings,
} from 'lucide-react';
import type { MetadataSettings, StudioMode } from '../types/studio';

interface SidebarProps {
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  metadataSettings: MetadataSettings;
  onMetadataSettingsChange: (next: MetadataSettings) => void;
}

export function Sidebar({
  mode,
  onModeChange,
  metadataSettings,
  onMetadataSettingsChange,
}: SidebarProps) {
  const [openSections, setOpenSections] = useState({
    mode: true,
    customization: true,
    settings: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateMeta = <K extends keyof MetadataSettings>(
    key: K,
    value: MetadataSettings[K]
  ) => {
    onMetadataSettingsChange({ ...metadataSettings, [key]: value });
  };

  return (
    <aside className="studio-scrollbar h-full overflow-y-auto border-r border-[#4ade80]/25 bg-[#0f1724]/92 px-5 py-5 backdrop-blur-xl">
      {/* Mode Selection — 120% Zoomed Clarity matching reference screenshot */}
      <div className="mb-5 border-b border-white/10 pb-5">
        <button
          type="button"
          onClick={() => toggleSection('mode')}
          className="mb-3.5 flex w-full cursor-pointer items-center justify-between text-left"
        >
          <span className="text-[16px] font-extrabold text-[#22d3ee]">
            Mode Selection
          </span>
          <ChevronDown
            className={`h-5 w-5 text-[#4ade80] transition-transform duration-150 ${
              openSections.mode ? '' : '-rotate-90'
            }`}
          />
        </button>

        {openSections.mode && (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onModeChange('metadata')}
              className={`flex h-[60px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-left transition duration-150 ${
                mode === 'metadata'
                  ? 'border-[#4ade80] bg-gradient-to-br from-[#0e7490] to-[#0284c7] text-[#4ade80] shadow-[0_8px_22px_rgba(14,116,144,0.38)]'
                  : 'border-[#4ade80]/22 bg-[#172234] text-[#86efac] hover:border-[#4ade80]/60'
              }`}
            >
              <FileImage className="h-5 w-5 shrink-0 text-[#4ade80]" />
              <span className="text-[14.5px] font-extrabold leading-tight">
                Metadata
              </span>
            </button>

            <button
              type="button"
              onClick={() => onModeChange('prompt')}
              className={`flex h-[60px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-left transition duration-150 ${
                mode === 'prompt'
                  ? 'border-[#4ade80] bg-gradient-to-br from-[#0e7490] to-[#0284c7] text-[#4ade80] shadow-[0_8px_22px_rgba(14,116,144,0.38)]'
                  : 'border-[#4ade80]/22 bg-[#172234] text-[#86efac] hover:border-[#4ade80]/60'
              }`}
            >
              <MessageSquareText className="h-5 w-5 shrink-0 text-[#22d3ee]" />
              <span className="text-[14.5px] font-extrabold leading-tight">
                Image to
                <br />
                Prompt
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Metadata Customization — 120% Zoomed Scale */}
      <div className="mb-5 border-b border-white/10 pb-5">
        <button
          type="button"
          onClick={() => toggleSection('customization')}
          className="mb-4 flex w-full cursor-pointer items-center justify-between text-left"
        >
          <span className="text-[16px] font-extrabold text-[#22d3ee]">
            Metadata Customization
          </span>
          <ChevronDown
            className={`h-5 w-5 text-[#4ade80] transition-transform duration-150 ${
              openSections.customization ? '' : '-rotate-90'
            }`}
          />
        </button>

        {openSections.customization && (
          <div className="space-y-5">
            <SliderControl
              label="Min Title Words"
              hint="Minimum words in generated title"
              min={5}
              max={25}
              value={metadataSettings.minTitleWords}
              onChange={(v) => updateMeta('minTitleWords', v)}
            />
            <SliderControl
              label="Max Title Words"
              hint="Maximum words in generated title"
              min={10}
              max={25}
              value={metadataSettings.maxTitleWords}
              onChange={(v) => updateMeta('maxTitleWords', v)}
            />
            <SliderControl
              label="Min Keywords"
              hint="Minimum number of ranked keywords"
              min={5}
              max={50}
              value={metadataSettings.minKeywords}
              onChange={(v) => updateMeta('minKeywords', v)}
            />
            <SliderControl
              label="Max Keywords"
              hint="Maximum number of ranked keywords"
              min={10}
              max={50}
              value={metadataSettings.maxKeywords}
              onChange={(v) => updateMeta('maxKeywords', v)}
            />
            <SliderControl
              label="Min Description Words"
              hint="Minimum words in asset description"
              min={5}
              max={40}
              value={metadataSettings.minDescWords}
              onChange={(v) => updateMeta('minDescWords', v)}
            />
            <SliderControl
              label="Max Description Words"
              hint="Maximum words in asset description"
              min={15}
              max={45}
              value={metadataSettings.maxDescWords}
              onChange={(v) => updateMeta('maxDescWords', v)}
            />
          </div>
        )}
      </div>

      {/* SETTINGS section — 120% Zoomed Scale */}
      <div>
        <button
          type="button"
          onClick={() => toggleSection('settings')}
          className="mb-3 flex w-full cursor-pointer items-center justify-between text-left"
        >
          <span className="flex items-center gap-2 text-[15px] font-extrabold tracking-wider text-[#22d3ee]">
            <Settings className="h-4 w-4" />
            SETTINGS
          </span>
          <ChevronDown
            className={`h-5 w-5 text-[#4ade80] transition-transform duration-150 ${
              openSections.settings ? '' : '-rotate-90'
            }`}
          />
        </button>

        {openSections.settings && (
          <div className="divide-y divide-white/8">
            <ToggleRow
              label="SINGLE WORD KEYWORDS"
              hint="Generate single-word tags only"
              checked={metadataSettings.singleWordKeywords}
              onChange={(v) => updateMeta('singleWordKeywords', v)}
            />
            <ToggleRow
              label="SILHOUETTE"
              hint="Optimize metadata for silhouette artwork"
              checked={metadataSettings.silhouette}
              onChange={(v) => updateMeta('silhouette', v)}
            />
            <div className="py-3.5">
              <ToggleRow
                label="CUSTOM PROMPT"
                hint="Add your own custom AI instructions"
                checked={metadataSettings.customPromptEnabled}
                onChange={(v) => updateMeta('customPromptEnabled', v)}
                accentPink
                noPadding
              />
              {metadataSettings.customPromptEnabled && (
                <textarea
                  value={metadataSettings.customPrompt}
                  onChange={(e) => updateMeta('customPrompt', e.target.value)}
                  placeholder="Enter your custom prompt here..."
                  rows={4}
                  className="mt-3 w-full rounded-xl border border-[#4ade80]/30 bg-[#141e30]/90 p-3.5 text-[13px] text-[#4ade80] placeholder-[#86efac]/60 outline-none transition focus:border-[#22d3ee]"
                />
              )}
            </div>
            <ToggleRow
              label="TRANSPARENT BACKGROUND"
              hint="Include isolated / transparent cutout tags"
              checked={metadataSettings.transparentBackground}
              onChange={(v) => updateMeta('transparentBackground', v)}
            />
            <div className="py-3.5">
              <ToggleRow
                label="PROHIBITED WORDS"
                hint="Filter out restricted / trademark words"
                checked={metadataSettings.prohibitedWordsEnabled}
                onChange={(v) => updateMeta('prohibitedWordsEnabled', v)}
                noPadding
              />
              {metadataSettings.prohibitedWordsEnabled && (
                <input
                  type="text"
                  value={metadataSettings.customProhibitedWords}
                  onChange={(e) =>
                    updateMeta('customProhibitedWords', e.target.value)
                  }
                  placeholder="Extra blocked words (comma separated)..."
                  className="mt-3 h-10 w-full rounded-xl border border-[#4ade80]/25 bg-[#141e30]/90 px-3.5 text-[13px] text-[#4ade80] placeholder-[#86efac]/60 outline-none focus:border-[#22d3ee]"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

interface SliderControlProps {
  label: string;
  hint: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  suffix?: string;
  onChange: (val: number) => void;
}

function SliderControl({
  label,
  hint,
  min,
  max,
  step = 1,
  value,
  suffix = '',
  onChange,
}: SliderControlProps) {
  const percent = Math.max(
    0,
    Math.min(100, ((value - min) / (max - min)) * 100)
  );

  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-2 text-[14.5px] font-bold text-[#4ade80]">
        <span className="flex items-center gap-2">
          <span>{label}</span>
          <span
            title={hint}
            className="inline-flex h-[19px] w-[19px] cursor-help items-center justify-center rounded-full border border-[#22c55e]/60 text-[11px] font-bold text-[#86efac]"
          >
            i
          </span>
        </span>
        <span className="font-mono text-[15px] font-extrabold text-[#22d3ee] tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-range"
        style={{
          background: `linear-gradient(to right, #22d3ee 0%, #4ade80 ${percent}%, #273449 ${percent}%, #273449 100%)`,
        }}
      />
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  accentPink?: boolean;
  noPadding?: boolean;
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  accentPink = false,
  noPadding = false,
}: ToggleRowProps) {
  return (
    <div
      className={`flex items-center justify-between gap-3 ${noPadding ? '' : 'py-3.5'}`}
    >
      <span className="flex items-center gap-2 text-[13px] font-extrabold tracking-wide text-[#4ade80]">
        <span>{label}</span>
        <span
          title={hint}
          className="inline-flex h-[18px] w-[18px] shrink-0 cursor-help items-center justify-center rounded-full border border-[#22c55e]/60 text-[10.5px] font-bold text-[#86efac]"
        >
          i
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-[52px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 ${
          checked
            ? accentPink
              ? 'border-[#ec4899] bg-[#ec4899]/35'
              : 'border-[#4ade80] bg-[#22c55e]/35'
            : 'border-[#4ade80]/25 bg-[#283446]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full transition-transform duration-150 ${
            checked
              ? accentPink
                ? 'translate-x-[26px] bg-[#ec4899]'
                : 'translate-x-[26px] bg-[#4ade80]'
              : 'translate-x-1 bg-[#090d14]'
          }`}
        />
      </button>
    </div>
  );
}
