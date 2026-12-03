import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  ExportFormat,
  GroundingSource,
  MetadataGenerationResult,
  MetadataSettings,
  PlatformId,
  PlatformMetadataEntry,
  PromptGenerationResult,
  PromptSettings,
} from './src/types/studio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const MODEL_CHAIN = [PRIMARY_MODEL, FALLBACK_MODEL] as const;

const ALL_PLATFORMS: PlatformId[] = [
  'General',
  'AdobeStock',
  'Magnific',
  'Shutterstock',
  'Vecteezy',
  'Depositphotos',
  '123RF',
  'Dreamstime',
];

const DEFAULT_TRADEMARKS = [
  'nike',
  'adidas',
  'apple',
  'iphone',
  'ipad',
  'macbook',
  'samsung',
  'disney',
  'marvel',
  'pixar',
  'coca-cola',
  'coca cola',
  'pepsi',
  'gucci',
  'louis vuitton',
  'chanel',
  'rolex',
  'mercedes',
  'bmw',
  'ferrari',
  'lamborghini',
  'tesla',
  'google',
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'netflix',
  'amazon',
  'adobe',
  'photoshop',
  'illustrator',
  'shutterstock',
  'vecteezy',
  'depositphotos',
  'dreamstime',
  '123rf',
  'canon',
  'nikon',
  'sony',
  'starbucks',
  'mcdonalds',
  'lego',
  'pokemon',
  'nintendo',
  'playstation',
  'xbox',
];

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Metadata engine is temporarily unavailable. Please try again shortly.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseInnerErrorText(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) return String(parsed.error.message);
    if (parsed?.message) return String(parsed.message);
  } catch {
    // Not raw JSON
  }
  return raw;
}

function getReadableErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const clean = parseInnerErrorText(raw);

  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Generation request could not be authorized. Please try again shortly.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Service is handling high volume. Please retry in a few seconds.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.toLowerCase().includes('high demand')) {
    return {
      status: 503,
      message:
        'AI servers are briefly busy due to high demand. Please click Process All or Retry in a few seconds.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini model was not found. Please verify model configuration.',
    };
  }
  return {
    status: 500,
    message: clean || 'Unexpected server error while contacting Gemini.',
  };
}

function isTransientOrBusyError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('deadline') ||
    msg.includes('timeout')
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  buildRequest: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  let lastError: unknown;

  for (const model of MODEL_CHAIN) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent(buildRequest(model));
      } catch (err) {
        lastError = err;
        if (!isTransientOrBusyError(err)) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 450 : 900));
      }
    }
  }

  throw lastError;
}

function sanitizeText(
  text: string,
  prohibitedList: string[],
  removedTracker: Set<string>,
  removeCommas = false
): string {
  let result = (text || '').replace(/\s+/g, ' ').trim();
  if (prohibitedList.length > 0) {
    for (const word of prohibitedList) {
      if (!word) continue;
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
      if (regex.test(result)) {
        removedTracker.add(word);
        result = result.replace(regex, '').replace(/\s+/g, ' ').trim();
      }
    }
  }
  if (removeCommas) {
    result = result.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return result;
}

function sanitizeKeywords(
  keywords: string[],
  settings: MetadataSettings,
  maxAllowed: number,
  prohibitedList: string[],
  removedTracker: Set<string>
): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const rawKw of keywords || []) {
    const pieces = settings.singleWordKeywords
      ? rawKw.split(/[\s,/_-]+/)
      : [rawKw];

    for (const piece of pieces) {
      const kw = piece
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!kw || kw.length < 2) continue;

      if (settings.prohibitedWordsEnabled && prohibitedList.length > 0) {
        const hit = prohibitedList.find(
          (bad) => kw === bad || kw.split(' ').includes(bad)
        );
        if (hit) {
          removedTracker.add(hit);
          continue;
        }
      }

      if (!seen.has(kw)) {
        seen.add(kw);
        cleaned.push(kw);
      }
      if (cleaned.length >= Math.min(settings.maxKeywords, maxAllowed)) {
        break;
      }
    }
    if (cleaned.length >= Math.min(settings.maxKeywords, maxAllowed)) {
      break;
    }
  }

  return cleaned;
}

function clampWords(text: string, maxWords: number, maxChars: number): string {
  const words = text.split(/\s+/).filter(Boolean);
  let trimmed = words.slice(0, maxWords).join(' ');
  if (trimmed.length > maxChars) {
    trimmed = trimmed.slice(0, maxChars).replace(/\s+\S*$/, '').trim();
  }
  return trimmed;
}

function buildProhibitedList(settings: MetadataSettings): string[] {
  if (!settings.prohibitedWordsEnabled) return [];
  const custom = (settings.customProhibitedWords || '')
    .split(/[\n,]+/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_TRADEMARKS, ...custom]));
}

function extractGroundingSources(response: {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  }>;
}): GroundingSource[] {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri;
    const title = chunk.web?.title || uri;
    if (uri && !seen.has(uri)) {
      seen.add(uri);
      sources.push({ uri, title: title || 'Market Source' });
    }
    if (sources.length >= 5) break;
  }
  return sources;
}

function safeParseJson<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(fenced) as T;
}

const platformEntrySchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    category: { type: Type.STRING },
    categoryId: { type: Type.STRING },
    releases: { type: Type.STRING },
    country: { type: Type.STRING },
    styleTags: { type: Type.STRING },
  },
  required: ['title', 'description', 'keywords', 'category'],
};

const metadataResponseSchema = {
  type: Type.OBJECT,
  properties: {
    marketInsights: {
      type: Type.OBJECT,
      properties: {
        nicheSummary: { type: Type.STRING },
        buyerSearchIntent: { type: Type.STRING },
        topDownloadingTitlePatterns: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        highDemandKeywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        platformTip: { type: Type.STRING },
      },
      required: [
        'nicheSummary',
        'buyerSearchIntent',
        'topDownloadingTitlePatterns',
        'highDemandKeywords',
        'platformTip',
      ],
    },
    platforms: {
      type: Type.OBJECT,
      properties: {
        General: platformEntrySchema,
        AdobeStock: platformEntrySchema,
        Magnific: platformEntrySchema,
        Shutterstock: platformEntrySchema,
        Vecteezy: platformEntrySchema,
        Depositphotos: platformEntrySchema,
        '123RF': platformEntrySchema,
        Dreamstime: platformEntrySchema,
      },
      required: ALL_PLATFORMS,
    },
  },
  required: ['marketInsights', 'platforms'],
};

const promptResponseSchema = {
  type: Type.OBJECT,
  properties: {
    prompt: { type: Type.STRING },
    negativePrompt: { type: Type.STRING },
    styleSummary: { type: Type.STRING },
    preservedCore80: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    creativeShift20: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    recommendedPlatforms: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'prompt',
    'negativePrompt',
    'styleSummary',
    'preservedCore80',
    'creativeShift20',
    'recommendedPlatforms',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: PRIMARY_MODEL, fallbackModel: FALLBACK_MODEL });
  });

  app.post('/api/metadata/generate', async (req, res) => {
    try {
      const {
        filename,
        kind,
        exportFormat = 'None',
        imageBase64,
        mimeType,
        extractedTextHint,
        activePlatform,
        settings: rawSettings,
      } = req.body as {
        filename: string;
        kind: 'image' | 'vector' | 'video';
        exportFormat?: ExportFormat;
        imageBase64?: string | null;
        mimeType?: string | null;
        extractedTextHint?: string;
        activePlatform: PlatformId;
        settings: MetadataSettings;
      };

      if (!filename || !rawSettings || !activePlatform) {
        return res.status(400).json({ error: 'Missing required filename, platform, or settings.' });
      }

      const settings: MetadataSettings = {
        ...rawSettings,
        minTitleWords: Math.min(rawSettings.minTitleWords, rawSettings.maxTitleWords),
        maxTitleWords: Math.max(rawSettings.minTitleWords, rawSettings.maxTitleWords),
        minKeywords: Math.min(rawSettings.minKeywords, rawSettings.maxKeywords),
        maxKeywords: Math.max(rawSettings.minKeywords, rawSettings.maxKeywords),
        minDescWords: Math.min(rawSettings.minDescWords, rawSettings.maxDescWords),
        maxDescWords: Math.max(rawSettings.minDescWords, rawSettings.maxDescWords),
      };

      const ai = getGeminiClient();

      const visualParts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> =
        [];
      if (imageBase64 && mimeType) {
        visualParts.push({
          inlineData: {
            mimeType,
            data: imageBase64,
          },
        });
      }

      const targetFormatHint =
        exportFormat === 'EPS'
          ? 'Target Submission Format: EPS Vector File (uploaded preview represents scalable EPS vector artwork).'
          : exportFormat === 'AI'
            ? 'Target Submission Format: Adobe Illustrator (.AI) Vector File (uploaded preview represents scalable AI vector artwork).'
            : '';

      const fileContext = [
        `Original filename: "${filename}"`,
        `Asset media type: ${exportFormat !== 'None' ? 'vector' : kind}`,
        targetFormatHint,
        extractedTextHint ? `Embedded file metadata/header clues: ${extractedTextHint}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const researchBrief =
        'Direct commercial microstock SEO analysis modeled on top-downloading marketplace buyer search patterns.';
      const groundingSources: GroundingSource[] = [];

      // Stage 2: Strict structured JSON output tailored for ALL 8 platforms with automatic model fallback
      const toggleRules = [
        `- Title length MUST be between ${settings.minTitleWords} and ${settings.maxTitleWords} words.`,
        `- Description length MUST be between ${settings.minDescWords} and ${settings.maxDescWords} words.`,
        `- Keywords count MUST be between ${settings.minKeywords} and ${settings.maxKeywords} unique keywords, ordered STRICTLY from highest commercial search priority (top 10 most critical) to supporting conceptual tags.`,
        settings.singleWordKeywords
          ? '- SINGLE WORD KEYWORDS MODE IS ON: Every single keyword MUST be strictly ONE single English word (zero spaces, no two-word phrases).'
          : '- Mix high-converting single words and concise 2-word buyer search phrases where natural.',
        settings.silhouette
          ? '- SILHOUETTE MODE IS ON: Explicitly emphasize silhouette styling in title, description, and top keywords (silhouette, black, shadow, outline, vector, icon).'
          : '',
        settings.transparentBackground
          ? '- TRANSPARENT BACKGROUND MODE IS ON: Every title MUST naturally include "isolated on transparent background" (e.g., "... isolated on transparent background") and top keywords MUST include transparent, background, isolated, png, cutout.'
          : '',
        exportFormat !== 'None'
          ? `- VECTOR EXPORT FORMAT (${exportFormat}) IS ACTIVE: Treat this asset as a scalable vector graphic and include vector/illustration/graphic relevance where appropriate.`
          : '',
        settings.prohibitedWordsEnabled
          ? `- PROHIBITED WORDS FILTER IS ON: NEVER include brand names, logos, trademarked names, copyrighted characters, camera brands, or agency names. Also strictly avoid: ${settings.customProhibitedWords || 'any trademarks'}.`
          : '',
        settings.customPromptEnabled && settings.customPrompt.trim()
          ? `- USER CUSTOM PROMPT / TOPIC (MANDATORY HIGH PRIORITY): Incorporate "${settings.customPrompt.trim()}" naturally into EVERY title, description, and top keywords.`
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const synthesisPrompt = `Using both the attached asset and the live market research below, generate high-converting, top-downloading microstock metadata for ALL 8 platforms simultaneously, with special depth modeled on ${activePlatform} top-downloaded files.

${fileContext}

=== LIVE PLATFORM TOP-DOWNLOAD RESEARCH BRIEF ===
${researchBrief}

=== STRICT USER CONSTRAINTS ===
${toggleRules}

=== PLATFORM-SPECIFIC FORMATTING RULES ===
1. AdobeStock:
   - title: Natural buyer-search sentence, NO COMMAS, max 200 chars, ${settings.minTitleWords}-${settings.maxTitleWords} words.
   - description: Clean commercial summary (${settings.minDescWords}-${settings.maxDescWords} words) for reference.
   - keywords: Between ${settings.minKeywords} and ${Math.min(settings.maxKeywords, 49)} keywords; first 10 keywords MUST match the highest commercial buyer queries and words in the title.
   - categoryId: Exact Adobe Stock numeric ID as string from "1" to "21" (1=Animals, 2=Buildings and Architecture, 3=Business, 4=Drinks, 5=The Environment, 6=States of Mind, 7=Food, 8=Graphic Resources, 9=Hobbies and Leisure, 10=Industry, 11=Landscapes, 12=Lifestyle, 13=People, 14=Plants and Flowers, 15=Culture and Religion, 16=Science, 17=Social Issues, 18=Sports, 19=Technology, 20=Transport, 21=Travel).
   - category: Matching Adobe Stock category name.
   - releases: Leave empty string "" unless clearly requiring model/property release note.
2. Shutterstock:
   - title: Concise commercial headline (${settings.minTitleWords}-${settings.maxTitleWords} words).
   - description: Strong Shutterstock buyer-intent caption (${settings.minDescWords}-${settings.maxDescWords} words, max 200 chars).
   - category: Two best Shutterstock categories comma-separated.
   - categoryId: Matching Shutterstock category string.
3. Vecteezy:
   - Tailored for design/vector/creative downloaders, clean title + contextual description + design-use keywords.
4. Depositphotos:
   - Commercial editorial/advertising buyer title + rich description + ranked keywords.
5. 123RF:
   - title: Concise English title strictly under 150 chars (${settings.minTitleWords}-${settings.maxTitleWords} words).
   - country: Empty string "" unless an unmistakable real country/landmark is depicted.
6. Dreamstime:
   - Natural descriptive title (avoid keyword stuffing) + clean detailed description + relevant category name.
7. Magnific:
   - Emphasizes hyper-detail, lighting, texture, aesthetic finish, and Freepik/Magnific upscaled commercial quality; include comma-separated styleTags.
8. General:
   - Balanced universal commercial stock metadata suitable for any agency.

Ensure each platform entry is genuinely tuned to how top-downloaded files perform on THAT platform. Return valid JSON matching the exact schema.`;

      const structuredResp = await generateWithModelFallback(ai, (model) => ({
        model,
        contents: {
          parts: [...visualParts, { text: synthesisPrompt }],
        },
        config: {
          systemInstruction:
            'You are an elite microstock SEO metadata architect. Produce accurate, commercially high-converting, trademark-safe English metadata strictly adhering to word-count bounds and platform CSV rules.',
          responseMimeType: 'application/json',
          responseSchema: metadataResponseSchema,
          ...(model === PRIMARY_MODEL
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      }));

      const parsed = safeParseJson<{
        marketInsights: Omit<MetadataGenerationResult['marketInsights'], 'analyzedPlatform' | 'sources'>;
        platforms: Record<PlatformId, PlatformMetadataEntry>;
      }>(structuredResp.text || '{}');

      const prohibitedList = buildProhibitedList(settings);
      const removedTracker = new Set<string>();

      const maxCharMap: Record<PlatformId, number> = {
        General: 200,
        AdobeStock: 200,
        Magnific: 180,
        Shutterstock: 200,
        Vecteezy: 160,
        Depositphotos: 180,
        '123RF': 150,
        Dreamstime: 180,
      };

      const maxKwMap: Record<PlatformId, number> = {
        General: 50,
        AdobeStock: 49,
        Magnific: 45,
        Shutterstock: 50,
        Vecteezy: 50,
        Depositphotos: 50,
        '123RF': 50,
        Dreamstime: 50,
      };

      const cleanedPlatforms = {} as Record<PlatformId, PlatformMetadataEntry>;

      for (const pid of ALL_PLATFORMS) {
        const entry = parsed.platforms?.[pid] || parsed.platforms?.General;
        const removeCommas = pid === 'AdobeStock';
        const cleanTitle = clampWords(
          sanitizeText(entry?.title || filename, prohibitedList, removedTracker, removeCommas),
          settings.maxTitleWords,
          maxCharMap[pid]
        );
        const cleanDesc = clampWords(
          sanitizeText(entry?.description || cleanTitle, prohibitedList, removedTracker, false),
          settings.maxDescWords,
          pid === 'Shutterstock' ? 200 : 400
        );
        const cleanKeywords = sanitizeKeywords(
          entry?.keywords || [],
          settings,
          maxKwMap[pid],
          prohibitedList,
          removedTracker
        );

        cleanedPlatforms[pid] = {
          title: cleanTitle,
          description: cleanDesc,
          keywords: cleanKeywords,
          category: (entry?.category || 'Graphic Resources').trim(),
          categoryId:
            pid === 'AdobeStock'
              ? String(entry?.categoryId || '8').replace(/[^0-9]/g, '') || '8'
              : entry?.categoryId || entry?.category || '',
          releases: entry?.releases || '',
          country: entry?.country || '',
          styleTags: entry?.styleTags || '',
        };
      }

      const result: MetadataGenerationResult = {
        marketInsights: {
          analyzedPlatform: activePlatform,
          nicheSummary: parsed.marketInsights?.nicheSummary || '',
          buyerSearchIntent: parsed.marketInsights?.buyerSearchIntent || '',
          topDownloadingTitlePatterns: parsed.marketInsights?.topDownloadingTitlePatterns || [],
          highDemandKeywords: parsed.marketInsights?.highDemandKeywords || [],
          platformTip: parsed.marketInsights?.platformTip || '',
          sources: groundingSources,
        },
        platforms: cleanedPlatforms,
        removedProhibitedWords: Array.from(removedTracker),
      };

      return res.json(result);
    } catch (err) {
      const { status, message } = getReadableErrorMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/prompt/generate', async (req, res) => {
    try {
      const {
        filename,
        imageBase64,
        mimeType,
        extractedTextHint,
        promptSettings,
        variationCount,
        previousTwist,
      } = req.body as {
        filename: string;
        imageBase64?: string | null;
        mimeType?: string | null;
        extractedTextHint?: string;
        promptSettings: PromptSettings;
        variationCount?: number;
        previousTwist?: string[];
      };

      if (!filename || !promptSettings) {
        return res.status(400).json({ error: 'Missing required filename or prompt settings.' });
      }

      const ai = getGeminiClient();

      const similarity = Math.min(95, Math.max(50, Number(promptSettings.similarityPercent || 80)));
      const variation = 100 - similarity;

      const visualParts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> =
        [];
      if (imageBase64 && mimeType) {
        visualParts.push({
          inlineData: {
            mimeType,
            data: imageBase64,
          },
        });
      }

      const engineGuidance: Record<PromptSettings['engine'], string> = {
        'General Stock AI':
          'Write a crisp, highly descriptive natural-language commercial stock image prompt suitable for any modern image generator.',
        'Midjourney v6':
          'Write a vivid, comma-structured Midjourney v6 prompt with camera, lens, lighting, texture, and composition descriptors (end with clean --ar parameter if aspect ratio is specified, and --v 6.1 --style raw).',
        'Flux / Magnific':
          'Write a hyper-detailed, photorealistic natural-language prompt optimized for Flux / Magnific upscaling with precise micro-textures, lighting physics, material details, and depth of field.',
        'Adobe Firefly':
          'Write a clean, copyright-safe, brand-free commercial stock prompt in clear descriptive English optimized for Adobe Firefly commercial stock generation.',
      };

      const aspectRule =
        promptSettings.aspectRatio && promptSettings.aspectRatio !== 'Auto'
          ? `Target aspect ratio: ${promptSettings.aspectRatio}.`
          : 'Match the natural framing proportions of the reference design.';

      const freshTwistRule =
        variationCount && variationCount > 0
          ? `This is variation pass #${variationCount + 1}. Choose a DIFFERENT ${variation}% creative twist than these previous shifts: ${(previousTwist || []).join('; ')}.`
          : '';

      const promptRequest = `You are a master AI Art Director for commercial microstock creators.
Analyze the attached reference design (filename: "${filename}"${extractedTextHint ? `, hints: ${extractedTextHint}` : ''}).

CRITICAL RULE — ${similarity}% / ${variation}% SIMILARITY-VARIATION BALANCE:
- Do NOT recreate a 100% identical clone of the reference image!
- KEEP ~${similarity}% of the core visual DNA: main subject concept, commercial marketability, layout structure, primary artistic medium/style, and overall visual harmony.
- INTRODUCE ~${variation}% subtle, intentional creative variation so the resulting image feels freshly designed and copyright-safe: for example, shift camera perspective slightly, adjust secondary color accents or lighting warmth/direction, swap minor props or background textures, or refine geometric/composition details.
- NEVER copy any trademarks, logos, watermarks, signatures, or identifiable faces.

Target generator style: ${promptSettings.engine}
${engineGuidance[promptSettings.engine]}
${aspectRule}
${promptSettings.customDirection?.trim() ? `Extra user creative direction: ${promptSettings.customDirection.trim()}` : ''}
${freshTwistRule}

Return strictly valid JSON with:
- prompt: Complete ready-to-paste image generation prompt applying the ${similarity}%/${variation}% balance.
- negativePrompt: Concise comma-separated negative prompt to prevent artifacts, watermarks, or unwanted clutter.
- styleSummary: Short 1-line summary of the visual style and commercial genre.
- preservedCore80: 3-4 concise bullet points explaining the ${similarity}% core design DNA kept from the reference.
- creativeShift20: 3-4 concise bullet points explaining the exact ${variation}% subtle changes introduced so it is not a 100% clone.
- recommendedPlatforms: 2-4 stock platforms where images from this prompt will sell best (e.g., AdobeStock, Shutterstock, Vecteezy, Magnific).`;

      const response = await generateWithModelFallback(ai, (model) => ({
        model,
        contents: {
          parts: [...visualParts, { text: promptRequest }],
        },
        config: {
          systemInstruction:
            'You craft commercial-grade, trademark-free AI image prompts that preserve ~80% of a reference design aesthetic while introducing ~20% fresh creative differentiation.',
          responseMimeType: 'application/json',
          responseSchema: promptResponseSchema,
          ...(model === PRIMARY_MODEL
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      }));

      const parsed = safeParseJson<
        Omit<PromptGenerationResult, 'similarityPercent' | 'variationPercent'>
      >(response.text || '{}');

      const result: PromptGenerationResult = {
        prompt: parsed.prompt || '',
        negativePrompt:
          parsed.negativePrompt ||
          'watermark, logo, text, signature, blurry, low resolution, deformed, duplicate artifacts',
        similarityPercent: similarity,
        variationPercent: variation,
        styleSummary: parsed.styleSummary || 'Commercial Stock Design',
        preservedCore80: parsed.preservedCore80 || [],
        creativeShift20: parsed.creativeShift20 || [],
        recommendedPlatforms: parsed.recommendedPlatforms || ['AdobeStock', 'Shutterstock'],
      };

      return res.json(result);
    } catch (err) {
      const { status, message } = getReadableErrorMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JN JIBON AHMED Metadata Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
