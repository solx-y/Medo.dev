import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Send, Clock, Monitor, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useClerk } from '@clerk/clerk-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';

const MAX_PROMPT_LENGTH = 2000;

interface CreateProjectResponse {
  project: {
    projectId: string;
  };
}

const DURATIONS = [
  { value: '5', label: '5 seconds' },
  { value: '10', label: '10 seconds' },
  { value: '15', label: '15 seconds' },
  { value: '20', label: '20 seconds' },
];

export function HeroSection() {
  const { user } = useAuth();
  const { openSignIn } = useClerk();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState('10');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      toast.error('Please enter a prompt to generate your video.');
      return;
    }
    if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
      toast.error(`Prompt must not exceed ${MAX_PROMPT_LENGTH} characters.`);
      return;
    }
    if (!user) {
      openSignIn();
      return;
    }

    setIsSubmitting(true);
    try {
      const apiBaseUrl = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';
      const body = new URLSearchParams();
      body.append('clerkId', user.id);
      body.append('prompt', trimmedPrompt);
      body.append('duration', String(duration));
      body.append('aspectRatio', aspectRatio);

      const response = await fetch(`${apiBaseUrl}/api/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });

      if (!response.ok) {
        const error = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(error.error ?? 'Failed to create project');
      }

      const data = (await response.json()) as CreateProjectResponse;
      toast.success('Video generation started!');
      navigate(`/project/${data.project.projectId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to create project';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="relative w-full overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-[var(--gradient-background)]" />
      <div className="absolute inset-0 opacity-30">
        <div className="absolute left-1/4 top-0 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute right-1/4 bottom-0 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-5xl px-4 py-16 md:px-6 md:py-24">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="text-center"
        >
          <h1 className="text-balance text-3xl font-bold tracking-tight text-foreground md:text-5xl">
            Create Stunning Motion Graphics{' '}
            <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
              with AI
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground md:text-lg">
            Turn your ideas into professional motion graphic videos in seconds.
            Just describe what you want and let AI do the magic.
          </p>
        </motion.div>

        {/* Input Group */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: 'easeOut' }}
          className="mx-auto mt-10 max-w-3xl"
        >
          <div className="rounded-2xl border border-border bg-card/80 p-4 shadow-[var(--shadow-card)] backdrop-blur-sm md:p-6">
            <Textarea
              placeholder="Describe the motion graphic video you want to create..."
              value={prompt}
              maxLength={MAX_PROMPT_LENGTH}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-h-[120px] resize-none border-0 bg-transparent text-base text-foreground placeholder:text-muted-foreground/70 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
            <div className="mt-2 flex justify-end text-xs text-muted-foreground">
              <span className={prompt.length > MAX_PROMPT_LENGTH * 0.9 ? 'text-destructive' : ''}>
                {prompt.length} / {MAX_PROMPT_LENGTH}
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                {/* Duration Dropdown */}
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <Select value={duration} onValueChange={setDuration}>
                    <SelectTrigger className="h-10 w-[140px] rounded-lg border-border bg-background text-sm">
                      <SelectValue placeholder="Duration" />
                    </SelectTrigger>
                    <SelectContent>
                      {DURATIONS.map((d) => (
                        <SelectItem key={d.value} value={d.value}>
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Aspect Ratio Toggle */}
                <div className="flex items-center rounded-lg border border-border bg-background p-1">
                  <button
                    type="button"
                    onClick={() => setAspectRatio('16:9')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                      aspectRatio === '16:9'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    16:9
                  </button>
                  <button
                    type="button"
                    onClick={() => setAspectRatio('9:16')}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                      aspectRatio === '9:16'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    9:16
                  </button>
                </div>
              </div>

              <Button
                onClick={handleSubmit}
                disabled={isSubmitting || !prompt.trim() || prompt.trim().length > MAX_PROMPT_LENGTH}
                className="h-11 gap-2 rounded-xl bg-gradient-to-r from-primary to-accent px-6 text-sm font-semibold text-white shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all hover:scale-[1.02] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {isSubmitting ? 'Generating...' : 'Generate'}
              </Button>
            </div>
          </div>
        </motion.div>

        {/* Stats / Trust indicators */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-10 flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground"
        >
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-success" />
            <span>AI-Powered Generation</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-accent" />
            <span>4K Output Quality</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-primary" />
            <span>Instant Preview</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
