/**
 * pipeline-runner.ts
 *
 * Executes the video generation pipeline as a background async task within
 * the Node.js process. Used when Inngest Cloud cannot reach the local server
 * (i.e. localhost:3001 is not publicly accessible).
 *
 * Steps mirror the Inngest function in generate-remote-video.ts:
 *  1. mark-generating
 *  2. retrieve-project
 *  3. generate-ai-prompt   (Gemini)
 *  4. generate-theme-config
 *  5. generate-remotion-composition
 *  6. persist-generated-assets
 */
import { prisma } from '../db';
import { logger } from '../logger';
import { generateVideoPrompt } from './gemini';
import { generateThemeConfig, generateRemotionComposition } from './remotion-composition';

export async function runPipeline(projectId: string): Promise<void> {
  logger.info({ projectId }, '[pipeline] Starting background pipeline');

  try {
    // Step 1: mark generating
    await prisma.project.update({
      where: { projectId },
      data: { status: 'generating' },
    });
    logger.info({ projectId }, '[pipeline] Step 1: marked generating');

    // Step 2: retrieve project
    const project = await prisma.project.findUnique({ where: { projectId } });
    if (!project) throw new Error(`Project not found: ${projectId}`);
    logger.info({ projectId, title: project.title }, '[pipeline] Step 2: retrieved project');

    // Step 3: generate AI prompt via Gemini
    const generatedPrompt = await generateVideoPrompt(
      project.prompt,
      project.duration,
      project.aspectRatio
    );
    logger.info(
      { projectId, sceneCount: generatedPrompt.scenes.length },
      '[pipeline] Step 3: generated AI prompt'
    );

    // Step 4: generate theme config
    const themeConfig = generateThemeConfig(generatedPrompt);
    logger.info({ projectId, theme: themeConfig.name }, '[pipeline] Step 4: generated theme config');

    // Step 5: generate Remotion composition code
    const remotionComposition = generateRemotionComposition(generatedPrompt, themeConfig);
    logger.info(
      { projectId, codeLength: remotionComposition.length },
      '[pipeline] Step 5: generated Remotion composition'
    );

    // Step 6: persist all generated assets
    await prisma.project.update({
      where: { projectId },
      data: {
        status: 'completed',
        aiPrompt: JSON.stringify(generatedPrompt),
        themeConfig: themeConfig as Record<string, unknown>,
        remotionComposition,
      },
    });
    logger.info({ projectId }, '[pipeline] Step 6: persisted — pipeline COMPLETE');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ projectId, error: message }, '[pipeline] Pipeline FAILED — marking project as failed');
    await prisma.project.update({
      where: { projectId },
      data: { status: 'failed' },
    }).catch((dbErr: unknown) =>
      logger.error({ projectId, dbErr }, '[pipeline] Could not update project status to failed')
    );
  }
}
