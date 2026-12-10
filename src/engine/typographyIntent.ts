import type { AiCreativeIntent, SceneEditPlan, TypographyIntentMode } from '../types';

const STOPWORDS = new Set([
  'aku', 'saya', 'gue', 'gua', 'kamu', 'anda', 'ini', 'itu', 'yang', 'dan', 'atau', 'di', 'ke', 'dari',
  'untuk', 'dengan', 'jadi', 'deh', 'dong', 'nih', 'sih', 'banget', 'rasanya', 'adalah', 'karena',
  'kalau', 'kalo', 'maka', 'the', 'and', 'or', 'to', 'for', 'with', 'from', 'this', 'that',
]);

// Negations & qualifiers MUST NEVER be stripped because they flip or bound meaning
const NEGATION_OR_QUALIFIER = new Set([
  'tidak', 'tak', 'bukan', 'jangan', 'tanpa', 'belum', 'hanya', 'cuma', 'enggak', 'gak', 'ga', 'kurang', 'nyaris',
  'not', 'never', 'no', 'without', 'only', 'don', 'dont', "don't", 'cant', "can't",
]);

const IMPACT_WORD = /\d+|%|roas|omset|cpa|ctr|macet|bukan|tidak|jangan|tanpa|belum|hanya|cuma|rugi|rahasia|trik|solusi|hasil|bukti|stop|klik|naik|profit|penting|kunci|konten|otomatis|strategi|validasi|jelas|capek|salah|cta/i;

export interface TypographyDecision {
  mode: TypographyIntentMode;
  emphasisText?: string;
  semanticPurpose?: string;
  importance: number;
  confidence: number;
  render: boolean;
  duplicationSimilarity: number;
  duplicationGuard: 'PASSED' | 'DOWNGRADED_TO_CAPTION_ONLY' | 'SUPPRESSED';
  suppressionReason?: string;
  densityReason?: string;
  rationale: string;
}

function normalizeWords(text: string = ''): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%' ]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((word) => word.length > 0);
}

function meaningfulWords(text: string = ''): string[] {
  return normalizeWords(text).filter((word) => !STOPWORDS.has(word) || NEGATION_OR_QUALIFIER.has(word));
}

export function calculateTypographySimilarity(candidate: string = '', caption: string = ''): number {
  const candidateWords = meaningfulWords(candidate);
  const captionWords = meaningfulWords(caption);
  if (candidateWords.length === 0 || captionWords.length === 0) return 0;

  const captionSet = new Set(captionWords);
  const overlap = candidateWords.filter((word) => captionSet.has(word)).length;
  return Number((overlap / Math.max(1, candidateWords.length)).toFixed(2));
}

function cleanPhrasePreservingQualifiers(text: string = ''): string {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compressEmphasisText(text: string = '', caption: string = '', isExplicitAiPhrase: boolean = false): string {
  const cleanedExplicit = cleanPhrasePreservingQualifiers(text);
  const rawTokens = normalizeWords(cleanedExplicit);

  // Preserve valid concise AI phrase intact (1-5 meaningful/clean words, <= 42 chars)
  if (isExplicitAiPhrase && rawTokens.length >= 1 && rawTokens.length <= 5 && cleanedExplicit.length <= 42) {
    return cleanedExplicit.toUpperCase();
  }

  const sourceTokens = rawTokens.length > 0 ? rawTokens : normalizeWords(caption);
  const filteredTokens = sourceTokens.filter((w) => !STOPWORDS.has(w) || NEGATION_OR_QUALIFIER.has(w));
  const working = filteredTokens.length > 0 ? filteredTokens : sourceTokens;
  if (working.length === 0) return '';

  if (working.length <= 5) {
    return working.join(' ').toUpperCase();
  }

  // Semantic compression (>5 words): keep negations/qualifiers + impact words in original narrative order
  const selected = working.filter(
    (word) => NEGATION_OR_QUALIFIER.has(word) || IMPACT_WORD.test(word)
  );
  if (selected.length >= 2 && selected.length <= 5) {
    return selected.join(' ').toUpperCase();
  }
  // Ensure negations stay anchored if truncating to 5 words
  const kept: string[] = [];
  for (const w of working) {
    if (kept.length < 5) {
      kept.push(w);
    }
  }
  return kept.join(' ').toUpperCase();
}

function fallbackModeForScene(scene: Partial<SceneEditPlan>, index: number, totalScenes: number): TypographyIntentMode {
  const role = scene.adRole || scene.role;
  if (role === 'cta' || index === totalScenes - 1) return 'CTA';
  if (role === 'proof') return 'CLAIM';
  if (index === 0 || role === 'hook') return 'SHORT_HEADLINE';
  if (role === 'problem' || role === 'agitate' || role === 'solution') return 'KEYWORD_EMPHASIS';
  return 'CAPTION_ONLY';
}

function modeAllowsEditorialTypography(mode: TypographyIntentMode): boolean {
  return !['CAPTION_ONLY', 'NONE'].includes(mode);
}

function hasStrongEditorialReason(scene: Partial<SceneEditPlan>, mode: TypographyIntentMode, importance: number, index: number, totalScenes: number): boolean {
  const role = scene.adRole || scene.role;
  return (
    index === 0 ||
    index === totalScenes - 1 ||
    role === 'hook' ||
    role === 'proof' ||
    role === 'cta' ||
    role === 'offer' ||
    mode === 'CLAIM' ||
    mode === 'METRIC' ||
    mode === 'CTA' ||
    importance >= 8
  );
}

export function resolveTypographyDecision(
  scene: Partial<SceneEditPlan>,
  index: number,
  totalScenes: number,
  previousScenes: Array<Partial<SceneEditPlan>> = []
): TypographyDecision {
  const aiIntent = scene.aiCreativeIntent?.typographyIntent;
  const fallbackMode = fallbackModeForScene(scene, index, totalScenes);
  let mode = aiIntent?.mode || fallbackMode;
  const importance = Math.max(0, Math.min(10, Number(aiIntent?.importance ?? scene.scores?.importance ?? (index === 0 ? 9 : 5))));
  const confidence = Math.max(0, Math.min(1, Number(aiIntent?.confidence ?? scene.aiCreativeIntent?.confidence ?? 0.65)));
  const caption = scene.caption || '';
  const hasExplicitAiEmphasis = Boolean(aiIntent?.emphasisText && aiIntent.emphasisText.trim().length > 0);
  const rawEmphasis = aiIntent?.emphasisText || scene.aiCreativeIntent?.focalMessage || scene.hookText || scene.headline || '';
  let emphasisText = compressEmphasisText(rawEmphasis, caption, hasExplicitAiEmphasis);
  const duplicationSimilarity = calculateTypographySimilarity(emphasisText, caption);
  let duplicationGuard: TypographyDecision['duplicationGuard'] = 'PASSED';
  let suppressionReason: string | undefined;
  let densityReason: string | undefined;

  if (!modeAllowsEditorialTypography(mode)) {
    return {
      mode,
      emphasisText: undefined,
      semanticPurpose: aiIntent?.semanticPurpose || 'caption_readability',
      importance,
      confidence,
      render: false,
      duplicationSimilarity,
      duplicationGuard: 'SUPPRESSED',
      suppressionReason: mode === 'NONE' ? 'AI typography intent selected NONE.' : 'AI typography intent selected CAPTION_ONLY.',
      rationale: aiIntent?.rationale || 'Caption alone carries this spoken message.',
    };
  }

  if (!emphasisText) {
    mode = 'CAPTION_ONLY';
    duplicationGuard = 'SUPPRESSED';
    suppressionReason = 'No meaningful semantic emphasis phrase could be extracted.';
  }

  const captionAllWords = normalizeWords(caption);
  const captionMeaningful = meaningfulWords(caption);
  const emphasisMeaningful = meaningfulWords(emphasisText);
  const exactVerbatimEcho =
    captionAllWords.length > 0 &&
    normalizeWords(emphasisText).join(' ') === captionAllWords.join(' ');
  const compressionRatio = emphasisMeaningful.length / Math.max(1, captionMeaningful.length);
  const isShortOrSingleWordCaption = captionAllWords.length <= 3 || captionMeaningful.length <= 2;
  const isFocusedKeywordOrMetric =
    (mode === 'KEYWORD_EMPHASIS' || mode === 'METRIC' || mode === 'CLAIM') &&
    emphasisMeaningful.length <= 2 &&
    captionMeaningful.length >= 4 &&
    compressionRatio <= 0.45;

  // Semantic Duplication Guard across short, single-word, and long captions (no minimum 4-word bypass):
  // - Any verbatim echo of the caption (e.g., "Tenang!" -> "TENANG") is redundant -> CAPTION_ONLY.
  // - Short/single-word captions with high overlap (>= 0.80) add zero extra editorial value -> CAPTION_ONLY.
  // - Longer captions where emphasis repeats >60% of meaningful caption tokens (>= 0.85 similarity) -> CAPTION_ONLY.
  // - Non-competing focused 1-2 word keyword/metric anchors extracted from 4+ meaningful words are preserved.
  if (!suppressionReason) {
    if (exactVerbatimEcho) {
      mode = 'CAPTION_ONLY';
      duplicationGuard = 'DOWNGRADED_TO_CAPTION_ONLY';
      suppressionReason = `Semantic duplication guard: emphasis repeats caption verbatim (${duplicationSimilarity}).`;
    } else if (isShortOrSingleWordCaption && duplicationSimilarity >= 0.8) {
      mode = 'CAPTION_ONLY';
      duplicationGuard = 'DOWNGRADED_TO_CAPTION_ONLY';
      suppressionReason = `Semantic duplication guard: short/single-word caption already carries this exact message (${duplicationSimilarity}).`;
    } else if (!isFocusedKeywordOrMetric && duplicationSimilarity >= 0.85 && compressionRatio > 0.6) {
      mode = 'CAPTION_ONLY';
      duplicationGuard = 'DOWNGRADED_TO_CAPTION_ONLY';
      suppressionReason = `Semantic duplication guard: emphasis overlaps caption too closely (${duplicationSimilarity}).`;
    }
  }

  const previousRendered = previousScenes.filter((prev) =>
    prev.typographyMode &&
    !['CAPTION_ONLY', 'NONE'].includes(prev.typographyMode) &&
    !prev.typographySuppressionReason
  );
  const prev = previousScenes[previousScenes.length - 1];
  const previousWasEditorial = Boolean(
    prev?.typographyMode &&
    !['CAPTION_ONLY', 'NONE'].includes(prev.typographyMode) &&
    !prev.typographySuppressionReason
  );
  const projectedDensity = (previousRendered.length + (modeAllowsEditorialTypography(mode) && !suppressionReason ? 1 : 0)) / Math.max(1, totalScenes);
  const strongReason = hasStrongEditorialReason(scene, mode, importance, index, totalScenes);
  if (!suppressionReason && previousWasEditorial && !strongReason) {
    mode = 'CAPTION_ONLY';
    duplicationGuard = 'SUPPRESSED';
    densityReason = 'Typography density guard: prevented consecutive editorial typography without strong scene reason.';
    suppressionReason = densityReason;
  } else if (!suppressionReason && projectedDensity > 0.55 && !strongReason && scene.aiCreativeIntent?.restraintRecommended) {
    mode = 'CAPTION_ONLY';
    duplicationGuard = 'SUPPRESSED';
    densityReason = `Typography density guard: projected editorial density ${Math.round(projectedDensity * 100)}% with restraint recommended.`;
    suppressionReason = densityReason;
  }

  const render = modeAllowsEditorialTypography(mode) && !suppressionReason;
  if (!render) {
    emphasisText = undefined;
  }

  return {
    mode,
    emphasisText,
    semanticPurpose: aiIntent?.semanticPurpose || (render ? 'selective_editorial_emphasis' : 'caption_readability'),
    importance,
    confidence,
    render,
    duplicationSimilarity,
    duplicationGuard,
    suppressionReason,
    densityReason,
    rationale: aiIntent?.rationale || (render ? 'Deterministic typography guard approved concise editorial emphasis.' : 'Caption-only delivery is clearer for this scene.'),
  };
}
