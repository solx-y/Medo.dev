/**
 * Settings Page
 *
 * Shows:
 *  - Remaining credits with visual indicator
 *  - Clerk <PricingTable> for plan purchase
 *  - Clerk <UserProfile> for profile & billing management
 */
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Coins, Zap, RefreshCw } from 'lucide-react';
import { PricingTable, UserProfile } from '@clerk/clerk-react';
import { Header } from '@/components/layout/Header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';

const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';

const PLAN_TIERS = [
  { key: 'starter',    credits: 300,  label: 'Starter' },
  { key: 'pro',        credits: 1000, label: 'Pro' },
  { key: 'enterprise', credits: 2500, label: 'Enterprise' },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const [credits, setCredits] = useState<number | null>(null);
  const [loadingCredits, setLoadingCredits] = useState(false);

  const fetchCredits = async () => {
    if (!user?.id) return;
    setLoadingCredits(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/users/${user.id}/credits`);
      if (res.ok) {
        const data = (await res.json()) as { credits: number };
        setCredits(data.credits);
      }
    } finally {
      setLoadingCredits(false);
    }
  };

  useEffect(() => { void fetchCredits(); }, [user?.id]);

  const maxCredits = 2500; // enterprise cap for display purposes
  const pct = credits != null ? Math.min(100, (credits / maxCredits) * 100) : 0;
  const creditColor = pct > 50 ? 'bg-success' : pct > 20 ? 'bg-primary' : 'bg-destructive';

  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <Header />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 md:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">Settings</h1>
          <p className="mt-1 text-muted-foreground">Manage your account, billing, and credits.</p>
        </motion.div>

        <Tabs defaultValue="billing" className="space-y-6">
          <TabsList className="w-full max-w-xs">
            <TabsTrigger value="billing" className="flex-1">Billing & Credits</TabsTrigger>
            <TabsTrigger value="profile" className="flex-1">Profile</TabsTrigger>
          </TabsList>

          {/* ── Billing & Credits tab ─────────────────────────────────────── */}
          <TabsContent value="billing" className="space-y-8">
            {/* Credits card */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                    <Coins className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Remaining Credits</p>
                    <p className="text-3xl font-bold text-foreground">
                      {loadingCredits ? '…' : (credits ?? '—')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => void fetchCredits()}
                  disabled={loadingCredits}
                  className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingCredits ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {/* Progress bar */}
              <div className="mt-5">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${creditColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  <span>0 credits</span>
                  <span>{maxCredits.toLocaleString()} credits (Enterprise)</span>
                </div>
              </div>

              {/* Credit costs reference */}
              <div className="mt-5 flex flex-wrap gap-3">
                <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                  <Zap className="h-3.5 w-3.5 text-primary" />
                  <span className="text-muted-foreground">New video:</span>
                  <span className="font-semibold text-foreground">30 credits</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                  <Zap className="h-3.5 w-3.5 text-primary" />
                  <span className="text-muted-foreground">Modification:</span>
                  <span className="font-semibold text-foreground">15 credits</span>
                </div>
              </div>

              {/* Plan overview */}
              <div className="mt-5 grid grid-cols-3 gap-3">
                {PLAN_TIERS.map((plan) => (
                  <div
                    key={plan.key}
                    className="rounded-xl border border-border bg-background p-3 text-center"
                  >
                    <p className="text-xs font-medium text-muted-foreground">{plan.label}</p>
                    <p className="mt-1 text-lg font-bold text-foreground">
                      {plan.credits.toLocaleString()}
                    </p>
                    <p className="text-[10px] text-muted-foreground">credits / month</p>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Clerk PricingTable */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm"
            >
              <h2 className="mb-4 text-base font-semibold text-foreground">Choose a Plan</h2>
              <PricingTable />
            </motion.div>
          </TabsContent>

          {/* ── Profile tab ───────────────────────────────────────────────── */}
          <TabsContent value="profile">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="rounded-2xl border border-border bg-card p-6 shadow-sm"
            >
              <h2 className="mb-4 text-base font-semibold text-foreground">Profile & Billing</h2>
              <UserProfile routing="hash" />
            </motion.div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
