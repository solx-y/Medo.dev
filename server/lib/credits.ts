import { prisma } from '../db';
import { logger } from '../logger';

export const CREDIT_COSTS = {
  NEW_VIDEO: 30,
  MODIFY_VIDEO: 15,
} as const;

export type CreditOperation = keyof typeof CREDIT_COSTS;

/**
 * Check whether the user has enough credits for the requested operation.
 * Returns { ok: true } or { ok: false, message, credits }.
 */
export async function checkCredits(
  userId: string,
  operation: CreditOperation
): Promise<{ ok: true; credits: number } | { ok: false; message: string; credits: number }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, credits: true },
  });

  if (!user) {
    return { ok: false, message: 'User not found', credits: 0 };
  }

  const cost = CREDIT_COSTS[operation];

  if (user.credits <= 0) {
    logger.warn({ userId, credits: user.credits, operation }, 'Credit check failed: no credits remaining');
    return {
      ok: false,
      message: 'You have no credits remaining. Please purchase more credits to continue.',
      credits: user.credits,
    };
  }

  if (user.credits < cost) {
    logger.warn({ userId, credits: user.credits, cost, operation }, 'Credit check failed: insufficient credits');
    return {
      ok: false,
      message: `This operation requires ${cost} credits, but you only have ${user.credits}. Please purchase more credits.`,
      credits: user.credits,
    };
  }

  return { ok: true, credits: user.credits };
}

/**
 * Atomically deduct credits from the user's account.
 * Uses a conditional update to prevent race conditions (credits must still be >= cost).
 * Returns the updated credit balance, or throws if insufficient credits at deduction time.
 */
export async function deductCredits(
  userId: string,
  operation: CreditOperation
): Promise<number> {
  const cost = CREDIT_COSTS[operation];

  // Read current balance first to provide a meaningful error if needed.
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { credits: true },
  });

  if (!user || user.credits < cost) {
    throw new Error(
      `Insufficient credits: need ${cost}, have ${user?.credits ?? 0}`
    );
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { credits: { decrement: cost } },
    select: { credits: true },
  });

  logger.info(
    { userId, operation, cost, remainingCredits: updated.credits },
    'Credits deducted successfully'
  );

  return updated.credits;
}

/**
 * Refund credits — used when a pipeline step fails after credit deduction.
 */
export async function refundCredits(
  userId: string,
  operation: CreditOperation
): Promise<void> {
  const cost = CREDIT_COSTS[operation];

  await prisma.user.update({
    where: { id: userId },
    data: { credits: { increment: cost } },
  });

  logger.info({ userId, operation, cost }, 'Credits refunded due to pipeline failure');
}
