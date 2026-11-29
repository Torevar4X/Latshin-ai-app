import { Message, Model } from '../types';
import { backendUrl } from '../services/higgsfieldApiService';

export interface ConversationHistoryContextResult {
  /** Structured `[HISTORY-CONTEXT]` block summarizing key facts, constraints, and unresolved topics */
  historyContextBlock: string;
  /** Immediate recent raw turns to pair with the condensed 15-message context */
  recentMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  /** How the context block was produced */
  strategy: 'llm' | 'cache' | 'heuristic' | 'minimal';
  /** Number of prior messages analyzed (up to 15) */
  analyzedCount: number;
  /** Lightweight model ID used when strategy === 'llm' */
  summarizerModel?: string;
}

interface SummarizeOptions {
  conversationId: string;
  messages: Message[];
  currentPrompt: string;
  apiKey?: string;
  candidateModels?: Model[];
  windowSize?: number;
  recentVerbatimCount?: number;
  timeoutMs?: number;
}

interface CachedSummaryEntry {
  fingerprint: string;
  historyContextBlock: string;
  summarizerModel?: string;
  createdAt: number;
}

const DEFAULT_WINDOW_SIZE = 15;
const DEFAULT_RECENT_VERBATIM = 2; // Keep last user+assistant exchange verbatim alongside condensed 15-message context
const CACHE_TTL_MS = 10 * 60 * 1000;

const LIGHTWEIGHT_SUMMARIZER_IDS = [
  'meta-llama/llama-3.1-8b-instruct:free',
  'google/gemini-2.0-flash-exp:free',
  'mistralai/mistral-7b-instruct:free',
  'qwen/qwen-2.5-72b-instruct:free',
  'meta-llama/llama-3.3-70b-instruct:free',
];

const summaryCache = new Map<string, CachedSummaryEntry>();

function compactMessageText(raw: string, maxChars = 520): string {
  const cleaned = String(raw || '')
    .replace(/```[\s\S]*?```/g, (block) => {
      const firstLine = block.split('\n')[0] || '```';
      return `${firstLine} [code snippet] \`\`\``;
    })
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxChars) return cleaned;
  return `${cleaned.slice(0, maxChars - 1).trim()}…`;
}

function buildWindowFingerprint(windowMsgs: Message[]): string {
  if (windowMsgs.length === 0) return 'empty';
  const last = windowMsgs[windowMsgs.length - 1];
  const first = windowMsgs[0];
  return `${windowMsgs.length}:${first.id}:${last.id}:${windowMsgs.reduce((acc, m) => acc + (m.content?.length || 0), 0)}`;
}

function selectLightweightModels(candidateModels: Model[] = []): string[] {
  const enabledIds = candidateModels.filter((m) => m.is_enabled).map((m) => m.id);
  const prioritized: string[] = [];

  for (const fastId of LIGHTWEIGHT_SUMMARIZER_IDS) {
    if (enabledIds.includes(fastId) || prioritized.length < 3) {
      prioritized.push(fastId);
    }
  }
  for (const id of enabledIds) {
    if (!prioritized.includes(id) && !id.toLowerCase().includes('deepseek-r1')) {
      prioritized.push(id);
    }
  }

  return Array.from(new Set(prioritized)).slice(0, 4);
}

/**
 * Deterministic zero-latency fallback extractor when no key is available or lightweight LLM call fails.
 * Condenses the last 15 messages into the exact same structured `[HISTORY-CONTEXT]` format.
 */
export function buildDeterministicHistoryContext(
  windowMessages: Message[],
  currentPrompt = ''
): string {
  if (windowMessages.length === 0) return '';

  const userMsgs = windowMessages.filter((m) => m.role === 'user' && m.content?.trim());
  const assistantMsgs = windowMessages.filter((m) => m.role === 'assistant' && m.content?.trim());

  const firstSubstantiveUser =
    userMsgs.find((m) => compactMessageText(m.content, 160).length >= 10) || userMsgs[0];
  const latestUser = userMsgs[userMsgs.length - 1];

  const intentLines: string[] = [];
  if (firstSubstantiveUser) {
    intentLines.push(compactMessageText(firstSubstantiveUser.content, 140));
  }
  if (latestUser && latestUser.id !== firstSubstantiveUser?.id) {
    intentLines.push(`Latest focus: ${compactMessageText(latestUser.content, 140)}`);
  }

  // Extract constraints (language, brevity, format requests)
  const allUserText = userMsgs.map((m) => m.content).join(' \n ');
  const constraints: string[] = [];
  if (/[\u0600-\u06FF]/.test(allUserText + ' ' + currentPrompt)) {
    constraints.push('Respond clearly in Arabic unless technical terms require English');
  } else if (allUserText.trim()) {
    constraints.push('Respond in English');
  }
  if (/باختصار|مختصر|سريع|briefly|concise|short/i.test(allUserText)) {
    constraints.push('User prefers concise, direct formatting');
  }
  if (/خطوة بخطوة|بالتفصيل|step by step|detailed/i.test(allUserText)) {
    constraints.push('User asked for step-by-step clarity');
  }
  if (/مقارنة|الفرق بين|جدول|table|compare|vs\b/i.test(allUserText)) {
    constraints.push('Comparison/tabular clarity requested');
  }

  // Extract key facts / established answers from recent assistant turns
  const factSnippets: string[] = [];
  for (const a of assistantMsgs.slice(-3)) {
    const clean = compactMessageText(a.content, 180);
    if (clean && !clean.startsWith('⚠️') && !clean.startsWith('ℹ️')) {
      factSnippets.push(clean);
    }
  }

  // Detect unresolved topics (trailing assistant offers, numbered multi-part questions like المسألة الأولى)
  const unresolved: string[] = [];
  const lastAssistant = assistantMsgs[assistantMsgs.length - 1]?.content || '';
  const trailingQuestionMatch = lastAssistant
    .split('\n')
    .map((l) => l.trim())
    .reverse()
    .find((l) => (l.endsWith('؟') || l.endsWith('?')) && l.length > 10 && l.length < 140);
  if (trailingQuestionMatch) {
    unresolved.push(compactMessageText(trailingQuestionMatch, 130));
  }
  if (/المسألة\s+الثانية/.test(allUserText + lastAssistant) && !/حل\s+المسألة\s+الأولى/.test(lastAssistant)) {
    if (/المسألة\s+الأولى|المسألة الأولى/.test(lastAssistant)) {
      unresolved.push('First problem (المسألة الأولى) was offered/unsolved yet');
    }
  }

  const lines = [
    '[HISTORY-CONTEXT]',
    `Messages Analyzed: ${windowMessages.length}`,
    `Prior Intent & Active Topic: ${intentLines.join(' -> ') || 'General conversation'}`,
    `Key Facts & Established Context: ${factSnippets.join(' | ') || 'Initial session exchange'}`,
    `User Constraints: ${constraints.join('; ') || 'Adapt naturally to user question'}`,
    `Unresolved / Open Topics: ${unresolved.join(' | ') || 'None explicitly pending'}`,
    '[/HISTORY-CONTEXT]',
  ];

  return lines.join('\n');
}

function normalizeStructuredSummary(rawOutput: string, windowCount: number): string {
  const cleaned = String(rawOutput || '').trim();
  if (!cleaned) return '';

  const innerMatch = cleaned.match(/\[HISTORY-CONTEXT\]([\s\S]*?)\[\/HISTORY-CONTEXT\]/i);
  const body = (innerMatch ? innerMatch[1] : cleaned).trim();

  return `[HISTORY-CONTEXT]\nMessages Analyzed: ${windowCount}\n${body}\n[/HISTORY-CONTEXT]`;
}

/**
 * Intelligent Context-Awareness Engine:
 * Condenses up to the last 15 messages via a fast lightweight LLM call (with caching &
 * deterministic fallback) into a structured `[HISTORY-CONTEXT]` block that preserves key facts,
 * user constraints, and unresolved topics across long sessions.
 */
export async function summarizeConversationContext({
  conversationId,
  messages,
  currentPrompt,
  apiKey,
  candidateModels = [],
  windowSize = DEFAULT_WINDOW_SIZE,
  recentVerbatimCount = DEFAULT_RECENT_VERBATIM,
  timeoutMs = 3500,
}: SummarizeOptions): Promise<ConversationHistoryContextResult> {
  const validHistory = (messages || []).filter(
    (m) =>
      (m.role === 'user' || m.role === 'assistant') &&
      typeof m.content === 'string' &&
      m.content.trim().length > 0 &&
      !m.content.trim().startsWith('⚠️')
  );

  const windowMessages = validHistory.slice(-windowSize);
  const recentMessages = windowMessages.slice(-recentVerbatimCount).map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }));

  // For short fresh conversations (<= 2 prior messages), raw turns already contain 100% of context
  if (windowMessages.length <= 2) {
    return {
      historyContextBlock: '',
      recentMessages: windowMessages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      strategy: 'minimal',
      analyzedCount: windowMessages.length,
    };
  }

  // Check in-memory summary cache first
  const fingerprint = buildWindowFingerprint(windowMessages);
  const cached = summaryCache.get(conversationId);
  if (cached && cached.fingerprint === fingerprint && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    return {
      historyContextBlock: cached.historyContextBlock,
      recentMessages,
      strategy: 'cache',
      analyzedCount: windowMessages.length,
      summarizerModel: cached.summarizerModel,
    };
  }

  // Format last <=15 messages compactly for the lightweight summarizer
  const transcript = windowMessages
    .map((m, i) => `${i + 1}. ${m.role === 'user' ? 'User' : 'Assistant'}: ${compactMessageText(m.content, 480)}`)
    .join('\n');

  const summarizerSystemPrompt =
    'You are a high-precision conversation memory compressor. Condense the provided conversation transcript into a compact, factual structured summary so the main assistant never loses prior intent, facts, constraints, or pending topics.';

  const summarizerUserPrompt = `Condense the last ${windowMessages.length} messages below into a concise structured block (under 180 words) using EXACTLY these 4 bullet labels (write in the same language as the conversation):
- Prior Intent & Active Topic: <what the user has been trying to achieve across the session>
- Key Facts & Decisions: <concrete entities, equations, solutions, tech choices, or answers already given>
- User Constraints: <language, style, level, formatting preferences, or explicit exclusions>
- Unresolved / Open Topics: <pending sub-questions, unanswered items, or next steps, or "None">

Upcoming user message (for relevance focus only): ${compactMessageText(currentPrompt, 180)}

Transcript:
${transcript}

Output ONLY the 4 bullet lines wrapped inside [HISTORY-CONTEXT] and [/HISTORY-CONTEXT].`;

  const lightweightPool = selectLightweightModels(candidateModels);
  const summarizerMessages = [
    { role: 'system', content: summarizerSystemPrompt },
    { role: 'user', content: summarizerUserPrompt },
  ];

  // Try direct lightweight OpenRouter call if client key is available, else use /api/chat proxy
  if (apiKey && apiKey.trim().length > 0) {
    for (const modelId of lightweightPool) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
            'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://latshin.ai',
            'X-Title': 'Latshin AI Summarizer',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: modelId,
            messages: summarizerMessages,
            temperature: 0.2,
            max_tokens: 340,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!res.ok) continue;
        const json = await res.json().catch(() => null);
        const content = json?.choices?.[0]?.message?.content;
        if (typeof content === 'string' && content.trim().length >= 25) {
          const formatted = normalizeStructuredSummary(content, windowMessages.length);
          const resolvedModel = json?.model || modelId;
          summaryCache.set(conversationId, {
            fingerprint,
            historyContextBlock: formatted,
            summarizerModel: resolvedModel,
            createdAt: Date.now(),
          });
          return {
            historyContextBlock: formatted,
            recentMessages,
            strategy: 'llm',
            analyzedCount: windowMessages.length,
            summarizerModel: resolvedModel,
          };
        }
      } catch {
        // Try next lightweight candidate or fall back cleanly
      }
    }
  } else {
    try {
      const proxyRes = await fetch(backendUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateModels: lightweightPool,
          messages: summarizerMessages,
          temperature: 0.2,
          max_tokens: 340,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (proxyRes.ok) {
        const proxyData = await proxyRes.json().catch(() => null);
        if (typeof proxyData?.content === 'string' && proxyData.content.trim().length >= 25) {
          const formatted = normalizeStructuredSummary(proxyData.content, windowMessages.length);
          summaryCache.set(conversationId, {
            fingerprint,
            historyContextBlock: formatted,
            summarizerModel: proxyData.model || lightweightPool[0],
            createdAt: Date.now(),
          });
          return {
            historyContextBlock: formatted,
            recentMessages,
            strategy: 'llm',
            analyzedCount: windowMessages.length,
            summarizerModel: proxyData.model || lightweightPool[0],
          };
        }
      }
    } catch {
      // Fall back cleanly to deterministic context extraction
    }
  }

  // Deterministic heuristic fallback (always fast & reliable when offline or rate-limited)
  const fallbackBlock = buildDeterministicHistoryContext(windowMessages, currentPrompt);

  return {
    historyContextBlock: fallbackBlock,
    recentMessages,
    strategy: 'heuristic',
    analyzedCount: windowMessages.length,
  };
}
