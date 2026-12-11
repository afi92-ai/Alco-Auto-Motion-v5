import {
  CaptionMode,
  CaptionPreset,
  WordTiming,
  MarketingCategory,
  ContentRole,
  CaptionGrammarType,
  SpeechTimingSource,
  CaptionTimingValidationResult,
} from '../types';
import { sanitizeCaptionText } from '../utils/headlineSanitizer';

// Stopwords in Indonesian and English that should NEVER be highlighted
const STOPWORDS = new Set([
  // Indonesian common words & particles without marketing/semantic power
  'YANG', 'DAN', 'DI', 'KE', 'DARI', 'INI', 'ITU', 'DENGAN', 'UNTUK', 'PADA', 'ADALAH',
  'SEBAGAI', 'KARENA', 'JIKA', 'KALAU', 'MAKA', 'BISA', 'AKAN', 'SUDAH', 'TELAH',
  'SAYA', 'KAMU', 'MEREKA', 'KITA', 'KAMI', 'DIA', 'KAU', 'MU', 'NYA', 'KU',
  'ATAU', 'SAAT', 'JUGA', 'BAHWA', 'TAPI', 'LAGI', 'BIAR', 'AGAR', 'PUN', 'KOK',
  'SIH', 'DONG', 'NIH', 'TUH', 'YA', 'YAH', 'ADA', 'OLEH', 'SAMPAI', 'TENTANG',
  'SEPERTI', 'KEMUDIAN', 'LALU', 'HANYA', 'CUMA', 'SIAPA', 'APA', 'KAPAN', 'KENAPA',
  'MENGAPA', 'BAGAIMANA', 'NAH', 'JADI', 'BIASA', 'BIASANYA', 'HAL', 'ORANG', 'BAGI',
  'MASIH', 'BELUM', 'PERNAH', 'TERUS', 'TERSEBUT', 'TERLALU', 'SANGAT', 'BEGITU',
  // English stopwords
  'THE', 'AND', 'OR', 'BUT', 'IF', 'BECAUSE', 'AS', 'AT', 'BY', 'FOR', 'WITH',
  'ABOUT', 'AGAINST', 'BETWEEN', 'INTO', 'THROUGH', 'DURING', 'BEFORE', 'AFTER',
  'ABOVE', 'BELOW', 'TO', 'FROM', 'UP', 'DOWN', 'IN', 'OUT', 'ON', 'OFF', 'OVER',
  'UNDER', 'AGAIN', 'FURTHER', 'THEN', 'ONCE', 'HERE', 'THERE', 'WHEN', 'WHERE',
  'WHY', 'HOW', 'ALL', 'ANY', 'BOTH', 'EACH', 'FEW', 'MORE', 'MOST', 'OTHER',
  'SOME', 'SUCH', 'NO', 'NOR', 'NOT', 'ONLY', 'OWN', 'SAME', 'SO', 'THAN',
  'TOO', 'VERY', 'S', 'T', 'CAN', 'WILL', 'JUST', 'DON', 'DOES', 'DID', 'SHOULD', 'NOW',
  'IS', 'ARE', 'WAS', 'WERE', 'BE', 'BEEN', 'BEING'
]);

// Semantic category maps for high-performance visual anchors in marketing short videos
const PROBLEM_WORDS = new Set([
  'JANGAN', 'STOP', 'SALAH', 'FATAL', 'BUANG', 'BAKAR', 'RUGI', 'BONCOS', 'PUSING',
  'STUCK', 'GAGAL', 'SUSAH', 'LELAH', 'RIBET', 'LAMA', 'HANCUR', 'MISTAKE', "DON'T", 'NEVER',
  'JELEK', 'DULU', 'SUSAHNYA', 'MAHAL', 'DROP', 'DROPNYA'
]);

const BENEFIT_RESULT_WORDS = new Set([
  'ROAS', '5X', '10X', '2X', '3X', '90%', '100%', 'OMSET', 'JUTA', 'RIBU', 'MELESAT',
  'HASIL', 'BUKTI', 'CLOSING', 'PROFIT', 'BERHASIL', 'WIN', 'TEMBUS', 'CONVERSION',
  'NAIK', 'UNTUNG', 'MELEJIT', 'LAKU', 'AUTO', 'SUKSES'
]);

const OFFER_MECHANISM_WORDS = new Set([
  'RAHASIA', 'VALIDASI', 'RISET', 'PRODUK', 'MODUL', 'OFFER', 'SOLUSINYA', 'SOLUSI', 'TEMPLATE',
  'BLUEPRINT', 'FRAMEWORK', 'KUNCINYA', 'TERNYATA', 'METODE', 'RUMUS', 'SISTEM', 'ALCO',
  'FORMULA', 'OTOMATIS', 'PRAKTIS', 'KILAT', 'TRIK', 'RAPI', 'HEMAT', 'CEPAT', 'MUDAH'
]);

const URGENCY_CTA_WORDS = new Set([
  'KLIK', 'LINK', 'BIO', 'KERANJANG', 'KUNING', 'DISKON', 'GRATIS', 'BURUAN',
  'CEPAT', 'KILAT', 'SEKARANG', 'DAFTAR', 'CHECKOUT', 'NOW', 'AMANKAN', 'GABUNG', 'PAKAI', 'AMBIL'
]);

const METRIC_UNIT_WORDS = new Set([
  'PERSEN', '%', 'JUTA', 'RIBU', 'MILYAR', 'JT', 'RB', 'KALI', 'X', 'LIPAT', 'K', 'M', 'B'
]);

/**
 * Classifies a word into a marketing token category
 */
export function classifyMarketingToken(word: string, sceneRole?: ContentRole): MarketingCategory {
  const clean = word.toUpperCase().replace(/[^A-Z0-9%]/g, '');

  if (BENEFIT_RESULT_WORDS.has(clean) || /\d+%|\d+X|\d+JUTA|ROAS|OMSET|PROFIT/i.test(clean)) {
    return 'benefit_result';
  }
  if (PROBLEM_WORDS.has(clean)) {
    return 'problem';
  }
  if (OFFER_MECHANISM_WORDS.has(clean)) {
    return 'offer_mechanism';
  }
  if (URGENCY_CTA_WORDS.has(clean)) {
    return 'urgency_cta';
  }

  // If word has digits or percentage, classify as benefit_result/metric
  if (/\d/.test(clean) || clean.includes('%')) {
    return 'benefit_result';
  }

  // Fallback to scene role defaults only if word is a concrete semantic token (not generic stopword)
  if (sceneRole === 'problem' && PROBLEM_WORDS.has(clean)) return 'problem';
  if (sceneRole === 'proof' && (BENEFIT_RESULT_WORDS.has(clean) || METRIC_UNIT_WORDS.has(clean))) return 'benefit_result';
  if (sceneRole === 'solution' && OFFER_MECHANISM_WORDS.has(clean)) return 'offer_mechanism';
  if (sceneRole === 'cta' && URGENCY_CTA_WORDS.has(clean)) return 'urgency_cta';

  return 'general';
}

/**
 * Step 9.2: Semantic Power Highlight Word Selection & Density Control
 * Prioritizes numbers, nominals, percentages, metrics, results, benefits, pain points, urgency, CTA.
 * Eliminates stopwords and common low-information words.
 *
 * Example:
 * "Omset naik 37 persen" -> Highlight ideal: "37 persen" (Bukan: "Omset naik")
 *
 * Density rules:
 * - LOW intensity: clean verbatim caption, minimal emphasis (0, or max 1 if concrete metric/number exists).
 * - MEDIUM intensity: max 1 emphasis if truly relevant (score >= 55).
 * - HIGH intensity: 1-3 power words (max 3), preserving transcript word order.
 */
export function extractPowerHighlightWords(
  text: string,
  maxWords: number = 2,
  intensity?: 'LOW' | 'MEDIUM' | 'HIGH',
  speechWordsPerSec?: number
): string[] {
  const cleaned = (text || '').replace(/[^a-zA-Z0-9%\s]/g, ' ');
  const rawWords = cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 1);

  if (rawWords.length === 0) return [];

  const upperWords = rawWords.map((w) => w.toUpperCase());

  // 1. Semantic Scoring Pass with Compound-Metric Detection
  const scores: number[] = new Array(upperWords.length).fill(0);

  for (let i = 0; i < upperWords.length; i++) {
    const w = upperWords[i];
    const isStopword = STOPWORDS.has(w);

    if (isStopword) {
      scores[i] = -999;
      continue;
    }

    const isDirectNumber = /^\d+([.,]\d+)?%?$/.test(w) || /^\d+X$/i.test(w) || /^RP\d+/i.test(w) || /^\$\d+/i.test(w) || /^\d+JT$/i.test(w) || /^\d+RB$/i.test(w);
    const nextWord = upperWords[i + 1] || '';
    const prevWord = upperWords[i - 1] || '';

    // Check for number + unit compound (e.g. "37 persen", "100 juta", "5x lipat", "rp 500 ribu")
    const isNumberFollowedByUnit = /^\d+([.,]\d+)?$/.test(w) && METRIC_UNIT_WORDS.has(nextWord);
    const isUnitPrecededByNumber = METRIC_UNIT_WORDS.has(w) && /^\d+([.,]\d+)?$/.test(prevWord);

    if (isNumberFollowedByUnit) {
      scores[i] = 110; // Number in compound gets highest priority
      continue;
    }
    if (isUnitPrecededByNumber) {
      scores[i] = 105; // Unit in compound gets near-highest priority
      continue;
    }

    if (isDirectNumber) {
      scores[i] = 100;
      continue;
    }

    // Check compound CTA (e.g. "KLIK LINK", "KERANJANG KUNING")
    if (w === 'KLIK' && nextWord === 'LINK') {
      scores[i] = 85;
      continue;
    }
    if (w === 'LINK' && prevWord === 'KLIK') {
      scores[i] = 80;
      continue;
    }

    // Specific marketing semantic categories with impact weighting
    const HIGH_IMPACT_TERMS = new Set(['BONCOS', 'RUGI', 'FATAL', 'GAGAL', 'HANCUR', 'PROFIT', 'ROAS', 'OMSET', 'CLOSING', 'SUKSES', 'DISKON', 'GRATIS', 'RAHASIA', 'SEKARANG']);
    if (HIGH_IMPACT_TERMS.has(w)) {
      scores[i] = 78;
    } else if (BENEFIT_RESULT_WORDS.has(w)) {
      scores[i] = 70;
    } else if (PROBLEM_WORDS.has(w)) {
      scores[i] = 68;
    } else if (OFFER_MECHANISM_WORDS.has(w)) {
      scores[i] = 65;
    } else if (URGENCY_CTA_WORDS.has(w)) {
      scores[i] = 62;
    } else if (METRIC_UNIT_WORDS.has(w)) {
      scores[i] = 50;
    } else if (w.length >= 4 && !STOPWORDS.has(w)) {
      scores[i] = 20; // Generic word without verified semantic weight
    } else {
      scores[i] = 0;
    }
  }

  // 2. Density & Intensity Quota Pass
  const targetIntensity = intensity || 'MEDIUM';

  // In dense speech (> 3.0 words/sec), decrease max emphasis to prevent visual flutter
  let effectiveMaxWords = Math.min(3, Math.max(1, maxWords));
  if (typeof speechWordsPerSec === 'number' && speechWordsPerSec > 3.0 && effectiveMaxWords > 1) {
    effectiveMaxWords = Math.max(1, effectiveMaxWords - 1);
  }

  // LOW intensity: Clean verbatim caption default
  // Only allow highlight if there's a concrete metric/number (score >= 90)
  if (targetIntensity === 'LOW') {
    const metricIndices: number[] = [];
    scores.forEach((sc, idx) => {
      if (sc >= 90) metricIndices.push(idx);
    });

    if (metricIndices.length === 0) return [];
    // Allow at most 1 power word / unit
    return [rawWords[metricIndices[0]]];
  }

  // MEDIUM intensity: Max 1 emphasis (or adjacent compound pair like "37 persen") if score >= 55
  if (targetIntensity === 'MEDIUM') {
    const candidateIndices = scores
      .map((sc, idx) => ({ sc, idx }))
      .filter((item) => item.sc >= 55)
      .sort((a, b) => b.sc - a.sc);

    if (candidateIndices.length === 0) return [];

    const topIdx = candidateIndices[0].idx;
    const selectedIndices = [topIdx];

    // If part of compound metric (e.g. "37" + "persen"), include the paired unit
    if (scores[topIdx] === 110 && scores[topIdx + 1] === 105) {
      selectedIndices.push(topIdx + 1);
    } else if (scores[topIdx] === 105 && scores[topIdx - 1] === 110) {
      selectedIndices.unshift(topIdx - 1);
    }

    return selectedIndices.map((idx) => rawWords[idx]);
  }

  // HIGH intensity: 1-3 power words with score >= 45
  const candidateIndices = scores
    .map((sc, idx) => ({ sc, idx }))
    .filter((item) => item.sc >= 45)
    .sort((a, b) => b.sc - a.sc)
    .slice(0, effectiveMaxWords)
    .map((item) => item.idx);

  if (candidateIndices.length === 0) return [];

  // Sort selected indices in order of sentence appearance
  candidateIndices.sort((a, b) => a - b);
  return candidateIndices.map((idx) => rawWords[idx]);
}

/**
 * Formats caption based on mode:
 * - 'verbatim' (DEFAULT & HIGHEST ACCURACY): Retains 100% of spoken words exactly as in audio
 * - 'punchy': Slightly tightens filler words (only when explicitly requested)
 * - 'summary': Key takeaway badge format
 */
export function formatCaptionByMode(text: string, mode: CaptionMode = 'verbatim', role: string = 'explanation'): string {
  const rawClean = (text || '').replace(/\s+/g, ' ').trim();
  if (!rawClean) return '';

  if (mode === 'verbatim') {
    return rawClean;
  }

  const words = rawClean.split(' ');

  if (mode === 'punchy') {
    if (words.length <= 8) return rawClean;

    const filtered = words.filter((w) => {
      const u = w.toUpperCase().replace(/[^A-Z]/g, '');
      return !['PADA', 'SEBAGAI', 'DENGAN', 'ADALAH', 'BAHWA', 'SEPERTI'].includes(u);
    });

    return filtered.join(' ');
  }

  // Summary mode (visual takeaway)
  if (role === 'hook') return '🔥 ' + words.slice(0, 6).join(' ').toUpperCase();
  if (role === 'problem') return '⚠️ ' + words.slice(0, 6).join(' ').toUpperCase();
  if (role === 'curiosity') return '👀 ' + words.slice(0, 6).join(' ').toUpperCase();
  if (role === 'solution') return '💡 ' + words.slice(0, 6).join(' ').toUpperCase();
  if (role === 'proof') return '📈 ' + words.slice(0, 6).join(' ').toUpperCase();
  if (role === 'cta') return '👉 ' + words.slice(0, 6).join(' ').toUpperCase();

  return words.slice(0, 6).join(' ').toUpperCase();
}

/**
 * Builds precise acoustic/phonetic and character-weighted word timing array.
 */
export function generateWordTimings(
  captionText: string,
  duration: number,
  highlightWords: string[] = [],
  sceneRole?: ContentRole
): WordTiming[] {
  const words = (captionText || '').split(/\s+/).filter(Boolean);
  if (words.length === 0 || !Number.isFinite(duration) || duration <= 0) return [];
  const normalizedHighlights = highlightWords.map((w) =>
    w.toUpperCase().replace(/[^A-Z0-9]/g, '')
  );

  const weights: number[] = words.map((rawWord) => {
    const clean = rawWord.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let charLen = Math.max(1, clean.length);

    if (/\d+/.test(clean)) charLen += 4;
    if (/%/.test(rawWord)) charLen += 3;
    if (/5X|10X|ROAS/i.test(clean)) charLen += 3;

    let weight = Math.pow(charLen, 0.75);

    if (/[,\:;]/.test(rawWord)) {
      weight += 1.2;
    } else if (/[.!?]/.test(rawWord)) {
      weight += 1.8;
    }

    return Math.max(0.5, weight);
  });

  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let currentOffset = 0;
  return words.map((rawWord, idx) => {
    const startOffset = (currentOffset / totalWeight) * duration;
    currentOffset += weights[idx];
    const endOffset = idx === words.length - 1 ? duration : (currentOffset / totalWeight) * duration;

    const cleanWord = rawWord.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const isHighlight =
      normalizedHighlights.includes(cleanWord) ||
      normalizedHighlights.some((h) => h.length > 2 && (cleanWord.includes(h) || h.includes(cleanWord)));

    const category = classifyMarketingToken(rawWord, sceneRole);

    return {
      word: rawWord,
      startOffset,
      endOffset,
      isHighlight,
      marketingCategory: category,
    };
  });
}

/**
 * High-precision helper to determine the active spoken word index at any playback timestamp
 */
export function getActiveWordIndex(
  wordTimings: WordTiming[] | undefined,
  sceneElapsed: number,
  wordsCount: number,
  sceneDur: number
): number {
  if (wordsCount <= 0) return 0;

  if (wordTimings && wordTimings.length > 0) {
    for (let i = 0; i < wordTimings.length; i++) {
      const wt = wordTimings[i];
      if (sceneElapsed >= wt.startOffset && sceneElapsed < wt.endOffset) {
        return i;
      }
    }

    if (sceneElapsed >= wordTimings[wordTimings.length - 1].startOffset) {
      return wordTimings.length - 1;
    }

    if (sceneElapsed <= wordTimings[0].startOffset) {
      return 0;
    }
  }

  const progress = Math.max(0, Math.min(1, sceneElapsed / Math.max(0.1, sceneDur)));
  return Math.min(wordsCount - 1, Math.floor(progress * wordsCount));
}

/**
 * Determines modern caption display mode based on scene intent and visual evidence
 */
export function determineCaptionDisplayMode(
  role: ContentRole,
  grammar?: CaptionGrammarType,
  evidenceType?: string,
  sceneIndex?: number
): 'clean_floating' | 'hook_headline' | 'proof_badge' | 'cta_emphasis' {
  if (sceneIndex === 0 || role === 'hook' || grammar === 'HOOK_HEADLINE') {
    return 'hook_headline';
  }
  if (role === 'proof' || evidenceType === 'SCREEN_DEMO' || evidenceType === 'SCREEN_PROOF') {
    return 'proof_badge';
  }
  if (role === 'cta') {
    return 'cta_emphasis';
  }
  return 'clean_floating';
}

export interface WrappedCaptionWord {
  word: string;
  globalIndex: number;
}

export interface WrappedCaptionLine {
  lineIndex: number;
  words: WrappedCaptionWord[];
  text: string;
}

export interface CaptionChunk {
  chunkIndex: number;
  startOffset: number;
  endOffset: number;
  words: WrappedCaptionWord[];
  wrappedLines: WrappedCaptionLine[];
  text: string;
}

/**
 * Wraps caption words into balanced lines for 9:16 vertical video layout
 * Target parameters:
 * - normal scene = max 2 lines
 * - ideal 2-3 words per line
 * - max 3 lines ONLY if explicitly allowed (e.g. dense technical proof)
 */
export function calculateCaptionLineWrapping(
  text: string,
  maxWordsPerLine: number = 3,
  allowThreeLines: boolean = false
): WrappedCaptionLine[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const rawWords = clean.split(' ').filter(Boolean);
  if (rawWords.length === 0) return [];

  const totalWords = rawWords.length;
  if (totalWords <= maxWordsPerLine) {
    return [
      {
        lineIndex: 0,
        words: rawWords.map((word, globalIndex) => ({ word, globalIndex })),
        text: clean,
      },
    ];
  }

  // Prepositions/conjunctions/short connectors that we prefer NOT to end a non-final line with
  const PREFER_NOT_END = new Set([
    'YANG', 'DAN', 'DI', 'KE', 'DARI', 'INI', 'ITU', 'UNTUK', 'PADA', 'ADALAH', 'SEBAGAI', 'KARENA', 'JIKA',
    'DENGAN', 'SAYA', 'KAMU', 'KITA', 'KAMI', 'DIA', 'KAU', 'MU', 'NYA', 'KU', 'ATAU', 'SAAT', 'JUGA',
    'THE', 'AND', 'OR', 'BUT', 'IF', 'FOR', 'WITH', 'AT', 'BY', 'TO', 'IN', 'ON', 'OF', 'AN', 'A', 'ABOUT', 'AS'
  ]);

  let numLines = Math.ceil(totalWords / maxWordsPerLine);
  if (numLines < 2) numLines = 2;
  // STRICT target: normal scenes MUST NOT exceed 2 lines!
  const maxAllowedLines = allowThreeLines ? 3 : 2;
  if (numLines > maxAllowedLines) numLines = maxAllowedLines;

  const targetLength = totalWords / numLines;
  let bestPartition: number[] = [];
  let minPenalty = Infinity;

  function evaluatePartition(ends: number[]): number {
    let penalty = 0;
    let prevEnd = 0;
    for (let i = 0; i < ends.length; i++) {
      const lineLen = ends[i] - prevEnd;

      // Penalty for deviation from target length (ideal 2-3 words per line)
      penalty += Math.pow(lineLen - targetLength, 2) * 20;

      // Heavy penalty for line lengths exceeding 3 words
      if (lineLen > maxWordsPerLine) penalty += 250;
      if (lineLen < 1) penalty += 300;

      // Penalty for ending a non-final line with a weak connector/preposition
      if (i < ends.length - 1 && ends[i] > 0) {
        const lastWordInLine = rawWords[ends[i] - 1].toUpperCase().replace(/[^A-Z]/g, '');
        if (PREFER_NOT_END.has(lastWordInLine)) {
          penalty += 120;
        }
      }
      prevEnd = ends[i];
    }
    return penalty;
  }

  if (numLines === 2) {
    for (let split = 1; split < totalWords; split++) {
      const ends = [split, totalWords];
      const penalty = evaluatePartition(ends);
      if (penalty < minPenalty) {
        minPenalty = penalty;
        bestPartition = ends;
      }
    }
  } else if (numLines === 3) {
    for (let s1 = 1; s1 < totalWords - 1; s1++) {
      for (let s2 = s1 + 1; s2 < totalWords; s2++) {
        const ends = [s1, s2, totalWords];
        const penalty = evaluatePartition(ends);
        if (penalty < minPenalty) {
          minPenalty = penalty;
          bestPartition = ends;
        }
      }
    }
  }

  // Fallback to simple chunk division if no optimal partition is found
  if (bestPartition.length === 0) {
    const targetWordsPerLine = Math.ceil(totalWords / numLines);
    const lines: WrappedCaptionLine[] = [];
    let currentWords: WrappedCaptionWord[] = [];
    let currentLineIdx = 0;

    rawWords.forEach((word, globalIndex) => {
      currentWords.push({ word, globalIndex });
      if (currentWords.length >= targetWordsPerLine || globalIndex === totalWords - 1) {
        if (lines.length < numLines - 1 || globalIndex === totalWords - 1) {
          lines.push({
            lineIndex: currentLineIdx++,
            words: currentWords,
            text: currentWords.map((w) => w.word).join(' '),
          });
          currentWords = [];
        }
      }
    });
    if (currentWords.length > 0 && lines.length > 0) {
      lines[lines.length - 1].words.push(...currentWords);
      lines[lines.length - 1].text = lines[lines.length - 1].words.map((w) => w.word).join(' ');
    }
    return lines;
  }

  const lines: WrappedCaptionLine[] = [];
  let prevEnd = 0;
  bestPartition.forEach((end, lineIdx) => {
    const lineWords = rawWords.slice(prevEnd, end).map((word, localIdx) => ({
      word,
      globalIndex: prevEnd + localIdx,
    }));
    lines.push({
      lineIndex: lineIdx,
      words: lineWords,
      text: lineWords.map((w) => w.word).join(' '),
    });
    prevEnd = end;
  });

  return lines;
}

type SceneCaptionTimingInput = Partial<Pick<import('../types').SceneEditPlan,
  'start' | 'end' | 'caption' | 'speech_start' | 'speech_end' | 'speech_duration' |
  'speech_timing_source' | 'word_timings_source' | 'word_timings' | 'word_timing_origin' |
  'caption_display_mode' | 'caption_grammar' | 'role' | 'highlight_words' |
  'visual_evidence' | 'finalRenderContract'
>>;

export interface ResolvedSceneSpeechTiming {
  speechStart: number;
  speechEnd: number;
  speechDuration: number;
  timingSource: SpeechTimingSource;
  conflict?: { reason: string; startOffset: number; endOffset: number };
}

function validateWordIntervals(text: string, timings: WordTiming[] | undefined, duration = Infinity) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!Array.isArray(timings) || timings.length !== words.length || timings.length === 0) {
    return 'Word timing count differs from caption word count';
  }
  const normalizeWord = (word: string) =>
    word.toLowerCase().replace(/^\p{P}+|\p{P}+$/gu, '') || word.toLowerCase();
  for (const [index, timing] of timings.entries()) {
    if (!timing || typeof timing.word !== 'string' || normalizeWord(timing.word) !== normalizeWord(words[index])) {
      return 'Word timing text differs at word ' + (index + 1);
    }
    const { startOffset, endOffset } = timing;
    if (!Number.isFinite(startOffset) || !Number.isFinite(endOffset) ||
        startOffset < 0 || endOffset <= startOffset || endOffset > duration) {
      return 'Invalid offsets for word ' + (index + 1) + ' (' + timing.word + '): ' +
        startOffset + 's–' + endOffset + 's within a ' + duration + 's interval';
    }
    if (index > 0 && startOffset < timings[index - 1].endOffset) {
      return 'Word ' + (index + 1) + ' (' + timing.word + ') starts at ' + startOffset +
        's before the preceding word ends at ' + timings[index - 1].endOffset + 's';
    }
  }
}

function getSceneWordTimings(scene: SceneCaptionTimingInput) {
  return scene.word_timings ?? scene.finalRenderContract?.captions?.wordTimings;
}

export function getActualWordOrigin(scene: SceneCaptionTimingInput) {
  return scene.word_timing_origin ?? scene.finalRenderContract?.captions?.wordTimingOrigin ??
    scene.finalRenderContract?.timing?.start ?? scene.start ?? 0;
}

/** Absolute speech bounds. Actual word offsets are stored relative to their original scene start. */
export function resolveSceneSpeechTiming(scene: SceneCaptionTimingInput): ResolvedSceneSpeechTiming {
  const sceneStart = scene.start ?? 0;
  const sceneEnd = scene.end ?? sceneStart;
  const contract = scene.finalRenderContract;
  const explicitSource = scene.speech_timing_source ?? contract?.timing.timingSource ?? contract?.captions?.timingSource;
  const timingSource: SpeechTimingSource = scene.word_timings_source === 'actual_word' || explicitSource === 'actual_word'
    ? 'actual_word' : explicitSource ?? 'estimated';
  const result = (speechStart: number, speechEnd: number) => ({
    speechStart, speechEnd, speechDuration: speechEnd - speechStart, timingSource,
  });
  const failure = (reason: string, startOffset: number, endOffset: number) => ({
    ...result(Number.isFinite(sceneStart) ? sceneStart : 0, Number.isFinite(sceneStart) ? sceneStart : 0),
    conflict: { reason, startOffset, endOffset },
  });
  if (!Number.isFinite(sceneStart) || !Number.isFinite(sceneEnd) || sceneEnd <= sceneStart) {
    return failure('Scene has no finite positive caption interval', 0, sceneEnd - sceneStart);
  }

  const rawStart = scene.speech_start ?? contract?.timing.speechStart;
  const rawEnd = scene.speech_end ?? contract?.timing.speechEnd;
  if (timingSource === 'actual_word') {
    const words = getSceneWordTimings(scene);
    const origin = getActualWordOrigin(scene);
    const first = words?.[0]?.startOffset ?? NaN;
    const last = words?.[words.length - 1]?.endOffset ?? NaN;
    const start = origin + first;
    const end = origin + last;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < sceneStart || end > sceneEnd || end <= start) {
      return failure('Actual word timing conflicts with the scene boundary or has missing/invalid endpoints',
        start - sceneStart, end - sceneStart);
    }
    // Legacy contracts derived actual-word speech bounds with their own rounding and clamps.
    // Only explicit scene bounds are evidence independent of the word offsets.
    if ((scene.speech_start !== undefined && (!Number.isFinite(scene.speech_start) || start < scene.speech_start)) ||
        (scene.speech_end !== undefined && (!Number.isFinite(scene.speech_end) || end > scene.speech_end))) {
      return failure('Actual word timing falls outside the declared speech bounds', start - sceneStart, end - sceneStart);
    }
    return result(start, end);
  }
  if (timingSource === 'actual_speech') {
    if (rawStart === undefined || rawEnd === undefined || !Number.isFinite(rawStart) ||
        !Number.isFinite(rawEnd) || rawStart < sceneStart || rawEnd > sceneEnd || rawEnd <= rawStart) {
      return failure('Actual speech timing conflicts with the scene boundary or has missing/invalid endpoints',
        (rawStart ?? NaN) - sceneStart, (rawEnd ?? NaN) - sceneStart);
    }
    return result(rawStart, rawEnd);
  }

  const start = rawStart !== undefined && Number.isFinite(rawStart) ? Math.max(sceneStart, rawStart) : sceneStart;
  const end = rawEnd !== undefined && Number.isFinite(rawEnd) ? Math.min(sceneEnd, rawEnd) : sceneEnd;
  if (start >= end || (rawStart === contract?.timing.start && rawEnd === contract?.timing.end)) {
    return result(sceneStart, sceneEnd);
  }
  return result(start, end);
}

function resolveEstimatedWordTimings(
  text: string, timings: WordTiming[] | undefined, duration: number, highlights?: string[], role?: ContentRole
): WordTiming[] {
  if (timings && timings[0]?.startOffset === 0 && timings[timings.length - 1]?.endOffset === duration &&
      !validateWordIntervals(text, timings, duration)) return timings;
  return generateWordTimings(text, duration, highlights, role);
}

/** Renderer and validator consume the same speech-relative caption offsets. */
export function resolveSceneCaptionTiming(scene: SceneCaptionTimingInput, sceneIndex?: number) {
  const speech = resolveSceneSpeechTiming(scene);
  const captions = scene.finalRenderContract?.captions;
  const text = sanitizeCaptionText(scene.caption ?? captions?.caption ?? captions?.text ?? '');
  const displayMode = scene.caption_display_mode ?? captions?.displayMode ??
    determineCaptionDisplayMode(scene.role || 'explanation', scene.caption_grammar || 'KEYWORD_EMPHASIS',
      scene.visual_evidence?.type, sceneIndex ?? scene.finalRenderContract?.sceneIndex);
  const storedWords = getSceneWordTimings(scene);
  let wordTimings: WordTiming[] = [];
  let conflict = speech.conflict;
  if (!conflict && text) {
    if (speech.timingSource === 'actual_word') {
      const origin = getActualWordOrigin(scene);
      const invalid = validateWordIntervals(text, storedWords);
      if (invalid) {
        conflict = { reason: invalid, startOffset: speech.speechStart - (scene.start ?? 0),
          endOffset: speech.speechEnd - (scene.start ?? 0) };
      } else {
        wordTimings = storedWords!.map((word) => ({
          ...word,
          startOffset: origin + word.startOffset - speech.speechStart,
          endOffset: origin + word.endOffset - speech.speechStart,
        }));
      }
    } else {
      wordTimings = resolveEstimatedWordTimings(text, storedWords, speech.speechDuration,
        scene.highlight_words, scene.role);
    }
  }
  return { ...speech, conflict, text, displayMode, wordTimings };
}

/**
 * Step 9.2.2: Unified Dynamic Caption Chunker (Single Source of Truth)
 * Builds structured caption chunks using word_timings, phonetic weights, and punctuation awareness.
 * Shared directly across PreviewPlayer (UI playback), Canvas renderer, and mp4Renderer (ASS).
 */
export function buildCaptionChunks(
  text: string,
  wordTimings: WordTiming[] | undefined,
  speechDur: number,
  displayMode: string = 'clean_floating',
  timingSource: SpeechTimingSource = 'estimated'
): CaptionChunk[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) {
    return [];
  }

  const rawWords = clean.split(' ').filter(Boolean);
  const totalWords = rawWords.length;
  if (totalWords === 0) return [];
  if (!Number.isFinite(speechDur) || speechDur <= 0) return [];

  // Determine max words per chunk & max words per line based on display mode
  // Normal scenes: max 3-5 words per chunk (wrapped into 1-2 lines of 2-3 words)
  let maxWordsPerChunk = 4;
  let maxWordsPerLine = 3;
  let allowThreeLines = false;

  if (displayMode === 'proof_badge') {
    maxWordsPerChunk = 5;
    maxWordsPerLine = 3;
    allowThreeLines = false;
  } else if (displayMode === 'hook_headline') {
    maxWordsPerChunk = 4;
    maxWordsPerLine = 2;
  } else if (displayMode === 'cta_emphasis') {
    maxWordsPerChunk = 5;
    maxWordsPerLine = 3;
  }

  if (timingSource !== 'actual_word') {
    wordTimings = resolveEstimatedWordTimings(clean, wordTimings, speechDur);
  }
  if (!wordTimings || validateWordIntervals(clean, wordTimings, speechDur)) return [];

  // Punctuation-aware dynamic chunking algorithm (3-5 words per chunk, splitting at natural pauses)
  const chunks: CaptionChunk[] = [];
  let chunkIndex = 0;
  let i = 0;

  while (i < totalWords) {
    let chunkSize = Math.min(maxWordsPerChunk, totalWords - i);

    // Look ahead for punctuation (comma, period, exclamation, question mark) to break naturally
    for (let offset = 2; offset <= chunkSize; offset++) {
      const idx = i + offset - 1;
      const word = rawWords[idx] || '';
      if (/[.,?!;:–—]/.test(word) && offset >= 3) {
        chunkSize = offset;
        break;
      }
    }

    const sliceWords = rawWords.slice(i, i + chunkSize);
    const chunkWords: WrappedCaptionWord[] = sliceWords.map((w, idx) => ({
      word: w,
      globalIndex: i + idx,
    }));
    const chunkText = sliceWords.join(' ');

    const startOffset = wordTimings[i].startOffset;
    const endOffset = wordTimings[i + chunkSize - 1].endOffset;

    // Wrap chunk words into max 2 lines (2-3 words per line)
    const wrappedLines = calculateCaptionLineWrapping(chunkText, maxWordsPerLine, allowThreeLines);
    wrappedLines.forEach((line) => {
      line.words.forEach((w, wIdx) => {
        const matchingGlobal = chunkWords.find(
          (cw) => cw.word === w.word && !line.words.slice(0, wIdx).some((prev) => prev.globalIndex === cw.globalIndex)
        );
        if (matchingGlobal) {
          w.globalIndex = matchingGlobal.globalIndex;
        }
      });
    });

    chunks.push({
      chunkIndex,
      startOffset,
      endOffset,
      words: chunkWords,
      wrappedLines,
      text: chunkText,
    });
    chunkIndex++;
    i += chunkSize;
  }

  // Hard Limit Pass:
  // - Multi-word chunks > 3.5s: split into shorter chunks preserving all words & narration order
  // - Single-word ESTIMATED chunks > 3.5s: cap display interval to 3.5s so caption disappears after interval ends
  // - Actual single-word speech > 3.5s: do NOT truncate actual speech; report via validateSceneCaptionTiming()
  let durationNeedsSplitting = true;
  let splitGuard = 0;
  while (durationNeedsSplitting && splitGuard < 8) {
    splitGuard++;
    durationNeedsSplitting = false;
    const refinedChunks: CaptionChunk[] = [];
    for (const chk of chunks) {
      const dur = chk.endOffset - chk.startOffset;
      if (dur > 3.5 && chk.words.length >= 2) {
        durationNeedsSplitting = true;
        const midWordIdx = Math.ceil(chk.words.length / 2);
        const firstWords = chk.words.slice(0, midWordIdx);
        const secondWords = chk.words.slice(midWordIdx);

        const firstEnd = wordTimings[firstWords[firstWords.length - 1].globalIndex].endOffset;
        const secondStart = wordTimings[secondWords[0].globalIndex].startOffset;

        const firstText = firstWords.map((w) => w.word).join(' ');
        const secondText = secondWords.map((w) => w.word).join(' ');

        const firstLines = calculateCaptionLineWrapping(firstText, maxWordsPerLine, allowThreeLines);
        firstLines.forEach((line) => {
          line.words.forEach((w, wIdx) => {
            const mg = firstWords.find((cw) => cw.word === w.word && !line.words.slice(0, wIdx).some((prev) => prev.globalIndex === cw.globalIndex));
            if (mg) w.globalIndex = mg.globalIndex;
          });
        });

        const secondLines = calculateCaptionLineWrapping(secondText, maxWordsPerLine, allowThreeLines);
        secondLines.forEach((line) => {
          line.words.forEach((w, wIdx) => {
            const mg = secondWords.find((cw) => cw.word === w.word && !line.words.slice(0, wIdx).some((prev) => prev.globalIndex === cw.globalIndex));
            if (mg) w.globalIndex = mg.globalIndex;
          });
        });

        refinedChunks.push({
          chunkIndex: refinedChunks.length,
          startOffset: chk.startOffset,
          endOffset: firstEnd,
          words: firstWords,
          wrappedLines: firstLines,
          text: firstText,
        });

        refinedChunks.push({
          chunkIndex: refinedChunks.length,
          startOffset: secondStart,
          endOffset: chk.endOffset,
          words: secondWords,
          wrappedLines: secondLines,
          text: secondText,
        });
      } else if (dur > 3.5 && chk.words.length === 1 && timingSource === 'estimated') {
        refinedChunks.push({
          ...chk,
          chunkIndex: refinedChunks.length,
          endOffset: chk.startOffset + 3.5,
        });
      } else {
        refinedChunks.push({
          ...chk,
          chunkIndex: refinedChunks.length,
        });
      }
    }
    chunks.length = 0;
    chunks.push(...refinedChunks);
  }

  return chunks;
}

/**
 * Shared Caption Timing Validation Rule (Preview, Canvas, MP4, Quality Gate, Audit).
 * Separates duration violations vs word-count vs line-count vs interval errors vs long actual speech.
 */
export function validateSceneCaptionTiming(
  scene: SceneCaptionTimingInput,
  existingChunks?: CaptionChunk[],
  timingSourceOverride?: SpeechTimingSource,
  sceneIndex?: number
): CaptionTimingValidationResult {
  const resolved = resolveSceneCaptionTiming(scene, sceneIndex);
  const { text: cleanCaption, wordTimings, displayMode } = resolved;
  const timingSource = timingSourceOverride ?? resolved.timingSource;
  const sceneDur = (scene.end ?? 0) - (scene.start ?? 0);

  if (!cleanCaption) {
    return {
      passed: true,
      timingSource,
      durationViolations: [],
      wordCountViolations: [],
      lineCountViolations: [],
      intervalViolations: [],
      longActualSpeechWarnings: [],
      singleWordCappedCount: 0,
      recommendations: [],
    };
  }

  const chunks = existingChunks ?? buildCaptionChunks(
    cleanCaption, wordTimings, resolved.speechDuration, displayMode, timingSource
  );

  const durationViolations: CaptionTimingValidationResult['durationViolations'] = [];
  const wordCountViolations: CaptionTimingValidationResult['wordCountViolations'] = [];
  const lineCountViolations: CaptionTimingValidationResult['lineCountViolations'] = [];
  const intervalViolations: CaptionTimingValidationResult['intervalViolations'] = [];
  const longActualSpeechWarnings: CaptionTimingValidationResult['longActualSpeechWarnings'] = [];
  let singleWordCappedCount = 0;
  if (resolved.conflict || chunks.length === 0) {
    intervalViolations.push({
      chunkIndex: -1,
      ...(resolved.conflict ?? { reason: 'No positive caption chunks fit the speech interval',
        startOffset: 0, endOffset: resolved.speechDuration }),
    });
  }

  const rawWords = cleanCaption.split(' ').filter(Boolean);
  if (
    rawWords.length === 1 &&
    timingSource === 'estimated' &&
    resolved.speechDuration > 3.5 &&
    chunks.length === 1 &&
    chunks[0].endOffset - chunks[0].startOffset <= 3.501
  ) {
    singleWordCappedCount = 1;
  }

  const maxAllowedWordsPerChunk = displayMode === 'proof_badge' || displayMode === 'cta_emphasis' ? 5 : 5;

  for (let idx = 0; idx < chunks.length; idx++) {
    const chk = chunks[idx];
    const dur = Number((chk.endOffset - chk.startOffset).toFixed(3));
    const wordCount = chk.words.length;
    const lineCount = chk.wrappedLines.length;

    if (!Number.isFinite(chk.startOffset) || !Number.isFinite(chk.endOffset) ||
        chk.startOffset < -0.001 || chk.endOffset <= chk.startOffset) {
      intervalViolations.push({
        chunkIndex: idx,
        reason: 'Invalid non-positive or negative chunk interval',
        startOffset: chk.startOffset,
        endOffset: chk.endOffset,
      });
    } else if (chk.endOffset > sceneDur + 0.08 || chk.endOffset > resolved.speechDuration) {
      intervalViolations.push({
        chunkIndex: idx,
        reason: `Chunk end (${chk.endOffset.toFixed(2)}s) exceeds the speech interval (${resolved.speechDuration.toFixed(2)}s) within the scene (${sceneDur.toFixed(2)}s)`,
        startOffset: chk.startOffset,
        endOffset: chk.endOffset,
      });
    }
    if (idx > 0 && chk.startOffset < chunks[idx - 1].endOffset - 0.02) {
      intervalViolations.push({
        chunkIndex: idx,
        reason: `Chunk overlaps previous chunk (${chk.startOffset.toFixed(2)}s < ${chunks[idx - 1].endOffset.toFixed(2)}s)`,
        startOffset: chk.startOffset,
        endOffset: chk.endOffset,
      });
    }

    if (dur > 3.5) {
      if (timingSource === 'estimated') {
        durationViolations.push({
          chunkIndex: idx,
          durationSec: dur,
          wordCount,
          text: chk.text,
        });
      } else {
        longActualSpeechWarnings.push({
          chunkIndex: idx,
          durationSec: dur,
          wordCount,
          text: chk.text,
        });
      }
    }

    if (wordCount > maxAllowedWordsPerChunk) {
      wordCountViolations.push({
        chunkIndex: idx,
        wordCount,
        text: chk.text,
      });
    }

    if (lineCount > 2) {
      lineCountViolations.push({
        chunkIndex: idx,
        lineCount,
        text: chk.text,
      });
    }
  }

  const recommendations: string[] = [];
  if (durationViolations.length > 0) {
    recommendations.push(
      `Persingkat atau pecah interval caption estimasi yang melebihi 3.5s (${durationViolations.length} chunk).`
    );
  }
  if (wordCountViolations.length > 0) {
    recommendations.push(
      `Kurangi kepadatan kata per chunk agar maksimal ${maxAllowedWordsPerChunk} kata (${wordCountViolations.length} chunk).`
    );
  }
  if (lineCountViolations.length > 0) {
    recommendations.push(
      `Batasi caption maksimal 2 baris per tampilan (${lineCountViolations.length} chunk melampaui 2 baris).`
    );
  }
  if (intervalViolations.length > 0) {
    recommendations.push(`Perbaiki batas interval caption (${intervalViolations[0].reason}).`);
  }
  if (longActualSpeechWarnings.length > 0) {
    recommendations.push(
      `Ucapan aktual terdeteksi >3.5s pada ${longActualSpeechWarnings.length} chunk; dipertahankan utuh tanpa pemotongan.`
    );
  }

  const passed =
    durationViolations.length === 0 &&
    wordCountViolations.length === 0 &&
    lineCountViolations.length === 0 &&
    intervalViolations.length === 0;

  return {
    passed,
    timingSource,
    durationViolations,
    wordCountViolations,
    lineCountViolations,
    intervalViolations,
    longActualSpeechWarnings,
    singleWordCappedCount,
    recommendations,
  };
}

export function getSceneCaptionDiagnostics(scene: SceneCaptionTimingInput & { id?: string | number }, sceneIndex: number) {
  const timing = resolveSceneCaptionTiming(scene, sceneIndex);
  const chunks = buildCaptionChunks(timing.text, timing.wordTimings, timing.speechDuration,
    timing.displayMode, timing.timingSource);
  const validation = validateSceneCaptionTiming(scene, chunks, undefined, sceneIndex);
  const diagnostics = [
    ...validation.durationViolations.map((v) => ({ ...v, category: 'CAPTION_DURATION_EXCEEDED' as const,
      reason: 'Estimated chunk exceeds 3.5s' })),
    ...validation.wordCountViolations.map((v) => ({ ...v, category: 'CAPTION_WORD_COUNT_EXCEEDED' as const,
      reason: v.wordCount + ' words exceeds limit of 5' })),
    ...validation.lineCountViolations.map((v) => ({ ...v, category: 'CAPTION_LINE_COUNT_EXCEEDED' as const,
      reason: v.lineCount + ' lines exceeds limit of 2' })),
    ...validation.intervalViolations.map((v) => ({ ...v, category: 'CAPTION_INTERVAL_INVALID' as const })),
  ];
  return {
    validation,
    diagnostics: diagnostics.map((v) => {
      const chunk = chunks[v.chunkIndex];
      const start = 'startOffset' in v ? v.startOffset : chunk?.startOffset;
      const end = 'endOffset' in v ? v.endOffset : chunk?.endOffset;
      const offsetBase = v.chunkIndex < 0 && timing.conflict ? 'scene-relative' : 'speech-relative';
      return {
        category: v.category,
        message: v.category + ' | Scene ' + (sceneIndex + 1) + ' (ID ' + (scene.id ?? '—') +
          '), chunk ' + (v.chunkIndex < 0 ? '— (timing input)' : v.chunkIndex + 1) +
          ' | "' + (chunk?.text ?? timing.text) + '" | start ' + start + 's, end ' + end +
          's (' + offsetBase + '), scene duration ' + ((scene.end ?? 0) - (scene.start ?? 0)).toFixed(3) +
          's, source ' + timing.timingSource + ' | ' + v.reason,
      };
    }),
  };
}

/**
 * High-Retention Dynamic Time-Chunking Engine for Short Video Captions:
 * Divides spoken text into short 3-5 word active pages/chunks (max 2 lines, 2-3 words per line).
 * Strictly enforces interval visibility: when sceneElapsed is outside valid caption intervals,
 * returns an empty inactive chunk rather than falling back to the first or last chunk.
 */
export function getActiveCaptionChunk(
  text: string,
  wordTimings: WordTiming[] | undefined,
  sceneElapsed: number,
  sceneDur: number,
  displayMode: string = 'clean_floating',
  timingSource: SpeechTimingSource = 'estimated'
): {
  activeChunk: CaptionChunk;
  activeWordIdx: number;
  totalChunks: number;
  allChunks: CaptionChunk[];
  isWithinSpeechWindow: boolean;
} {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  const safeDur = sceneDur;
  const emptyChunk: CaptionChunk = {
    chunkIndex: -1,
    startOffset: 0,
    endOffset: 0,
    words: [],
    wrappedLines: [],
    text: '',
  };

  if (!clean) {
    return { activeChunk: emptyChunk, activeWordIdx: -1, totalChunks: 0, allChunks: [], isWithinSpeechWindow: false };
  }

  const rawWords = clean.split(' ').filter(Boolean);
  const totalWords = rawWords.length;

  if (timingSource !== 'actual_word') {
    wordTimings = resolveEstimatedWordTimings(clean, wordTimings, safeDur);
  }
  const chunks = buildCaptionChunks(clean, wordTimings, safeDur, displayMode, timingSource);

  if (chunks.length === 0) {
    return { activeChunk: emptyChunk, activeWordIdx: -1, totalChunks: 0, allChunks: [], isWithinSpeechWindow: false };
  }

  const matchedChunk = chunks.find((chunk) =>
    sceneElapsed >= chunk.startOffset && sceneElapsed < chunk.endOffset
  );

  if (!matchedChunk) {
    return {
      activeChunk: emptyChunk,
      activeWordIdx: -1,
      totalChunks: chunks.length,
      allChunks: chunks,
      isWithinSpeechWindow: false,
    };
  }

  const chunkWordTimingSlice =
    wordTimings && wordTimings.length >= totalWords
      ? matchedChunk.words
          .map((w) => ({ w, wt: wordTimings[w.globalIndex] }))
          .filter((item) => Boolean(item.wt))
      : [];

  let activeWordIdx = -1;
  if (chunkWordTimingSlice.length > 0) {
    const exactMatch = chunkWordTimingSlice.find(
      ({ wt }) => sceneElapsed >= wt.startOffset && sceneElapsed <= wt.endOffset
    );
    if (exactMatch) {
      activeWordIdx = exactMatch.w.globalIndex;
    } else {
      const latestStarted = [...chunkWordTimingSlice]
        .reverse()
        .find(({ wt }) => sceneElapsed >= wt.startOffset);
      activeWordIdx = latestStarted ? latestStarted.w.globalIndex : chunkWordTimingSlice[0].w.globalIndex;
    }
  } else {
    const chunkDur = Math.max(0.05, matchedChunk.endOffset - matchedChunk.startOffset);
    const localProgress = Math.max(0, Math.min(0.999, (sceneElapsed - matchedChunk.startOffset) / chunkDur));
    const localIdx = Math.min(matchedChunk.words.length - 1, Math.floor(localProgress * matchedChunk.words.length));
    activeWordIdx = matchedChunk.words[localIdx]?.globalIndex ?? getActiveWordIndex(wordTimings, sceneElapsed, totalWords, safeDur);
  }

  return {
    activeChunk: matchedChunk,
    activeWordIdx,
    totalChunks: chunks.length,
    allChunks: chunks,
    isWithinSpeechWindow: true,
  };
}

/**
 * Step 9.2: Adaptive Positioning & Safe-Zone Collision Avoidance
 * Determines the ideal Y position for subtitles: LOWER, CENTER-LOW, UPPER-LOW.
 *
 * Rules:
 * - Default: LOWER (bottom ~18-20% / Y ~80-84%, e.g. bottom-16 / bottom-20)
 * - Safe from Face: Eyeline at 33% and face at 18-54%, LOWER is 100% face-safe.
 * - Safe from Upper Hook: If Upper Hook Headline is active at top (Y 10-25%), caption stays in LOWER.
 * - Bottom Collision Avoidance: If lower third contains CTA overlay card, bottom visual card, or bottom UI in evidence/demo,
 *   shift caption up to CENTER-LOW (Y ~68-72%) or UPPER-LOW (Y ~58-62%).
 */
export function resolveCaptionAdaptivePosition(
  scene: any,
  hasUpperHeadline: boolean = false,
  hasVisualEvidence: boolean = false,
  hasBroll: boolean = false
): 'LOWER' | 'CENTER-LOW' | 'UPPER-LOW' {
  if (scene?.caption_adaptive_position) {
    return scene.caption_adaptive_position;
  }

  const role = scene?.role || scene?.adRole || 'explanation';
  const displayMode = scene?.caption_display_mode || 'clean_floating';
  const isCtaOrOffer = role === 'cta' || role === 'offer' || displayMode === 'cta_emphasis';
  const isProofWithCard = (role === 'proof' || scene?.adRole === 'proof') && (hasVisualEvidence || scene?.brollFormat === 'data_card');
  const isScreenDemo = hasVisualEvidence && (scene?.visual_evidence?.type === 'SCREEN_DEMO' || scene?.visual_evidence?.type === 'SCREEN_PROOF');

  // If bottom has a prominent card/UI collision
  if (isCtaOrOffer && (hasVisualEvidence || scene?.visual_evidence?.type === 'OFFER_CARD' || scene?.visual_evidence?.type === 'CTA_CARD')) {
    return 'CENTER-LOW';
  }

  if (isScreenDemo) {
    return 'CENTER-LOW';
  }

  if (isProofWithCard && !hasUpperHeadline) {
    return 'CENTER-LOW';
  }

  // Default clean lower-third placement
  return 'LOWER';
}

export function getCaptionPositionMetrics(
  position: 'LOWER' | 'CENTER-LOW' | 'UPPER-LOW' | string = 'LOWER',
  width: number = 720,
  height: number = 1280
): {
  posClass: string;
  assMarginV: number;
  assPosY: number;
  name: 'LOWER' | 'CENTER-LOW' | 'UPPER-LOW';
} {
  const norm = (position || 'LOWER').toUpperCase();
  if (norm === 'UPPER-LOW' || norm === 'UPPER_LOW') {
    return {
      posClass: 'bottom-44 sm:bottom-48 left-3 right-3 max-w-[90%] mx-auto',
      assMarginV: 510,
      assPosY: Math.round(height * 0.60),
      name: 'UPPER-LOW',
    };
  }
  if (norm === 'CENTER-LOW' || norm === 'CENTER_LOW') {
    return {
      posClass: 'bottom-28 sm:bottom-32 left-3 right-3 max-w-[90%] mx-auto',
      assMarginV: 360,
      assPosY: Math.round(height * 0.72),
      name: 'CENTER-LOW',
    };
  }
  // Default LOWER
  return {
    posClass: 'bottom-12 sm:bottom-16 left-3 right-3 max-w-[92%] mx-auto',
    assMarginV: 205,
    assPosY: Math.round(height * 0.84),
    name: 'LOWER',
  };
}

/**
 * Step 9.2: Typography Rule & Font Size Intelligence
 * Calculates clean font size, line height, and font family based on:
 * caption length, number of lines, display mode, scene role, and video dimensions.
 */
export function calculateCaptionFontSize(
  text: string,
  lineCount: number = 1,
  intensity: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM',
  displayMode: string = 'clean_floating',
  width: number = 720,
  height: number = 1280
): {
  previewPx: number;
  assPt: number;
  fontFamily: string;
  fontWeight: string;
  tracking: string;
} {
  const clean = (text || '').trim();
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const isHookMode = displayMode === 'hook_headline';
  const isProofMode = displayMode === 'proof_badge';
  const isCtaMode = displayMode === 'cta_emphasis';

  // Base font family selection from existing project fonts
  let fontFamily = 'Bricolage Grotesque, sans-serif';
  let fontWeight = 'font-bold';
  let tracking = 'tracking-tight';

  if (isHookMode) {
    fontFamily = 'Anton, sans-serif';
    fontWeight = 'font-black';
    tracking = 'tracking-wide';
  } else if (isProofMode) {
    fontFamily = 'Sora, sans-serif';
    fontWeight = 'font-bold';
    tracking = 'tracking-normal';
  } else if (displayMode === 'clean_floating' && intensity === 'HIGH') {
    fontFamily = 'Bricolage Grotesque, sans-serif';
    fontWeight = 'font-black';
    tracking = 'tracking-tight';
  }

  // Scale font size based on lines & word count
  let assPt = 42;
  let previewPx = 17;

  if (lineCount <= 1) {
    if (wordCount <= 3) {
      assPt = isHookMode ? 46 : 44;
      previewPx = isHookMode ? 20 : 19;
    } else {
      assPt = 42;
      previewPx = 17;
    }
  } else if (lineCount === 2) {
    if (wordCount <= 6) {
      assPt = 40;
      previewPx = 16;
    } else {
      assPt = 38;
      previewPx = 15;
    }
  } else {
    // 3 lines
    assPt = 34;
    previewPx = 14;
  }

  // Mode adjustments
  if (isProofMode) {
    assPt = Math.min(assPt, 36);
    previewPx = Math.min(previewPx, 14);
  } else if (isCtaMode) {
    assPt = Math.max(assPt, 40);
    previewPx = Math.max(previewPx, 17);
  }

  return {
    previewPx,
    assPt,
    fontFamily,
    fontWeight,
    tracking,
  };
}

/**
 * Step 9.2: Color Category Mapping for Secondary Power Word Emphasis
 * High contrast, WCAG compliant, clean and cohesive.
 * - problem: Rose (#FB7185)
 * - benefit_result: Amber (#FDE047)
 * - urgency_cta: Cyan (#67E8F9)
 * - offer_mechanism: Emerald (#6EE7B7)
 * - general: Warm Yellow/Amber (#FDE047)
 */
export function getHighlightColorCategory(category: MarketingCategory, isHook: boolean = false): {
  previewClass: string;
  assColorCode: string;
} {
  if (isHook) {
    return {
      previewClass: 'text-amber-300 font-black',
      assColorCode: '&H0000FFFF&',
    };
  }

  switch (category) {
    case 'problem':
      return {
        previewClass: 'text-rose-400 font-black drop-shadow-[0_2px_8px_rgba(244,63,94,0.4)]',
        assColorCode: '&H008571FB&',
      };
    case 'benefit_result':
      return {
        previewClass: 'text-amber-300 font-black drop-shadow-[0_2px_8px_rgba(253,224,71,0.4)]',
        assColorCode: '&H0047E0FD&',
      };
    case 'urgency_cta':
      return {
        previewClass: 'text-cyan-300 font-black drop-shadow-[0_2px_8px_rgba(103,232,249,0.4)]',
        assColorCode: '&H00F9E867&',
      };
    case 'offer_mechanism':
      return {
        previewClass: 'text-emerald-300 font-black drop-shadow-[0_2px_8px_rgba(110,231,183,0.4)]',
        assColorCode: '&H00B7E76E&',
      };
    default:
      return {
        previewClass: 'text-amber-300 font-black drop-shadow-[0_2px_8px_rgba(253,224,71,0.4)]',
        assColorCode: '&H0047E0FD&',
      };
  }
}



