import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Zap, ArrowLeft } from 'lucide-react';
import { SignIn } from '@clerk/clerk-react';

export default function LoginPage() {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[var(--gradient-background)] px-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-sm"
      >
        <div className="mb-8 flex items-center justify-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent">
            <Zap className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl font-bold text-foreground">Rizqm Motion</span>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-card)]">
          <SignIn
            routing="hash"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/"
            appearance={{
              elements: {
                card: 'shadow-none bg-transparent p-0',
                headerTitle: 'text-xl font-bold text-foreground',
                headerSubtitle: 'text-sm text-muted-foreground',
                formButtonPrimary:
                  'h-11 w-full rounded-xl bg-gradient-to-r from-primary to-accent text-sm font-semibold text-white shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all',
                formFieldInput: 'h-11 rounded-lg border-border bg-background text-foreground',
                formFieldLabel: 'text-sm font-medium text-foreground',
                footerActionLink: 'text-primary font-medium hover:underline',
                socialButtonsBlockButton:
                  'h-11 rounded-lg border-border bg-background text-foreground hover:bg-accent/10',
                dividerLine: 'bg-border',
                dividerText: 'text-muted-foreground text-xs',
                identityPreviewEditButton: 'text-primary',
              },
            }}
          />
        </div>

        <div className="mt-6 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
