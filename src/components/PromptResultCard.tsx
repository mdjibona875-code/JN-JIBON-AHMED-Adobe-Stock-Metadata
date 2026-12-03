import React, { useState } from 'react';
import { Check, Copy, Download, Film, Layers } from 'lucide-react';
import type { UploadedAsset } from '../types/studio';

interface PromptResultCardProps {
  asset: UploadedAsset;
}

export function PromptResultCard({ asset }: PromptResultCardProps) {
  const [copied, setCopied] = useState(false);
  const res = asset.promptResult;

  if (!res) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(res.prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked silently
    }
  };

  const handleDownloadTxt = () => {
    const baseName = asset.filename.replace(/\.[^/.]+$/, '') || 'prompt';
    const blob = new Blob([res.prompt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}-prompt.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <article className="w-full overflow-hidden rounded-xl border border-white/10 bg-[#070b14]/92 p-4 shadow-[0_14px_40px_rgba(0,0,0,0.48)] backdrop-blur-xl sm:p-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left Column: Source Image (Exact Image 2 layout) */}
        <div className="flex flex-col rounded-xl border border-white/10 bg-[#050811]/85 p-4 sm:p-5">
          <h3 className="mb-3.5 text-[15px] font-bold text-white">
            Source Image:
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

        {/* Right Column: Generated Prompt (Exact Image 2 layout) */}
        <div className="flex flex-col justify-between p-1 sm:p-2">
          <div>
            <h3 className="mb-3.5 text-[15px] font-bold text-white">
              Generated Prompt:
            </h3>

            <div className="min-h-[260px] rounded-xl border border-white/10 bg-[#050811]/85 p-4 text-[13.5px] leading-relaxed text-[#f1f5f9] select-text sm:p-5">
              {res.prompt}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#0c121e] px-3.5 text-xs font-semibold text-[#f1f5f9] transition hover:border-white/30 hover:bg-[#131c2e]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#10b981]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadTxt}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#0c121e] px-3.5 text-xs font-semibold text-[#f1f5f9] transition hover:border-white/30 hover:bg-[#131c2e]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
