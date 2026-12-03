import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Film,
  Layers,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getFormattedFilename,
  PLATFORM_SPECS,
  type ExportFormat,
  type PlatformId,
  type UploadedAsset,
} from '../types/studio';
import { downloadSingleAssetCsv } from '../utils/csvExporter';
import { formatFileSize } from '../utils/mediaProcessor';

interface QueuedAssetCardProps {
  asset: UploadedAsset;
  exportFormat: ExportFormat;
  onRetry: (assetId: string) => void;
  onRemove: (assetId: string) => void;
}

export function QueuedAssetCard({
  asset,
  exportFormat,
  onRetry,
  onRemove,
}: QueuedAssetCardProps) {
  const displayFilename = getFormattedFilename(asset.filename, exportFormat);

  return (
    <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#0d1320]/90 p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl transition hover:border-white/20">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#080d17]">
            {asset.previewUrl ? (
              <img
                src={asset.previewUrl}
                alt={asset.filename}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#22d3ee]">
                {asset.kind === 'video' ? (
                  <Film className="h-4 w-4" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-xs font-semibold text-[#f1f5f9]"
              title={displayFilename}
            >
              {displayFilename}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#94a3b8] tabular-nums">
              {formatFileSize(asset.sizeBytes)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onRemove(asset.id)}
          aria-label={`Remove ${asset.filename}`}
          className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#94a3b8] transition hover:bg-white/10 hover:text-[#fda4af]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-4 flex flex-col items-center justify-center border-t border-white/8 pt-3 text-center">
        {asset.status === 'queued' && (
          <span className="text-xs font-medium text-[#94a3b8]">
            Ready to process
          </span>
        )}
        {asset.status === 'analyzing' && (
          <div className="flex flex-col items-center gap-1.5">
            <Loader2 className="h-5 w-5 animate-spin text-[#22d3ee]" />
            <span className="text-xs font-medium text-[#22d3ee]">
              Analyzing image...
            </span>
          </div>
        )}
        {asset.status === 'error' && (
          <div className="flex w-full flex-col items-center gap-2">
            <div className="flex items-center gap-1 text-xs font-medium text-[#fda4af]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="line-clamp-2 text-[11px]">
                {asset.errorMessage || 'Processing failed'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRetry(asset.id)}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[#22d3ee]/45 bg-[#122033] px-3 text-[11px] font-bold text-[#22d3ee] transition hover:border-[#22d3ee]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface MetadataResultCardProps {
  asset: UploadedAsset;
  activePlatform: PlatformId;
  exportFormat: ExportFormat;
}

export function MetadataResultCard({
  asset,
  activePlatform,
  exportFormat,
}: MetadataResultCardProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const spec =
    PLATFORM_SPECS.find((p) => p.id === activePlatform) || PLATFORM_SPECS[0];
  const entry = asset.metadataResult?.platforms[activePlatform];
  const effectiveFilename = getFormattedFilename(asset.filename, exportFormat);

  if (!entry) return null;

  const copyText = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // Clipboard blocked silently
    }
  };

  return (
    <article className="w-full overflow-hidden rounded-xl border border-white/10 bg-[#080d17]/90 shadow-[0_14px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl">
      <div className="grid grid-cols-1 lg:grid-cols-[44%_56%] lg:divide-x lg:divide-white/10">
        {/* Left Column: Image Preview (Exact Image 1 layout) */}
        <div className="flex flex-col p-5 sm:p-6">
          <h3 className="mb-3.5 text-[15px] font-semibold text-[#f59e0b]">
            Image Preview
          </h3>

          <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-hidden rounded-xl bg-white/[0.03]">
            {asset.previewUrl ? (
              <img
                src={asset.previewUrl}
                alt={asset.filename}
                referrerPolicy="no-referrer"
                className="max-h-[420px] w-full rounded-xl object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-[#22d3ee]">
                {asset.kind === 'video' ? (
                  <Film className="h-10 w-10" />
                ) : (
                  <Layers className="h-10 w-10" />
                )}
                <span className="font-mono text-xs font-bold uppercase text-[#94a3b8]">
                  {asset.filename.split('.').pop() || asset.kind}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Generated Metadata (Locked read-only, exact Images 1 & 3) */}
        <div className="flex min-w-0 flex-col p-5 sm:p-6">
          {/* Header Row */}
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-semibold text-[#f59e0b]">
              Generated Metadata
            </h3>

            <button
              type="button"
              onClick={() =>
                downloadSingleAssetCsv(asset, activePlatform, exportFormat)
              }
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#22c8e5] px-3.5 text-xs font-bold whitespace-nowrap text-white shadow-[0_6px_18px_rgba(34,200,229,0.28)] transition hover:bg-[#38d4f0]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </button>
          </div>

          <div className="space-y-4">
            {/* Filename (Locked) */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f59e0b]">
                  Filename:
                </span>
                <button
                  type="button"
                  onClick={() => copyText(effectiveFilename, 'filename')}
                  title="Copy filename"
                  className="cursor-pointer rounded p-1 text-[#94a3b8] transition hover:bg-white/10 hover:text-white"
                >
                  {copiedField === 'filename' ? (
                    <Check className="h-3.5 w-3.5 text-[#10b981]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <div className="break-all text-[13.5px] font-medium text-[#f8fafc] select-text">
                {effectiveFilename}
              </div>
            </div>

            {/* Title (Locked — read-only) */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f59e0b]">
                  Title:
                </span>
                <button
                  type="button"
                  onClick={() => copyText(entry.title, 'title')}
                  title="Copy title"
                  className="cursor-pointer rounded p-1 text-[#94a3b8] transition hover:bg-white/10 hover:text-white"
                >
                  {copiedField === 'title' ? (
                    <Check className="h-3.5 w-3.5 text-[#10b981]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <p className="text-[13.5px] leading-relaxed font-medium text-[#f8fafc] select-text">
                {entry.title}
              </p>
            </div>

            {/* Description (Locked — shown only on platforms that require description) */}
            {spec.usesDescription && entry.description && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#f59e0b]">
                    Description:
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(entry.description, 'description')}
                    title="Copy description"
                    className="cursor-pointer rounded p-1 text-[#94a3b8] transition hover:bg-white/10 hover:text-white"
                  >
                    {copiedField === 'description' ? (
                      <Check className="h-3.5 w-3.5 text-[#10b981]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[13px] leading-relaxed text-[#e2e8f0] select-text">
                  {entry.description}
                </p>
              </div>
            )}

            {/* Keywords (Locked — vibrant royal blue pills, no X, no + Add) */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f59e0b]">
                  Keywords:
                </span>
                <button
                  type="button"
                  onClick={() => copyText(entry.keywords.join(', '), 'keywords')}
                  title="Copy all keywords"
                  className="cursor-pointer rounded p-1 text-[#94a3b8] transition hover:bg-white/10 hover:text-white"
                >
                  {copiedField === 'keywords' ? (
                    <Check className="h-3.5 w-3.5 text-[#10b981]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {entry.keywords.map((kw, idx) => (
                  <span
                    key={`${kw}-${idx}`}
                    className="inline-flex items-center rounded-full bg-[#2563eb] px-3 py-1 text-xs font-medium text-white shadow-[0_2px_8px_rgba(37,99,235,0.28)] select-text"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>

            {/* Category (Locked — vibrant purple pill, read-only) */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#f59e0b]">
                  Category:
                </span>
                <button
                  type="button"
                  onClick={() => copyText(entry.category, 'category')}
                  title="Copy category"
                  className="cursor-pointer rounded p-1 text-[#94a3b8] transition hover:bg-white/10 hover:text-white"
                >
                  {copiedField === 'category' ? (
                    <Check className="h-3.5 w-3.5 text-[#10b981]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#9333ea] px-3.5 py-1 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(147,51,234,0.3)] select-text">
                  {entry.category}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
