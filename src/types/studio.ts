export type PlatformId =
  | 'General'
  | 'AdobeStock'
  | 'Magnific'
  | 'Shutterstock'
  | 'Vecteezy'
  | 'Depositphotos'
  | '123RF'
  | 'Dreamstime';

export type StudioMode = 'metadata' | 'prompt';

export type AssetKind = 'image' | 'vector' | 'video';

export type ExportFormat = 'None' | 'EPS' | 'AI';

export type PromptEngine =
  | 'General Stock AI'
  | 'Midjourney v6'
  | 'Flux / Magnific'
  | 'Adobe Firefly';

export type PromptAspectRatio = 'Auto' | '16:9' | '3:2' | '1:1' | '4:5' | '9:16';

export function getFormattedFilename(
  filename: string,
  format: ExportFormat
): string {
  if (format === 'None') return filename;
  const targetExt = format === 'EPS' ? '.eps' : '.ai';
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) return `${filename}${targetExt}`;
  return `${filename.slice(0, lastDot)}${targetExt}`;
}

export interface PlatformSpec {
  id: PlatformId;
  label: string;
  badge: string;
  accentColor: string;
  csvHeaders: string[];
  csvFilename: string;
  maxTitleChars: number;
  maxKeywords: number;
  usesDescription: boolean;
  ruleSummary: string;
}

export const PLATFORM_SPECS: PlatformSpec[] = [
  {
    id: 'General',
    label: 'General',
    badge: 'GN',
    accentColor: '#818cf8',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords', 'Category'],
    csvFilename: 'General-metadata.csv',
    maxTitleChars: 200,
    maxKeywords: 50,
    usesDescription: true,
    ruleSummary: 'Universal UTF-8 schema for multi-agency & DAM cataloging',
  },
  {
    id: 'AdobeStock',
    label: 'AdobeStock',
    badge: 'St',
    accentColor: '#c084fc',
    csvHeaders: ['Filename', 'Title', 'Keywords', 'Category', 'Releases'],
    csvFilename: 'AdobeStock-metadata.csv',
    maxTitleChars: 200,
    maxKeywords: 49,
    usesDescription: false,
    ruleSummary: 'No commas in Title · Top-10 weighted keywords · Numeric Category ID (1-21)',
  },
  {
    id: 'Magnific',
    label: 'Magnific',
    badge: 'MG',
    accentColor: '#facc15',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords', 'Style_Tags'],
    csvFilename: 'Magnific-metadata.csv',
    maxTitleChars: 180,
    maxKeywords: 45,
    usesDescription: true,
    ruleSummary: 'High-detail AI & Freepik/Magnific visual tags · Commercial aesthetic style cues',
  },
  {
    id: 'Shutterstock',
    label: 'Shutterstock',
    badge: 'SS',
    accentColor: '#60a5fa',
    csvHeaders: ['Filename', 'Description', 'Keywords', 'Categories'],
    csvFilename: 'Shutterstock-metadata.csv',
    maxTitleChars: 200,
    maxKeywords: 50,
    usesDescription: true,
    ruleSummary: 'Primary caption in Description · Relevance-ranked keywords · Dual Categories',
  },
  {
    id: 'Vecteezy',
    label: 'Vecteezy',
    badge: 'VZ',
    accentColor: '#fb923c',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords'],
    csvFilename: 'Vecteezy-metadata.csv',
    maxTitleChars: 160,
    maxKeywords: 50,
    usesDescription: true,
    ruleSummary: 'Clean commercial title + expanded scene context · Vector & photo ready',
  },
  {
    id: 'Depositphotos',
    label: 'Depositphotos',
    badge: 'DP',
    accentColor: '#38bdf8',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords'],
    csvFilename: 'Depositphotos-metadata.csv',
    maxTitleChars: 180,
    maxKeywords: 50,
    usesDescription: true,
    ruleSummary: 'Buyer-focused headline + detailed description · Up to 50 ranked keywords',
  },
  {
    id: '123RF',
    label: '123RF',
    badge: 'RF',
    accentColor: '#a855f7',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords', 'Country'],
    csvFilename: '123RF-metadata.csv',
    maxTitleChars: 150,
    maxKeywords: 50,
    usesDescription: true,
    ruleSummary: 'Concise 150-char English title · 10-50 keywords · Optional Country field',
  },
  {
    id: 'Dreamstime',
    label: 'Dreamstime',
    badge: 'DT',
    accentColor: '#4ade80',
    csvHeaders: ['Filename', 'Title', 'Description', 'Keywords', 'Category'],
    csvFilename: 'Dreamstime-metadata.csv',
    maxTitleChars: 180,
    maxKeywords: 50,
    usesDescription: true,
    ruleSummary: 'Descriptive editorial/commercial title · Clean non-spammy keyword ranking',
  },
];

export const ADOBE_STOCK_CATEGORIES: Record<number, string> = {
  1: 'Animals',
  2: 'Buildings and Architecture',
  3: 'Business',
  4: 'Drinks',
  5: 'The Environment',
  6: 'States of Mind',
  7: 'Food',
  8: 'Graphic Resources',
  9: 'Hobbies and Leisure',
  10: 'Industry',
  11: 'Landscapes',
  12: 'Lifestyle',
  13: 'People',
  14: 'Plants and Flowers',
  15: 'Culture and Religion',
  16: 'Science',
  17: 'Social Issues',
  18: 'Sports',
  19: 'Technology',
  20: 'Transport',
  21: 'Travel',
};

export interface MetadataSettings {
  minTitleWords: number;
  maxTitleWords: number;
  minKeywords: number;
  maxKeywords: number;
  minDescWords: number;
  maxDescWords: number;
  singleWordKeywords: boolean;
  silhouette: boolean;
  customPromptEnabled: boolean;
  customPrompt: string;
  transparentBackground: boolean;
  prohibitedWordsEnabled: boolean;
  customProhibitedWords: string;
}

export interface PromptSettings {
  similarityPercent: number;
  engine: PromptEngine;
  aspectRatio: PromptAspectRatio;
  customDirection: string;
}

export interface PlatformMetadataEntry {
  title: string;
  description: string;
  keywords: string[];
  category: string;
  categoryId?: string;
  releases?: string;
  country?: string;
  styleTags?: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MarketTrendInsight {
  analyzedPlatform: PlatformId;
  nicheSummary: string;
  buyerSearchIntent: string;
  topDownloadingTitlePatterns: string[];
  highDemandKeywords: string[];
  platformTip: string;
  sources: GroundingSource[];
}

export interface MetadataGenerationResult {
  marketInsights: MarketTrendInsight;
  platforms: Record<PlatformId, PlatformMetadataEntry>;
  removedProhibitedWords: string[];
}

export interface PromptGenerationResult {
  prompt: string;
  negativePrompt: string;
  similarityPercent: number;
  variationPercent: number;
  styleSummary: string;
  preservedCore80: string[];
  creativeShift20: string[];
  recommendedPlatforms: string[];
}

export interface UploadedAsset {
  id: string;
  filename: string;
  kind: AssetKind;
  sizeBytes: number;
  mimeType: string;
  previewUrl: string | null;
  normalizedBase64: string | null;
  normalizedMimeType: string | null;
  extractedTextHint?: string;
  status: 'queued' | 'analyzing' | 'done' | 'error';
  errorMessage?: string;
  metadataResult?: MetadataGenerationResult;
  promptResult?: PromptGenerationResult;
  variationCount: number;
}
