import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import { serve } from 'inngest/express';
import { prisma } from './db';
import { inngest } from './inngest/client';
import { generateRemoteVideo } from './inngest/functions/generate-remote-video';
import { modifyVideo, runModifyPipeline } from './inngest/functions/modify-video';
import { runPipeline } from './lib/pipeline-runner';
import { logger } from './logger';
import { ajProjects, ajChat } from './lib/arcjet';
import { checkCredits, deductCredits, refundCredits } from './lib/credits';
import { clerkWebhookHandler } from './webhooks/clerk';

const app = express();
const PORT = Number(process.env['PORT'] ?? 3001);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Clerk webhook — raw body needed for svix signature verification ───────────
app.post(
  '/api/webhooks/clerk',
  express.raw({ type: 'application/json' }),
  (req, res, next) => {
    // Parse raw body back to JSON for our handler (after svix verification used raw)
    if (Buffer.isBuffer(req.body)) {
      try { req.body = JSON.parse(req.body.toString('utf8')); } catch { /* ignore */ }
    }
    next();
  },
  (req, res) => void clerkWebhookHandler(req, res)
);

app.use('/api/inngest', serve({ client: inngest, functions: [generateRemoteVideo, modifyVideo] }));

interface SyncUserBody {
  clerkId: string;
  email: string;
  fullName?: string;
}

app.post('/api/users/sync', async (req: Request, res: Response) => {
  try {
    const { clerkId, email, fullName } = req.body as SyncUserBody;

    if (!clerkId || typeof clerkId !== 'string') {
      return res.status(400).json({ error: 'clerkId is required' });
    }
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'email is required' });
    }

    const username = email.split('@')[0] ?? clerkId;

    // Upsert prevents duplicate-key 500s from concurrent sign-in requests.
    const user = await prisma.user.upsert({
      where: { clerkId },
      update: {
        email,
        fullName: fullName ?? null,
      },
      create: {
        clerkId,
        email,
        username,
        fullName: fullName ?? null,
        credits: 100,
      },
    });

    return res.status(200).json({ user, created: false });
  } catch (error) {
    logger.error({ error }, 'Failed to sync user');
    return res.status(500).json({ error: 'Failed to sync user' });
  }
});

// GET /api/users/:clerkId/projects — list all projects for a user
app.get('/api/users/:clerkId/projects', async (req: Request, res: Response) => {
  try {
    const { clerkId } = req.params as { clerkId: string };
    const user = await prisma.user.findUnique({ where: { clerkId } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    const projects = await prisma.project.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, projectId: true, title: true, prompt: true,
        duration: true, aspectRatio: true, status: true, themeConfig: true, createdAt: true,
        generatedVideos: { select: { url: true }, take: 1 },
      },
    });
    return res.json({ projects });
  } catch (err) {
    logger.error({ err }, 'Failed to list projects');
    return res.status(500).json({ error: 'Failed to list projects' });
  }
});

app.get('/api/users/:clerkId/credits', async (req: Request, res: Response) => {
  try {
    const { clerkId } = req.params;
    const user = await prisma.user.findUnique({
      where: { clerkId },
      select: { credits: true },
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.status(200).json({ credits: user.credits });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch credits');
    return res.status(500).json({ error: 'Failed to fetch credits' });
  }
});

// Dev/admin: top up credits. Requires secret header to prevent abuse.
app.post('/api/users/:clerkId/credits/topup', async (req: Request, res: Response) => {
  try {
    const adminSecret = process.env['ADMIN_SECRET'];
    if (!adminSecret || req.headers['x-admin-secret'] !== adminSecret) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { clerkId } = req.params;
    const amount = Number((req.body as { amount?: number }).amount ?? 100);
    const user = await prisma.user.update({
      where: { clerkId },
      data: { credits: { increment: amount } },
      select: { credits: true },
    });
    return res.status(200).json({ credits: user.credits });
  } catch (error) {
    logger.error({ error }, 'Failed to top up credits');
    return res.status(500).json({ error: 'Failed to top up credits' });
  }
});

interface CreateProjectBody {
  clerkId: string;
  prompt: string;
  duration: number;
  aspectRatio: string;
}

const VALID_DURATIONS = [5, 10, 15, 20];
const VALID_ASPECT_RATIOS = ['16:9', '9:16'];
const MAX_PROMPT_LENGTH = 2000;

function deriveTitle(prompt: string): string {
  const firstLine = prompt.split('\n')[0] ?? '';
  const trimmed = firstLine.trim();
  if (trimmed.length <= 60) return trimmed;
  return `${trimmed.slice(0, 57)}...`;
}

app.post('/api/projects', async (req: Request, res: Response) => {
  try {
    const { clerkId, prompt, duration, aspectRatio } = req.body as CreateProjectBody;

    // ── 1. Input validation ────────────────────────────────────────────────
    if (!clerkId || typeof clerkId !== 'string') {
      return res.status(400).json({ error: 'clerkId is required' });
    }
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'prompt is required' });
    }
    if (prompt.length > MAX_PROMPT_LENGTH) {
      return res.status(400).json({ error: `prompt must not exceed ${MAX_PROMPT_LENGTH} characters` });
    }
    if (!VALID_DURATIONS.includes(Number(duration))) {
      return res.status(400).json({ error: 'duration must be 5, 10, 15, or 20' });
    }
    if (!VALID_ASPECT_RATIOS.includes(aspectRatio)) {
      return res.status(400).json({ error: 'aspectRatio must be 16:9 or 9:16' });
    }

    // ── 2. Resolve user ────────────────────────────────────────────────────
    const user = await prisma.user.findUnique({ where: { clerkId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // ── 3. Arcjet security: bot detection, rate limiting, quota protection ─
    // Wrapped in try/catch so an Arcjet service error never blocks project creation.
    try {
      const arcjetDecision = await ajProjects.protect(req, { userId: user.id, requested: 1 });

      if (arcjetDecision.isDenied()) {
        const reason = arcjetDecision.reason;

        if (reason.isRateLimit()) {
          logger.warn(
            { userId: user.id, clerkId, rule: 'rate-limit', resetTime: reason.resetTime },
            '[arcjet] Rate limit exceeded'
          );
          return res.status(429).json({
            error: 'Too many requests. Please wait before generating another video.',
            retryAfter: reason.resetTime,
          });
        }

        if (reason.isBot()) {
          logger.warn(
            { userId: user.id, clerkId, rule: 'bot-detection', botType: reason.botType },
            '[arcjet] Bot request blocked'
          );
          return res.status(403).json({
            error: 'Automated requests are not permitted.',
          });
        }

        if (reason.isShield()) {
          logger.warn(
            { userId: user.id, clerkId, rule: 'shield' },
            '[arcjet] Shield rule triggered'
          );
          return res.status(403).json({
            error: 'Request blocked by security policy.',
          });
        }

        logger.warn(
          { userId: user.id, clerkId, decision: arcjetDecision },
          '[arcjet] Request denied'
        );
        return res.status(403).json({ error: 'Request denied by security policy.' });
      }

      if (arcjetDecision.isErrored()) {
        logger.error(
          { userId: user.id, error: arcjetDecision.reason },
          '[arcjet] Arcjet evaluation errored — failing open'
        );
      }
    } catch (arcjetErr) {
      // Arcjet itself threw (e.g. missing IP, network issue) — fail open and continue.
      logger.warn({ userId: user.id, error: arcjetErr }, '[arcjet] protect() threw — failing open');
    }

    // ── 4. Credit validation ───────────────────────────────────────────────
    const creditCheck = await checkCredits(user.id, 'NEW_VIDEO');
    if (!creditCheck.ok) {
      return res.status(402).json({
        error: creditCheck.message,
        credits: creditCheck.credits,
      });
    }

    // ── 5. Deduct credits before starting the pipeline ────────────────────
    await deductCredits(user.id, 'NEW_VIDEO');

    // ── 6. Create project record ───────────────────────────────────────────
    let project;
    try {
      project = await prisma.project.create({
        data: {
          userId: user.id,
          title: deriveTitle(prompt),
          prompt: prompt.trim(),
          duration: Number(duration),
          aspectRatio,
          status: 'pending',
        },
      });
    } catch (createError) {
      // Refund credits if project creation fails.
      await refundCredits(user.id, 'NEW_VIDEO').catch((refundErr) =>
        logger.error({ userId: user.id, error: refundErr }, 'Failed to refund credits after project creation error')
      );
      throw createError;
    }

    // ── 7. Trigger background video generation pipeline ───────────────────
    // Use Inngest Cloud only when a public serve host is configured so it can
    // call back. In local/sandbox environments always run in-process.
    const inngestServeHost = process.env['INNGEST_SERVE_HOST'];
    if (inngestServeHost) {
      try {
        await inngest.send({ name: 'video/generate', data: { projectId: project.projectId } });
        logger.info({ projectId: project.projectId }, 'Pipeline queued via Inngest Cloud');
      } catch (sendError) {
        logger.warn({ projectId: project.projectId, error: sendError }, 'Inngest send failed — falling back to in-process runner');
        setImmediate(() => { void runPipeline(project.projectId); });
      }
    } else {
      logger.info({ projectId: project.projectId }, 'No INNGEST_SERVE_HOST — running pipeline in-process');
      setImmediate(() => { void runPipeline(project.projectId); });
    }

    logger.info(
      { userId: user.id, projectId: project.projectId, creditRemaining: creditCheck.credits - 30 },
      'Project created and pipeline triggered'
    );

    return res.status(201).json({ project });
  } catch (error) {
    logger.error({ error }, 'Failed to create project');
    return res.status(500).json({ error: 'Failed to create project' });
  }
});

app.get('/api/projects/:projectId', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;

    const project = await prisma.project.findUnique({
      where: { projectId },
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }

    return res.status(200).json({ project });
  } catch (error) {
    console.error('Failed to fetch project:', error);
    return res.status(500).json({ error: 'Failed to fetch project' });
  }
});

// PATCH /api/projects/:projectId/theme — live theme auto-save
app.patch('/api/projects/:projectId/theme', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const patch = req.body as Record<string, unknown>;

    if (!patch || typeof patch !== 'object' || Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'Request body must be a non-empty theme patch object' });
    }

    // Only allow safe, known theme keys to prevent arbitrary field injection.
    const ALLOWED_KEYS = new Set([
      'name','backgroundColor','surfaceColor','primaryColor','accentColor',
      'textColor','fontFamily','headingSize','bodySize','sceneCount',
    ]);
    const safePatch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (ALLOWED_KEYS.has(k)) safePatch[k] = v;
    }
    if (Object.keys(safePatch).length === 0) {
      return res.status(400).json({ error: 'No valid theme keys provided' });
    }

    const project = await prisma.project.findUnique({
      where: { projectId },
      select: { themeConfig: true },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    // Deep-merge: existing config + patch (patch wins on conflict).
    const merged = { ...(project.themeConfig as Record<string, unknown> ?? {}), ...safePatch };

    const updated = await prisma.project.update({
      where: { projectId },
      data: { themeConfig: merged },
      select: { themeConfig: true },
    });

    logger.info({ projectId, keys: Object.keys(safePatch) }, '[theme] Auto-saved theme patch');
    return res.status(200).json({ themeConfig: updated.themeConfig });
  } catch (error) {
    logger.error({ error }, 'Failed to patch theme config');
    return res.status(500).json({ error: 'Failed to update theme' });
  }
});

// ── GET /api/projects/:projectId/chat — full history ──────────────────────────
app.get('/api/projects/:projectId/chat', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const messages = await prisma.chatMessage.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
    });
    return res.status(200).json({ messages });
  } catch (error) {
    logger.error({ error }, 'Failed to fetch chat history');
    return res.status(500).json({ error: 'Failed to fetch chat history' });
  }
});

// ── POST /api/projects/:projectId/chat — send a message ──────────────────────
app.post('/api/projects/:projectId/chat', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { clerkId, message } = req.body as { clerkId: string; message: string };

    if (!clerkId) return res.status(400).json({ error: 'clerkId is required' });
    if (!message?.trim()) return res.status(400).json({ error: 'message is required' });

    // ── 1. Resolve user ───────────────────────────────────────────────────
    const user = await prisma.user.findUnique({ where: { clerkId } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    // ── 2. Verify project exists and belongs to user ──────────────────────
    const project = await prisma.project.findUnique({ where: { projectId } });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    if (project.userId !== user.id) return res.status(403).json({ error: 'Forbidden' });
    if (project.status !== 'completed') {
      return res.status(422).json({ error: 'Video must be completed before requesting modifications' });
    }

    // ── 3. Arcjet rate limiting ───────────────────────────────────────────
    const arcjetDecision = await ajChat.protect(req, { userId: user.id, requested: 1 });
    if (arcjetDecision.isDenied()) {
      const reason = arcjetDecision.reason;
      if (reason.isRateLimit()) {
        return res.status(429).json({ error: 'Too many messages. Please wait a moment.' });
      }
      return res.status(403).json({ error: 'Request blocked by security policy.' });
    }

    // ── 4. Credit check (15 credits for MODIFY_VIDEO) ────────────────────
    const creditCheck = await checkCredits(user.id, 'MODIFY_VIDEO');
    if (!creditCheck.ok) {
      return res.status(402).json({ error: creditCheck.message, credits: creditCheck.credits });
    }

    // ── 5. Save user message ──────────────────────────────────────────────
    const userMsg = await prisma.chatMessage.create({
      data: {
        projectId,
        role: 'user',
        content: message.trim(),
        metadata: { status: 'pending', creditsCost: 15 },
      },
    });

    // ── 6. Trigger modify-video pipeline (in-process, fire-and-forget) ───
    const inngestServeHost = process.env['INNGEST_SERVE_HOST'];
    if (inngestServeHost) {
      try {
        await inngest.send({
          name: 'video/modify',
          data: { projectId, messageId: userMsg.id, userId: user.id, userMessage: message.trim() },
        });
        logger.info({ projectId }, '[chat] Modify pipeline queued via Inngest');
      } catch {
        setImmediate(() => void runModifyPipeline({
          projectId, messageId: userMsg.id, userId: user.id, userMessage: message.trim(),
        }));
      }
    } else {
      setImmediate(() => void runModifyPipeline({
        projectId, messageId: userMsg.id, userId: user.id, userMessage: message.trim(),
      }));
    }

    return res.status(202).json({
      message: userMsg,
      status: 'processing',
      creditCost: 15,
      creditsRemaining: creditCheck.credits,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to process chat message');
    return res.status(500).json({ error: 'Failed to process chat message' });
  }
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
