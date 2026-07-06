import { prisma } from '../../db';
import { logger } from '../../logger';
import { generateVideoPrompt } from '../../lib/gemini';
import {
  generateRemotionComposition,
  generateThemeConfig,
} from '../../lib/remotion-composition';
import { inngest } from '../client';

interface GenerateVideoEvent {
  data: {
    projectId: string;
  };
}

export const generateRemoteVideo = inngest.createFunction(
  {
    id: 'generate-remote-video',
    name: 'Generate remote video',
    triggers: { event: 'video/generate' },
    onFailure: async ({ event, error }) => {
      const { projectId } = (event as GenerateVideoEvent).data;
      logger.error(
        { projectId, error: error.message },
        'generate-remote-video pipeline failed after retries'
      );
      try {
        await prisma.project.update({
          where: { projectId },
          data: { status: 'failed' },
        });
      } catch (dbError) {
        logger.error(
          { projectId, error: (dbError as Error).message },
          'Failed to update project status to failed'
        );
      }
    },
  },
  async ({ event, step }) => {
    const { projectId } = (event as GenerateVideoEvent).data;
    logger.info({ projectId }, 'Starting generate-remote-video pipeline');

    // Mark project as generating at the start of the pipeline.
    await step.run('mark-generating', async () => {
      await prisma.project.update({
        where: { projectId },
        data: { status: 'generating' },
      });
      logger.info({ projectId }, 'Marked project as generating');
    });

    // Step 1: Retrieve project information.
    const project = await step.run('retrieve-project', async () => {
      const record = await prisma.project.findUnique({
        where: { projectId },
      });
      if (!record) {
        throw new Error(`Project not found: ${projectId}`);
      }
      logger.info({ projectId, title: record.title }, 'Retrieved project');
      return record;
    });

    // Step 2: Generate AI video prompt with Gemini.
    const generatedPrompt = await step.run('generate-ai-prompt', async () => {
      const prompt = await generateVideoPrompt(
        project.prompt,
        project.duration,
        project.aspectRatio
      );
      logger.info(
        { projectId, sceneCount: prompt.scenes.length },
        'Generated AI video prompt'
      );
      return prompt;
    });

    // Step 3: Generate theme configuration.
    const themeConfig = await step.run('generate-theme-config', async () => {
      const theme = generateThemeConfig(generatedPrompt);
      logger.info({ projectId, themeName: theme.name }, 'Generated theme config');
      return theme;
    });

    // Step 4: Generate Remotion composition code.
    const remotionComposition = await step.run(
      'generate-remotion-composition',
      async () => {
        const code = generateRemotionComposition(generatedPrompt, themeConfig);
        logger.info({ projectId, codeLength: code.length }, 'Generated Remotion composition code');
        return code;
      }
    );

    // Step 5: Persist generated assets within a transaction.
    await step.run('persist-generated-assets', async () => {
      await prisma.$transaction(async (tx) => {
        await tx.project.update({
          where: { projectId },
          data: {
            status: 'completed',
            aiPrompt: JSON.stringify(generatedPrompt),
            themeConfig: themeConfig as Record<string, unknown>,
            remotionComposition,
          },
        });
      });
      logger.info({ projectId }, 'Persisted generated assets and updated status');
    });

    return {
      completed: true,
      projectId,
      sceneCount: generatedPrompt.scenes.length,
      duration: generatedPrompt.duration,
    };
  }
);

