import JSZip from 'jszip';
import {
  getFormattedFilename,
  PLATFORM_SPECS,
  type ExportFormat,
  type PlatformId,
  type UploadedAsset,
} from '../types/studio';

function escapeCsvCell(value: string): string {
  const normalized = (value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function buildPlatformCsvContent(
  assets: UploadedAsset[],
  platformId: PlatformId,
  exportFormat: ExportFormat = 'None'
): string {
  const spec = PLATFORM_SPECS.find((p) => p.id === platformId) || PLATFORM_SPECS[0];
  const completed = assets.filter((a) => a.status === 'done' && a.metadataResult);

  const rows: string[][] = [spec.csvHeaders];

  for (const asset of completed) {
    const entry =
      asset.metadataResult?.platforms[platformId] ||
      asset.metadataResult?.platforms.General;
    if (!entry) continue;

    const effectiveFilename = getFormattedFilename(asset.filename, exportFormat);
    const kwString = entry.keywords.join(', ');

    switch (platformId) {
      case 'AdobeStock':
        rows.push([
          effectiveFilename,
          entry.title.replace(/,/g, ' ').replace(/\s+/g, ' ').trim(),
          kwString,
          entry.categoryId || '8',
          entry.releases || '',
        ]);
        break;
      case 'Shutterstock':
        rows.push([
          effectiveFilename,
          entry.description || entry.title,
          kwString,
          entry.category || 'Abstract',
        ]);
        break;
      case 'Vecteezy':
      case 'Depositphotos':
        rows.push([
          effectiveFilename,
          entry.title,
          entry.description,
          kwString,
        ]);
        break;
      case '123RF':
        rows.push([
          effectiveFilename,
          entry.title,
          entry.description,
          kwString,
          entry.country || '',
        ]);
        break;
      case 'Dreamstime':
        rows.push([
          effectiveFilename,
          entry.title,
          entry.description,
          kwString,
          entry.category || 'Illustrations & Clipart',
        ]);
        break;
      case 'Magnific':
        rows.push([
          effectiveFilename,
          entry.title,
          entry.description,
          kwString,
          entry.styleTags || 'high detail, commercial quality',
        ]);
        break;
      case 'General':
      default:
        rows.push([
          effectiveFilename,
          entry.title,
          entry.description,
          kwString,
          entry.category || 'Graphic Resources',
        ]);
        break;
    }
  }

  // UTF-8 BOM ensures Excel / Adobe Stock / Shutterstock preserve encoding cleanly
  const csvBody = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');
  return `\uFEFF${csvBody}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadPlatformCsv(
  assets: UploadedAsset[],
  platformId: PlatformId,
  exportFormat: ExportFormat = 'None'
): boolean {
  const completed = assets.filter((a) => a.status === 'done' && a.metadataResult);
  if (completed.length === 0) return false;
  const spec = PLATFORM_SPECS.find((p) => p.id === platformId) || PLATFORM_SPECS[0];
  const content = buildPlatformCsvContent(completed, platformId, exportFormat);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const suffix = exportFormat === 'None' ? '' : `-${exportFormat.toLowerCase()}`;
  const outName = spec.csvFilename.replace('.csv', `${suffix}.csv`);
  triggerBlobDownload(blob, outName);
  return true;
}

export function downloadSingleAssetCsv(
  asset: UploadedAsset,
  platformId: PlatformId,
  exportFormat: ExportFormat = 'None'
): boolean {
  if (asset.status !== 'done' || !asset.metadataResult) return false;
  const content = buildPlatformCsvContent([asset], platformId, exportFormat);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const baseName = asset.filename.replace(/\.[^.]+$/, '');
  triggerBlobDownload(blob, `${platformId}-${baseName}-metadata.csv`);
  return true;
}

export async function downloadAllPlatformsZip(
  assets: UploadedAsset[],
  exportFormat: ExportFormat = 'None'
): Promise<boolean> {
  const completed = assets.filter((a) => a.status === 'done' && a.metadataResult);
  if (completed.length === 0) return false;

  const zip = new JSZip();
  for (const spec of PLATFORM_SPECS) {
    const csvContent = buildPlatformCsvContent(completed, spec.id, exportFormat);
    zip.file(spec.csvFilename, csvContent);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const stamp = new Date().toISOString().slice(0, 10);
  triggerBlobDownload(blob, `jn-jibon-ahmed-all-8-platforms-${stamp}.zip`);
  return true;
}

export function downloadPromptsCsv(assets: UploadedAsset[]): boolean {
  const completed = assets.filter((a) => a.status === 'done' && a.promptResult);
  if (completed.length === 0) return false;

  const rows: string[][] = [
    [
      'Reference_Filename',
      'Similarity_Ratio',
      'Variation_Prompt',
      'Negative_Prompt',
      'Style_Summary',
      'Kept_Core_DNA',
      'Creative_Variation_Shifts',
    ],
  ];

  for (const asset of completed) {
    const res = asset.promptResult;
    if (!res) continue;
    rows.push([
      asset.filename,
      `${res.similarityPercent}%/${res.variationPercent}%`,
      res.prompt,
      res.negativePrompt,
      res.styleSummary,
      res.preservedCore80.join(' | '),
      res.creativeShift20.join(' | '),
    ]);
  }

  const csvBody = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, 'jn-jibon-ahmed-80-20-prompts.csv');
  return true;
}
