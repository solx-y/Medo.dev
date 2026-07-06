/**
 * Shared helper: POST to Gemini with automatic model fallback.
 * Tries models in preference order; skips on 429/503 quota errors.
 */

const GEMINI_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash',
];
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiRequest {
  systemInstruction?: { role: string; parts: Array<{ text: string }> };
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  generationConfig?: Record<string, unknown>;
}

export async function geminiWithFallback(body: GeminiRequest): Promise<string> {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY');

  let lastError: Error = new Error('All Gemini models exhausted');

  for (const model of GEMINI_MODELS) {
    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (networkErr) {
      lastError = networkErr instanceof Error ? networkErr : new Error(String(networkErr));
      continue;
    }

    if (response.status === 429 || response.status === 503) {
      const text = await response.text();
      lastError = new Error(`${model}: ${response.status} — ${text.slice(0, 120)}`);
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Gemini ${model} error ${response.status}: ${text.slice(0, 200)}`);
    }

    const data = await response.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error(`Gemini ${model} returned empty response`);
    return text;
  }

  throw lastError;
}
