/**
 * Clerk webhook endpoint
 *
 * Listens for Clerk subscription lifecycle events and adjusts user credits:
 *   subscriptionItem.active  → first-time activation  → add plan credits
 *   subscription.updated     → renewal / plan change   → reset to plan credits
 *
 * Plan keys (from Clerk dashboard):
 *   starter     → 300  credits
 *   pro         → 1000 credits
 *   enterprise  → 2500 credits
 *
 * Signature verification uses svix with CLERK_WEBHOOK_SECRET.
 * Every credit change is logged in CreditTransaction.
 */
import { type Request, type Response } from 'express';
import { Webhook } from 'svix';
import { prisma } from '../db';
import { logger } from '../logger';

// ── Plan → credits map ────────────────────────────────────────────────────────
const PLAN_CREDITS: Record<string, number> = {
  starter:    300,
  pro:        1000,
  enterprise: 2500,
};

// ── Svix event payload types (minimal) ───────────────────────────────────────
interface ClerkWebhookEvent {
  type: string;
  data: {
    id?: string;
    user_id?: string;
    // subscription object fields
    plan_id?: string;      // may be the plan key directly
    plan?: { slug?: string; key?: string; id?: string };
    subscription?: { id?: string };
    metadata?: Record<string, unknown>;
  };
}

// ── Resolve plan key from Clerk event data ────────────────────────────────────
function resolvePlanKey(data: ClerkWebhookEvent['data']): string | null {
  // Clerk may surface the plan key in different fields depending on the event shape
  const candidates = [
    data.plan?.slug,
    data.plan?.key,
    data.plan?.id,
    data.plan_id,
  ].filter(Boolean) as string[];

  for (const c of candidates) {
    const lower = c.toLowerCase();
    for (const key of Object.keys(PLAN_CREDITS)) {
      if (lower.includes(key)) return key;
    }
  }
  return null;
}

// ── Handler (attached to express app in server/index.ts) ─────────────────────
export async function clerkWebhookHandler(req: Request, res: Response): Promise<Response> {
  const secret = process.env['CLERK_WEBHOOK_SECRET'];
  if (!secret || secret === 'whsec_placeholder') {
    logger.warn('[clerk-webhook] CLERK_WEBHOOK_SECRET not configured — skipping verification');
    // Still process in dev/test mode for easier local testing
  }

  // ── 1. Verify svix signature ──────────────────────────────────────────────
  if (secret && secret !== 'whsec_placeholder') {
    const svixId        = req.headers['svix-id'] as string | undefined;
    const svixTimestamp = req.headers['svix-timestamp'] as string | undefined;
    const svixSignature = req.headers['svix-signature'] as string | undefined;

    if (!svixId || !svixTimestamp || !svixSignature) {
      logger.warn('[clerk-webhook] Missing svix headers');
      return res.status(400).json({ error: 'Missing svix headers' });
    }

    const wh = new Webhook(secret);
    try {
      wh.verify(JSON.stringify(req.body), {
        'svix-id':        svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': svixSignature,
      });
    } catch (err) {
      logger.warn({ err }, '[clerk-webhook] Signature verification failed');
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }
  }

  const event = req.body as ClerkWebhookEvent;
  const { type, data } = event;

  logger.info({ type, eventData: data }, '[clerk-webhook] Received event');

  // ── 2. Only handle subscription events ───────────────────────────────────
  const HANDLED_EVENTS = [
    'subscriptionItem.active',
    'subscription.updated',
    'subscription.created',
  ];
  if (!HANDLED_EVENTS.includes(type)) {
    return res.status(200).json({ received: true, handled: false });
  }

  // ── 3. Resolve clerkUserId ────────────────────────────────────────────────
  const clerkUserId = data.user_id ?? data.id;
  if (!clerkUserId) {
    logger.warn({ type, data }, '[clerk-webhook] Cannot resolve user_id from event');
    return res.status(400).json({ error: 'Cannot resolve user_id from event' });
  }

  // ── 4. Resolve plan key & credit amount ───────────────────────────────────
  const planKey = resolvePlanKey(data);
  if (!planKey) {
    logger.warn({ type, data }, '[clerk-webhook] Unknown plan — no credits applied');
    return res.status(200).json({ received: true, handled: false, reason: 'unknown plan' });
  }
  const creditAmount = PLAN_CREDITS[planKey]!;

  // ── 5. Find user in DB ────────────────────────────────────────────────────
  const user = await prisma.user.findUnique({ where: { clerkId: clerkUserId } });
  if (!user) {
    logger.warn({ clerkUserId }, '[clerk-webhook] User not found in DB');
    return res.status(404).json({ error: 'User not found' });
  }

  // ── 6. Update credits (reset to plan amount on renewal, add on first activation) ──
  const operation = type === 'subscriptionItem.active' ? 'PLAN_SUBSCRIPTION' : 'PLAN_RENEWAL';
  const previousCredits = user.credits;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { credits: creditAmount },
    }),
    prisma.creditTransaction.create({
      data: {
        userId:      user.id,
        amount:      creditAmount - previousCredits,  // net change
        operation,
        description: `${planKey} plan ${operation === 'PLAN_SUBSCRIPTION' ? 'activated' : 'renewed'} — reset to ${creditAmount} credits`,
        metadata: {
          planKey,
          eventType:      type,
          subscriptionId: data.subscription?.id ?? data.id,
          previousCredits,
          newCredits:     creditAmount,
        },
      },
    }),
  ]);

  logger.info(
    { userId: user.id, clerkUserId, planKey, creditAmount, previousCredits, operation },
    '[clerk-webhook] Credits updated successfully'
  );

  return res.status(200).json({
    received:      true,
    handled:       true,
    planKey,
    creditAmount,
    userId:        user.id,
  });
}
