import { Model } from '../types';

export const DEFAULT_FREE_MODELS: Model[] = [
  {
    id: 'meta-llama/llama-3.3-70b-instruct:free',
    provider_id: 'openrouter',
    display_name: 'Llama 3.3 70B Instruct (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: true,
    fallback_rank: 1,
    context_length: 131072,
  },
  {
    id: 'deepseek/deepseek-r1:free',
    provider_id: 'openrouter',
    display_name: 'DeepSeek R1 Reasoning (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 2,
    context_length: 65536,
  },
  {
    id: 'google/gemini-2.0-flash-exp:free',
    provider_id: 'openrouter',
    display_name: 'Gemini 2.0 Flash (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 3,
    context_length: 1048576,
    supports_vision: true,
  },
  {
    id: 'qwen/qwen-2.5-72b-instruct:free',
    provider_id: 'openrouter',
    display_name: 'Qwen 2.5 72B Instruct (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 4,
    context_length: 32768,
  },
  {
    id: 'meta-llama/llama-3.1-8b-instruct:free',
    provider_id: 'openrouter',
    display_name: 'Llama 3.1 8B Instruct (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 5,
    context_length: 131072,
  },
  {
    id: 'mistralai/mistral-7b-instruct:free',
    provider_id: 'openrouter',
    display_name: 'Mistral 7B Instruct (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 6,
    context_length: 32768,
  },
];

export const VISION_FREE_MODELS: Model[] = [
  {
    id: 'google/gemma-4-31b-it:free',
    provider_id: 'openrouter',
    display_name: 'Google Gemma 4 31B Vision (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: true,
    fallback_rank: 1,
    context_length: 131072,
    supports_vision: true,
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    provider_id: 'openrouter',
    display_name: 'Google Gemma 4 26B A4B Vision (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 2,
    context_length: 131072,
    supports_vision: true,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    provider_id: 'openrouter',
    display_name: 'NVIDIA Nemotron 3.5 Super VL (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 3,
    context_length: 131072,
    supports_vision: true,
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    provider_id: 'openrouter',
    display_name: 'NVIDIA Nemotron 3 Nano Omni (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 4,
    context_length: 131072,
    supports_vision: true,
  },
  {
    id: 'inclusionai/ling-3.2-flash:free',
    provider_id: 'openrouter',
    display_name: 'inclusionAI Ling 3.2 Flash (Free)',
    pricing_prompt: 0,
    pricing_completion: 0,
    is_free: true,
    is_enabled: true,
    is_default: false,
    fallback_rank: 5,
    context_length: 131072,
    supports_vision: true,
  },
];

export const isVisionCapableModel = (model: Pick<Model, 'id' | 'supports_vision'>): boolean => {
  if (model.supports_vision) return true;
  const lower = model.id.toLowerCase();
  return (
    lower.includes('gemma-4') ||
    lower.includes('-vl') ||
    lower.includes('vision') ||
    lower.includes('omni') ||
    lower.includes('gemini-2') ||
    lower.includes('ling-3.2-flash') ||
    lower.includes('inkling-2') ||
    lower.includes('particle-1') ||
    lower.includes('dots-3')
  );
};

/**
 * Score a model by capabilities to recommend default fallback ordering
 */
const scoreModel = (id: string, name: string): number => {
  const lower = (id + ' ' + name).toLowerCase();
  if (lower.includes('deepseek-r1')) return 100;
  if (lower.includes('llama-3.3-70b')) return 95;
  if (lower.includes('gemini-2.0-flash')) return 90;
  if (lower.includes('qwen-2.5-72b')) return 88;
  if (lower.includes('deepseek-chat') || lower.includes('deepseek-v3')) return 85;
  if (lower.includes('llama-3.1-70b')) return 82;
  if (lower.includes('mistral-small') || lower.includes('gemma-2-27b')) return 80;
  if (lower.includes('llama-3.1-8b') || lower.includes('mistral-7b')) return 75;
  if (lower.includes('qwen')) return 70;
  return 50;
};

/**
 * Fetches all free models live from OpenRouter public API
 */
export async function fetchLiveFreeOpenRouterModels(): Promise<Model[]> {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      headers: {
        'HTTP-Referer': window.location.origin,
        'X-Title': 'Latshin AI',
      },
    });

    if (!res.ok) {
      console.warn(`OpenRouter models API returned HTTP ${res.status}, falling back to defaults`);
      return DEFAULT_FREE_MODELS;
    }

    const json = await res.json();
    const rawList: any[] = Array.isArray(json?.data) ? json.data : [];

    // Filter models that are marked free (:free suffix or 0 pricing)
    const freeRaw = rawList.filter((m: any) => {
      const isFreeId = typeof m.id === 'string' && m.id.endsWith(':free');
      const isZeroPrice = m.pricing && (
        (m.pricing.prompt === '0' || m.pricing.prompt === 0) &&
        (m.pricing.completion === '0' || m.pricing.completion === 0)
      );
      return isFreeId || isZeroPrice;
    });

    if (freeRaw.length === 0) {
      return DEFAULT_FREE_MODELS;
    }

    // Sort by capability score descending
    const sorted = [...freeRaw].sort((a, b) => {
      const scoreA = scoreModel(a.id, a.name || '');
      const scoreB = scoreModel(b.id, b.name || '');
      return scoreB - scoreA;
    });

    // Map to Model interface
    const mapped: Model[] = sorted.map((m: any, idx: number) => ({
      id: m.id,
      provider_id: 'openrouter',
      display_name: m.name ? `${m.name}` : m.id,
      pricing_prompt: 0,
      pricing_completion: 0,
      is_free: true,
      is_enabled: true,
      is_default: idx === 0,
      fallback_rank: idx + 1,
      context_length: m.context_length || 32768,
      supports_vision:
        Array.isArray(m.architecture?.input_modalities) &&
        m.architecture.input_modalities.includes('image'),
    }));

    return mapped;
  } catch (error) {
    console.error('Error fetching live OpenRouter free models:', error);
    return DEFAULT_FREE_MODELS;
  }
}
