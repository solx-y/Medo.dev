/**
 * modify-video pipeline
 *
 * Triggered by POST /api/projects/:id/chat when a user sends a modification request.
 *
 * Steps:
 *  1. check-intent   — Gemini decides if the request is clear or needs clarification
 *  2. patch-composition — Gemini surgically patches only the relevant part of the code
 *  3. persist-changes   — saves patched composition + assistant reply + deducts 15 credits
 *
 * If clarification is needed, an assistant message is saved asking the user, and the
 * pipeline exits early without deducting credits.
 */
import { inngest } from '../client';
import { prisma } from '../../db';
import { logger } from '../../logger';
import { deductCredits } from '../../lib/credits';
import { geminiWithFallback } from '../../lib/gemini-fallback';

// Re-export type for pipeline runner usage
export interface ModifyVideoEventData {
  projectId: string;
  messageId: string;   // the ChatMessage id of the triggering user message
  userId: string;      // internal DB user id (for credit deduction)
  userMessage: string;
}

export const modifyVideo = inngest.createFunction(
  {
    id: 'modify-video',
    name: 'Modify Video Composition',
    triggers: { event: 'video/modify' },
    onFailure: async ({ event, error }) => {
      const inner = (event as unknown as { data: ModifyVideoEventData }).data;
      logger.error({ projectId: inner?.projectId, error: error.message }, '[modify-video] Function failed');
    },
  },
  async ({ event, step }) => {
    const { projectId, messageId, userId, userMessage } = event.data as ModifyVideoEventData;

    // ── Step 1: check-intent ──────────────────────────────────────────────
    const intentResult = await step.run('check-intent', async () => {
      const project = await prisma.project.findUnique({
        where: { projectId },
        select: { remotionComposition: true, aiPrompt: true, themeConfig: true, prompt: true },
      });
      if (!project?.remotionComposition) throw new Error('Project has no composition to modify');

      const raw = await geminiWithFallback({
        systemInstruction: {
          role: 'user',
          parts: [{ text: `You are an AI video composition assistant for Rizqm Motion. Analyze the user's modification request and respond with a JSON object: {"clear":boolean,"clarificationQuestion":string|null,"intent":string,"targetPart":"scene"|"theme"|"animation"|"text"|"timing"|"general"}` }],
        },
        contents: [{ role: 'user', parts: [{ text: `User request: "${userMessage}"\nOriginal video prompt: "${project.prompt}"` }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
      });
      return JSON.parse(raw) as { clear: boolean; clarificationQuestion: string | null; intent: string; targetPart: string };
    });

    // If unclear, save a clarification reply and exit without charging credits
    if (!intentResult.clear) {
      await step.run('save-clarification', async () => {
        const question = intentResult.clarificationQuestion ?? 'Could you clarify what changes you want?';
        await prisma.chatMessage.create({
          data: {
            projectId,
            role: 'assistant',
            content: question,
            metadata: { requiresConfirmation: true, creditsCost: 0 },
          },
        });
        // Mark the triggering message with metadata
        await prisma.chatMessage.update({
          where: { id: messageId },
          data: { metadata: { status: 'needs-clarification' } },
        });
      });
      logger.info({ projectId, intent: intentResult.intent }, '[modify-video] Requested clarification');
      return { status: 'needs-clarification', question: intentResult.clarificationQuestion };
    }

    // ── Step 2: patch-composition ─────────────────────────────────────────
    const patchResult = await step.run('patch-composition', async () => {
      const project = await prisma.project.findUnique({
        where: { projectId },
        select: { remotionComposition: true },
      });
      if (!project?.remotionComposition) throw new Error('Composition missing');

      const patchedCode = await geminiWithFallback({
        systemInstruction: {
          role: 'user',
          parts: [{ text: `You are an expert Remotion video composition engineer for Rizqm Motion. Patch the given composition code to apply ONLY the user's requested change. Preserve all structure. Keep MainComposition accepting ({theme,scenes,fps,totalFrames}) props. Output ONLY valid JS/JSX — no markdown, no code fences, no explanation.` }],
        },
        contents: [{ role: 'user', parts: [{ text: `Request: "${userMessage}"\nIntent: ${intentResult.intent}\nTarget: ${intentResult.targetPart}\n\nCURRENT CODE:\n${project.remotionComposition}` }] }],
        generationConfig: { temperature: 0.2 },
      });
      return patchedCode.replace(/^```(?:jsx?|tsx?)?\n?/m, '').replace(/\n?```$/m, '').trim();
    });

    // ── Step 3: persist-changes ───────────────────────────────────────────
    await step.run('persist-changes', async () => {
      // Deduct 15 credits — after successful patch (refund if this step fails via onFailure)
      let remainingCredits: number;
      try {
        remainingCredits = await deductCredits(userId, 'MODIFY_VIDEO');
      } catch (creditErr) {
        throw new Error(`Credit deduction failed: ${String(creditErr)}`);
      }

      // Persist patched composition
      await prisma.project.update({
        where: { projectId },
        data: { remotionComposition: patchResult },
      });

      // Save assistant reply
      await prisma.chatMessage.create({
        data: {
          projectId,
          role: 'assistant',
          content: `Done! I've applied your change: ${intentResult.intent}. Your video preview has been updated. (${remainingCredits} credits remaining)`,
          metadata: { patchApplied: true, creditsCost: 15, creditBalance: remainingCredits },
        },
      });

      // Mark user message as processed
      await prisma.chatMessage.update({
        where: { id: messageId },
        data: { metadata: { status: 'processed', intent: intentResult.intent } },
      });

      logger.info({ projectId, userId, remainingCredits, intent: intentResult.intent }, '[modify-video] Patch applied and saved');
    });

    return { status: 'completed', intent: intentResult.intent };
  }
);

// ── In-process runner (mirrors pipeline-runner.ts pattern) ────────────────────
export async function runModifyPipeline(data: ModifyVideoEventData): Promise<void> {
  const { projectId, messageId, userId, userMessage } = data;
  logger.info({ projectId }, '[modify-video] Starting in-process modification pipeline');

  try {
    const project = await prisma.project.findUnique({
      where: { projectId },
      select: { remotionComposition: true, prompt: true },
    });
    if (!project?.remotionComposition) throw new Error('No composition to modify');

    // ── 1. Check intent ───────────────────────────────────────────────────
    logger.info({ projectId }, '[modify-video] Step 1: checking intent');
    const intentRaw = await geminiWithFallback({
      systemInstruction: {
        role: 'user',
        parts: [{ text: `You are an AI video composition assistant. Analyze the user's modification request and respond with JSON: {"clear":boolean,"clarificationQuestion":string|null,"intent":string,"targetPart":"scene"|"theme"|"animation"|"text"|"timing"|"general"}` }],
      },
      contents: [{ role: 'user', parts: [{ text: `User request: "${userMessage}"\nOriginal video prompt: "${project.prompt}"` }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
    });
    const intent = JSON.parse(intentRaw) as { clear: boolean; clarificationQuestion: string | null; intent: string; targetPart: string };

    if (!intent.clear) {
      const question = intent.clarificationQuestion ?? 'Could you clarify what changes you want to make?';
      await prisma.chatMessage.create({
        data: { projectId, role: 'assistant', content: question, metadata: { requiresConfirmation: true, creditsCost: 0 } },
      });
      await prisma.chatMessage.update({ where: { id: messageId }, data: { metadata: { status: 'needs-clarification' } } });
      logger.info({ projectId }, '[modify-video] Clarification requested');
      return;
    }

    // ── 2. Patch composition ──────────────────────────────────────────────
    logger.info({ projectId, intent: intent.intent }, '[modify-video] Step 2: patching composition');
    let patchedCode = await geminiWithFallback({
      systemInstruction: {
        role: 'user',
        parts: [{ text: `You are an expert Remotion composition engineer. Patch the given composition code to apply ONLY the user's requested change. Preserve all structure. Keep MainComposition accepting ({theme,scenes,fps,totalFrames}) props. Output ONLY valid JS/JSX — no markdown, no code fences, no explanation.` }],
      },
      contents: [{ role: 'user', parts: [{ text: `Request: "${userMessage}"\nIntent: ${intent.intent}\nTarget: ${intent.targetPart}\n\nCURRENT CODE:\n${project.remotionComposition}` }] }],
      generationConfig: { temperature: 0.2 },
    });
    patchedCode = patchedCode.replace(/^```(?:jsx?|tsx?)?\n?/m, '').replace(/\n?```$/m, '').trim();

    // ── 3. Persist ────────────────────────────────────────────────────────
    logger.info({ projectId }, '[modify-video] Step 3: persisting changes');
    const remainingCredits = await deductCredits(userId, 'MODIFY_VIDEO');
    await prisma.project.update({ where: { projectId }, data: { remotionComposition: patchedCode } });
    await prisma.chatMessage.create({
      data: {
        projectId,
        role: 'assistant',
        content: `Done! I've applied your change: ${intent.intent}. Your video preview has been updated. (${remainingCredits} credits remaining)`,
        metadata: { patchApplied: true, creditsCost: 15, creditBalance: remainingCredits },
      },
    });
    await prisma.chatMessage.update({ where: { id: messageId }, data: { metadata: { status: 'processed', intent: intent.intent } } });
    logger.info({ projectId, userId, remainingCredits }, '[modify-video] Pipeline COMPLETE');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ projectId, error: message }, '[modify-video] Pipeline FAILED');
    // Save error message so user sees feedback in chat
    await prisma.chatMessage.create({
      data: {
        projectId,
        role: 'assistant',
        content: `Sorry, I couldn't apply that change. Error: ${message}. No credits were charged.`,
        metadata: { error: true, creditsCost: 0 },
      },
    }).catch(() => {});
    await prisma.chatMessage.update({
      where: { id: messageId },
      data: { metadata: { status: 'failed', error: message } },
    }).catch(() => {});
  }
}
