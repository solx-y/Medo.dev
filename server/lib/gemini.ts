import { logger } from '../logger';

// Model preference order: try each in sequence until one succeeds.
// Newer models have separate quota pools; exhausting one falls through to the next.
const GEMINI_MODELS = [
  'gemini-2.5-flash-lite',  // newest lite — lowest latency, separate quota
  'gemini-2.5-flash',       // full flash — separate quota pool
  'gemini-2.0-flash-lite',  // fallback
  'gemini-2.0-flash',       // final fallback
];
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface VideoScene {
  startTime: number;
  endTime: number;
  description: string;
  visualStyle: string;
  transition: string;
}

export interface GeneratedVideoPrompt {
  summary: string;
  duration: number;
  aspectRatio: string;
  scenes: VideoScene[];
}

export async function generateVideoPrompt(
  userPrompt: string,
  duration: number,
  aspectRatio: string
): Promise<GeneratedVideoPrompt> {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) throw new Error('Missing GEMINI_API_KEY environment variable');

  const clampedDuration = Math.min(Math.max(duration, 5), 20);

  const systemInstruction =
    'You are a senior motion graphic video director. Given a user prompt, a target duration, and an aspect ratio, output a structured, scene-by-scene video plan. The video must be between 5 and 20 seconds long. Respond ONLY with a JSON object matching this schema: { "summary": string, "duration": number, "aspectRatio": string, "scenes": [{ "startTime": number, "endTime": number, "description": string, "visualStyle": string, "transition": string }] }. Ensure scene timings add up to exactly the requested duration, use only scene-by-scene descriptions, and keep descriptions concise and visually actionable.';

  const requestBody = JSON.stringify({
    systemInstruction: { role: 'user', parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: `User prompt: "${userPrompt}". Target duration: ${clampedDuration} seconds. Aspect ratio: ${aspectRatio}.` }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
  });

  // Try each model in preference order; skip on 429/quota exhaustion.
  let lastError: Error = new Error('All Gemini models exhausted');
  for (const model of GEMINI_MODELS) {
    const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`;
    logger.info({ model }, 'Trying Gemini model');

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      });
    } catch (networkErr) {
      lastError = networkErr instanceof Error ? networkErr : new Error(String(networkErr));
      continue;
    }

    if (response.status === 429 || response.status === 503) {
      const text = await response.text();
      logger.warn({ model, status: response.status }, 'Gemini quota/rate exceeded, trying next model');
      lastError = new Error(`${model}: ${response.status} ${text.slice(0, 200)}`);
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      logger.error({ model, status: response.status, body: text }, 'Gemini API request failed');
      throw new Error(`Gemini API request failed (${model}): ${response.status}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
    };

    const candidate = data.candidates?.[0];
    if (!candidate || candidate.finishReason === 'SAFETY') {
      throw new Error('Gemini API returned no usable response');
    }

    const rawText = candidate.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Gemini API response missing text content');

    let parsed: GeneratedVideoPrompt;
    try {
      parsed = JSON.parse(rawText) as GeneratedVideoPrompt;
    } catch (err) {
      logger.error({ rawText, err }, 'Failed to parse Gemini JSON response');
      throw new Error('Failed to parse Gemini response as JSON');
    }

    parsed.duration = Math.min(Math.max(parsed.duration, 5), 20);
    parsed.aspectRatio = aspectRatio;

    const totalSceneDuration = parsed.scenes.reduce((sum, s) => sum + (s.endTime - s.startTime), 0);
    if (Math.abs(totalSceneDuration - parsed.duration) > 0.5) {
      logger.warn({ totalSceneDuration, expectedDuration: parsed.duration }, 'Recomputing scene times');
      const chunk = parsed.duration / (parsed.scenes.length || 1);
      parsed.scenes = parsed.scenes.map((scene, i) => ({
        ...scene,
        startTime: Number((i * chunk).toFixed(2)),
        endTime: Number(((i + 1) * chunk).toFixed(2)),
      }));
    }

    logger.info({ model, summary: parsed.summary, sceneCount: parsed.scenes.length }, 'Generated video prompt');
    return parsed;
  }

  throw lastError;
}
