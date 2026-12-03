import type { AssetKind, UploadedAsset } from '../types/studio';

function detectAssetKind(file: File): AssetKind {
  const name = file.name.toLowerCase();
  if (
    file.type.startsWith('video/') ||
    /\.(mp4|mov|webm|ogg|avi|wmv|mkv)$/.test(name)
  ) {
    return 'video';
  }
  if (
    file.type === 'image/svg+xml' ||
    /\.(svg|eps|ai)$/.test(name)
  ) {
    return 'vector';
  }
  return 'image';
}

function drawResizedCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxEdge = 768,
  fillBackground = false
): { dataUrl: string; base64: string } {
  const scale = Math.min(1, maxEdge / Math.max(srcWidth || 1, srcHeight || 1));
  const targetW = Math.max(1, Math.round((srcWidth || 768) * scale));
  const targetH = Math.max(1, Math.round((srcHeight || 768) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  if (fillBackground) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const base64 = dataUrl.split(',')[1] || '';
  return { dataUrl, base64 };
}

function normalizeImageFile(file: File): Promise<{ previewUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
        const { dataUrl, base64 } = drawResizedCanvas(
          img,
          img.naturalWidth || 768,
          img.naturalHeight || 768,
          768,
          isSvg
        );
        URL.revokeObjectURL(objectUrl);
        resolve({ previewUrl: dataUrl, base64, mimeType: 'image/jpeg' });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image preview.'));
    };
    img.src = objectUrl;
  });
}

function extractVideoKeyframe(file: File): Promise<{ previewUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out extracting video frame.'));
    }, 10000);

    video.onloadeddata = () => {
      const seekTime = Number.isFinite(video.duration) && video.duration > 1 ? Math.min(video.duration * 0.2, 2.5) : 0;
      try {
        video.currentTime = seekTime;
      } catch {
        // Fallback if seek fails: capture current frame immediately
        window.clearTimeout(timeout);
        try {
          const { dataUrl, base64 } = drawResizedCanvas(
            video,
            video.videoWidth || 1280,
            video.videoHeight || 720,
            1024
          );
          cleanup();
          resolve({ previewUrl: dataUrl, base64, mimeType: 'image/jpeg' });
        } catch (err) {
          cleanup();
          reject(err);
        }
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timeout);
      try {
        const { dataUrl, base64 } = drawResizedCanvas(
          video,
          video.videoWidth || 1280,
          video.videoHeight || 720,
          1024
        );
        cleanup();
        resolve({ previewUrl: dataUrl, base64, mimeType: 'image/jpeg' });
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      reject(new Error('Video format could not be decoded in browser.'));
    };

    video.src = objectUrl;
  });
}

async function extractVectorTextHints(file: File): Promise<string> {
  try {
    const slice = file.slice(0, 64 * 1024);
    const text = await slice.text();
    const hints: string[] = [];
    const titleMatch = text.match(/%%Title:\s*(.+)/i);
    if (titleMatch?.[1]) hints.push(`Header Title: ${titleMatch[1].trim()}`);
    const creatorMatch = text.match(/%%Creator:\s*(.+)/i);
    if (creatorMatch?.[1]) hints.push(`Creator: ${creatorMatch[1].trim()}`);
    const keywordsMatch = text.match(/<dc:subject>[\s\S]*?<\/dc:subject>/i);
    if (keywordsMatch?.[0]) {
      const stripped = keywordsMatch[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (stripped) hints.push(`Embedded Tags: ${stripped.slice(0, 300)}`);
    }
    return hints.join(' | ');
  } catch {
    return '';
  }
}

export async function prepareUploadedAsset(file: File): Promise<UploadedAsset> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const kind = detectAssetKind(file);
  const lower = file.name.toLowerCase();

  let previewUrl: string | null = null;
  let normalizedBase64: string | null = null;
  let normalizedMimeType: string | null = null;
  let extractedTextHint = '';

  if (kind === 'image' || lower.endsWith('.svg')) {
    try {
      const normalized = await normalizeImageFile(file);
      previewUrl = normalized.previewUrl;
      normalizedBase64 = normalized.base64;
      normalizedMimeType = normalized.mimeType;
    } catch {
      extractedTextHint = `Unreadable raster/svg preview; rely on filename: ${file.name}`;
    }
  } else if (kind === 'video') {
    try {
      const frame = await extractVideoKeyframe(file);
      previewUrl = frame.previewUrl;
      normalizedBase64 = frame.base64;
      normalizedMimeType = frame.mimeType;
      extractedTextHint = 'Video footage asset — representative keyframe attached for visual inspection.';
    } catch {
      extractedTextHint = `Video footage asset (${file.name}); browser preview unavailable.`;
    }
  } else {
    // EPS / AI vector files
    extractedTextHint = await extractVectorTextHints(file);
    if (!extractedTextHint) {
      extractedTextHint = `Vector illustration source file (${lower.endsWith('.eps') ? 'EPS' : 'Adobe Illustrator AI'}).`;
    }
  }

  return {
    id,
    filename: file.name,
    kind,
    sizeBytes: file.size,
    mimeType: file.type || 'application/octet-stream',
    previewUrl,
    normalizedBase64,
    normalizedMimeType,
    extractedTextHint,
    status: 'queued',
    variationCount: 0,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
