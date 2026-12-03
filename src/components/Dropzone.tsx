import React, { useRef, useState } from 'react';
import { CheckCircle2, Loader2, Lock, Upload } from 'lucide-react';
import type { SiteSettings } from '../types/site';
import type { StudioMode } from '../types/studio';

interface DropzoneProps {
  mode: StudioMode;
  siteSettings: SiteSettings;
  hasAssets: boolean;
  uploadProgress: number | null;
  justAddedNotice: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
}

export function Dropzone({
  siteSettings,
  hasAssets,
  uploadProgress,
  justAddedNotice,
  onFilesSelected,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const openPicker = (accept: string) => {
    if (!inputRef.current) return;
    inputRef.current.accept = accept;
    inputRef.current.value = '';
    inputRef.current.click();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const allAccept =
    'image/jpeg,image/png,image/webp,image/jpg,image/svg+xml,.svg,.eps,.ai,video/mp4,video/quicktime,video/webm,video/ogg';

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={allAccept}
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onFilesSelected(e.target.files);
          }
        }}
      />

      <div
        role="button"
        tabIndex={0}
        aria-label="Click anywhere to choose files to upload"
        onClick={() => openPicker(allAccept)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker(allAccept);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`studio-dropzone-border group relative flex w-full max-w-[780px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[26px] px-8 text-center shadow-[0_26px_70px_rgba(0,0,0,0.72),0_0_36px_rgba(34,211,238,0.12)] backdrop-blur-2xl transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_30px_80px_rgba(0,0,0,0.82),0_0_46px_rgba(74,222,128,0.24)] ${
          hasAssets ? 'min-h-[290px] py-8' : 'min-h-[395px] py-12'
        } ${
          isDragging
            ? '-translate-y-0.5 shadow-[0_30px_80px_rgba(0,0,0,0.85),0_0_52px_rgba(74,222,128,0.32)]'
            : ''
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openPicker(allAccept);
          }}
          aria-label="Choose files to upload"
          className="mb-4 flex h-[64px] w-[64px] cursor-pointer items-center justify-center rounded-full border border-[#4ade80]/45 bg-radial from-[#22d3ee]/22 to-[#182232]/90 text-[#4ade80] shadow-[0_0_24px_rgba(74,222,128,0.25)] transition duration-150 group-hover:scale-105"
        >
          <Upload className="h-6 w-6" />
        </button>

        <h2 className="mb-4 text-[26px] font-extrabold text-[#4ade80] drop-shadow-[0_0_18px_rgba(74,222,128,0.22)]">
          {siteSettings.dropzoneTitle || 'Choose Files'}
        </h2>

        <div className="mb-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPicker('image/jpeg,image/png,image/webp,image/jpg');
            }}
            className="h-10 cursor-pointer rounded-full border border-[#4ade80]/55 bg-gradient-to-r from-[#0ea5e9] to-[#10b981] px-7 text-xs font-extrabold whitespace-nowrap text-[#04131a] shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition duration-150 hover:-translate-y-0.5 hover:brightness-110"
          >
            Images
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPicker('.svg,.eps,.ai,image/svg+xml,image/jpeg,image/png');
            }}
            className="h-10 cursor-pointer rounded-full border border-[#4ade80]/55 bg-gradient-to-r from-[#0ea5e9] to-[#10b981] px-7 text-xs font-extrabold whitespace-nowrap text-[#04131a] shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition duration-150 hover:-translate-y-0.5 hover:brightness-110"
          >
            Vectors
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPicker('video/*');
            }}
            className="h-10 cursor-pointer rounded-full border border-[#f43f5e]/55 bg-[#f43f5e]/22 px-7 text-xs font-extrabold whitespace-nowrap text-[#fda4af] shadow-[0_8px_20px_rgba(0,0,0,0.35)] transition duration-150 hover:-translate-y-0.5 hover:bg-[#f43f5e]/32"
          >
            Videos
          </button>
        </div>

        <div className="mb-1.5 flex items-center justify-center gap-1.5 text-xs font-bold text-[#22c55e]">
          <Lock className="h-3.5 w-3.5" />
          <span>Privacy Statement</span>
        </div>
        <p className="mb-2.5 max-w-[460px] text-xs leading-relaxed text-[#86efac]/85">
          {siteSettings.dropzonePrivacyText}
        </p>
        <p className="text-[13.5px] font-extrabold text-[#4ade80]">
          {siteSettings.dropzoneFooterText}
        </p>

        {/* Uploading / Files added frosted overlay */}
        {(uploadProgress !== null || justAddedNotice) && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#070b14]/82 backdrop-blur-md transition-opacity">
            {uploadProgress !== null ? (
              <>
                <Loader2 className="mb-3 h-10 w-10 animate-spin text-[#22d3ee]" />
                <div className="font-mono text-sm font-extrabold text-[#ecfdf5] tabular-nums">
                  Uploading... {uploadProgress}%
                </div>
                <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] to-[#4ade80] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-xl border border-[#4ade80]/55 bg-[#0f1f2d]/95 px-5 py-2.5 text-sm font-extrabold text-[#4ade80] shadow-[0_10px_30px_rgba(74,222,128,0.22)]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Files added</span>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
