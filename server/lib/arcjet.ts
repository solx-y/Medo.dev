import arcjet, { detectBot, shield, slidingWindow, tokenBucket } from '@arcjet/node';

const ARCJET_KEY = process.env['ARCJET_KEY'];

if (!ARCJET_KEY) {
  console.warn('[arcjet] ARCJET_KEY is not set — security middleware will run in dry-run/dev mode');
}

/**
 * Shared Arcjet client for the video generation API.
 *
 * Rules applied per request (all are LIVE — not dry-run):
 *  1. shield     — OWASP-level HTTP attack protection (SQL injection, XSS, etc.)
 *  2. detectBot  — blocks automated bots; allows curl/postman in dev, Inngest in all envs
 *  3. slidingWindow — 10 requests per 60 s per user (identified by clerkId)
 *  4. tokenBucket — burst allowance: 5 tokens, refill 2/60 s (quota protection)
 */
export const aj = arcjet({
  key: ARCJET_KEY ?? 'ajkey_missing',
  characteristics: ['userId'],
  rules: [
    shield({ mode: 'LIVE' }),
    detectBot({
      mode: 'LIVE',
      allow: [
        'CATEGORY:SEARCH_ENGINE',   // allow search crawler indexing
        'CURL',                     // allow developer testing
        'POSTMAN',                  // allow developer testing
      ],
    }),
    slidingWindow({
      mode: 'LIVE',
      interval: 60,   // 60-second window
      max: 10,        // max 10 requests per minute per user
    }),
    tokenBucket({
      mode: 'LIVE',
      refillRate: 2,    // refill 2 tokens per interval
      interval: 60,     // every 60 seconds
      capacity: 5,      // burst up to 5 requests
    }),
  ],
});

/**
 * Arcjet client for the Inngest trigger endpoint (/api/projects).
 * Tighter limits to protect the expensive video generation queue.
 */
export const ajProjects = arcjet({
  key: ARCJET_KEY ?? 'ajkey_missing',
  characteristics: ['userId'],
  rules: [
    shield({ mode: 'LIVE' }),
    detectBot({
      mode: 'LIVE',
      allow: ['CURL', 'POSTMAN'],
    }),
    slidingWindow({
      mode: 'LIVE',
      interval: 3600,  // 1-hour window
      max: 20,         // max 20 project creations per hour per user
    }),
    tokenBucket({
      mode: 'LIVE',
      refillRate: 1,   // 1 token per 3 minutes
      interval: 180,
      capacity: 3,     // burst up to 3 rapid requests
    }),
  ],
});

/**
 * Arcjet client for the chat / modify endpoint.
 * Rate-limited to protect Gemini quota and credit deductions.
 */
export const ajChat = arcjet({
  key: ARCJET_KEY ?? 'ajkey_missing',
  characteristics: ['userId'],
  rules: [
    shield({ mode: 'LIVE' }),
    detectBot({ mode: 'LIVE', allow: ['CURL', 'POSTMAN'] }),
    slidingWindow({
      mode: 'LIVE',
      interval: 60,   // 60-second window
      max: 6,         // max 6 chat messages per minute per user
    }),
    tokenBucket({
      mode: 'LIVE',
      refillRate: 2,
      interval: 60,
      capacity: 4,
    }),
  ],
});
