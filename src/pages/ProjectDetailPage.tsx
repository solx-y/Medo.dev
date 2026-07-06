import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  MessageSquare,
  Palette,
  LayoutList,
  Check,
  Film,
  Code2,
  RefreshCw,
  Clapperboard,
} from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RemotionPlayer } from '@/components/video/RemotionPlayer';
import { ThemeEditor, type ThemeConfig } from '@/components/video/ThemeEditor';
import { ChatPanel } from '@/components/video/ChatPanel';

interface VideoScene {
  startTime: number;
  endTime: number;
  description: string;
  visualStyle: string;
  transition: string;
}

interface AiPrompt {
  summary: string;
  duration: number;
  aspectRatio: string;
  scenes: VideoScene[];
}

interface Project {
  id: string;
  projectId: string;
  title: string;
  prompt: string;
  duration: number;
  aspectRatio: string;
  status: string;
  aiPrompt: string | null;
  themeConfig: ThemeConfig | null;
  remotionComposition: string | null;
  createdAt: string;
  updatedAt: string;
}

const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';
const POLL_INTERVAL_MS = 3000;

const statusStyles: Record<string, string> = {
  pending: 'bg-muted text-muted-foreground',
  generating: 'bg-primary/10 text-primary',
  completed: 'bg-success/10 text-success',
  failed: 'bg-destructive/10 text-destructive',
};

const GENERATION_STEPS = [
  { id: 'scenes',    label: 'Generating scenes',   activeOn: ['pending', 'generating'] },
  { id: 'video',     label: 'Building composition', activeOn: ['generating'] },
  { id: 'theme',     label: 'Applying theme',       activeOn: ['generating'] },
  { id: 'finalizing',label: 'Finalizing output',    activeOn: ['generating'] },
];

// Returns index of the "current" active step based on status
function getStepState(status: string, stepIndex: number): 'completed' | 'active' | 'idle' {
  if (status === 'completed') return 'completed';
  if (status === 'failed')    return stepIndex === 0 ? 'active' : 'idle';
  if (status === 'generating') {
    if (stepIndex === 0) return 'completed';
    if (stepIndex === 1) return 'active';
    return 'idle';
  }
  // pending
  if (stepIndex === 0) return 'active';
  return 'idle';
}

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [liveTheme, setLiveTheme] = useState<ThemeConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchProject = useCallback(async (showLoader = false) => {
    if (!projectId) return;
    if (showLoader) setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? 'Failed to load project');
      }
      const data = (await res.json()) as { project: Project };
      setProject(data.project);
      // Seed liveTheme on first load or when generation completes (themeConfig becomes non-null).
      setLiveTheme((prev) => prev ?? data.project.themeConfig);
      // Stop polling once terminal state reached
      if (data.project.status === 'completed' || data.project.status === 'failed') {
        if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load project');
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) { setError('Project ID is missing'); setLoading(false); return; }
    fetchProject(true);
    pollRef.current = setInterval(() => { void fetchProject(false); }, POLL_INTERVAL_MS);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [projectId, fetchProject]);

  const parsedAiPrompt: AiPrompt | null = (() => {
    if (!project?.aiPrompt) return null;
    try { return JSON.parse(project.aiPrompt) as AiPrompt; } catch { return null; }
  })();

  const isTerminal = project?.status === 'completed' || project?.status === 'failed';
  const isGenerating = project?.status === 'pending' || project?.status === 'generating';

  const statusLabel = project?.status
    ? project.status.charAt(0).toUpperCase() + project.status.slice(1)
    : 'Pending';

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="flex flex-1 flex-col overflow-hidden md:flex-row">
        {/* ── Left Sidebar ── */}
        <aside className="flex w-full shrink-0 flex-col border-b bg-background md:w-96 md:border-b-0 md:border-r">
          <div className="border-b px-4 py-3">
            <Button
              variant="ghost"
              onClick={() => navigate('/')}
              className="gap-2 px-0 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Button>
          </div>

          <Tabs defaultValue="chat" className="flex flex-1 flex-col">
            <div className="px-4 pt-4">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="chat" className="gap-1.5 text-xs">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Chat
                </TabsTrigger>
                <TabsTrigger value="scenes" className="gap-1.5 text-xs">
                  <LayoutList className="h-3.5 w-3.5" />
                  Scenes
                </TabsTrigger>
                <TabsTrigger value="theme" className="gap-1.5 text-xs">
                  <Palette className="h-3.5 w-3.5" />
                  Theme
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ── Chat tab — AI modification requests ── */}
            <TabsContent value="chat" className="mt-0 flex flex-1 flex-col overflow-hidden">
              {project ? (
                <ChatPanel
                  projectId={project.projectId}
                  projectStatus={project.status}
                  onCompositionUpdated={() => void fetchProject(false)}
                />
              ) : (
                <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…
                </div>
              )}
            </TabsContent>

            {/* ── Scenes tab — AI generated scene list ── */}
            <TabsContent value="scenes" className="mt-0 flex flex-1 flex-col overflow-hidden">
              <ScrollArea className="flex-1 px-4 py-4">
                <div className="space-y-3">
                  {parsedAiPrompt ? (
                    <>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {parsedAiPrompt.scenes.length} scenes · {parsedAiPrompt.duration}s
                      </p>
                      {parsedAiPrompt.scenes.map((scene, i) => (
                        <div key={i} className="rounded-xl border border-border bg-card p-3 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground">Scene {i + 1}</span>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              {scene.startTime}s – {scene.endTime}s
                            </span>
                          </div>
                          <p className="mt-1 text-muted-foreground">{scene.description}</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Badge variant="secondary" className="text-xs">{scene.visualStyle}</Badge>
                            <Badge variant="outline" className="text-xs">{scene.transition}</Badge>
                          </div>
                        </div>
                      ))}
                      <p className="pt-1 text-xs italic text-muted-foreground">{parsedAiPrompt.summary}</p>
                    </>
                  ) : isGenerating ? (
                    <div className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      <p className="text-sm">AI is generating scenes…</p>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-muted/60 p-4 text-sm text-muted-foreground">
                      <p className="font-medium text-foreground">AI Assistant</p>
                      <p className="mt-1">Scene breakdown will appear here after generation.</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            {/* Theme tab – shows generated theme config */}
            <TabsContent value="theme" className="mt-0 flex flex-1 flex-col px-4 py-4">
              {liveTheme && project ? (
                <ThemeEditor
                  projectId={project.projectId}
                  themeConfig={liveTheme}
                  onChange={setLiveTheme}
                />
              ) : isGenerating ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  <p className="text-sm">Generating theme…</p>
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 p-6 text-center">
                  <Palette className="h-10 w-10 text-muted-foreground/60" />
                  <p className="mt-4 text-base font-medium text-foreground">Theme not yet generated</p>
                  <p className="mt-1 text-sm text-muted-foreground">Start generation to see theme settings.</p>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </aside>

        {/* ── Right Content Area ── */}
        <section className="flex flex-1 flex-col overflow-hidden bg-background">
          {loading && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm">Loading project…</p>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-destructive">
              <AlertCircle className="h-8 w-8" />
              <p className="text-base font-medium">{error}</p>
              <Button variant="outline" onClick={() => navigate('/')}>Return Home</Button>
            </div>
          )}

          {!loading && project && (
            <>
              {/* Project header */}
              <div className="flex flex-col gap-3 border-b px-6 py-5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <h1 className="truncate text-xl font-bold tracking-tight text-foreground md:text-2xl">
                    {project.title}
                  </h1>
                  <p className="mt-1 text-xs text-muted-foreground md:text-sm">
                    {new Date(project.createdAt).toLocaleString()} · {project.duration}s · {project.aspectRatio}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {isGenerating && (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  )}
                  <Badge className={`w-fit shrink-0 px-3 py-1 text-sm font-medium ${statusStyles[project.status] ?? statusStyles.pending}`}>
                    {statusLabel}
                  </Badge>
                </div>
              </div>

              {/* Main video / composition area */}
              <div className="flex flex-1 flex-col overflow-auto p-6">
                <AnimatePresence mode="wait">
                  {project.status === 'completed' && project.remotionComposition ? (
                    <motion.div
                      key="composition"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex flex-1 flex-col gap-6"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Clapperboard className="h-5 w-5 text-success" />
                          <h2 className="text-base font-semibold text-foreground">Generation complete</h2>
                        </div>
                        <Tabs defaultValue="player" className="w-auto">
                          <TabsList className="h-8 text-xs">
                            <TabsTrigger value="player" className="h-7 gap-1.5 px-3 text-xs">
                              <Film className="h-3.5 w-3.5" />
                              Preview
                            </TabsTrigger>
                            <TabsTrigger value="code" className="h-7 gap-1.5 px-3 text-xs">
                              <Code2 className="h-3.5 w-3.5" />
                              Code
                            </TabsTrigger>
                          </TabsList>

                          {/* Remotion Player tab — uses liveTheme so color picker changes re-render instantly */}
                          <TabsContent value="player" className="mt-4 w-full max-w-3xl">
                            {liveTheme ? (
                              <RemotionPlayer
                                compositionCode={project.remotionComposition}
                                themeConfig={liveTheme}
                                aiPromptJson={project.aiPrompt}
                                duration={project.duration}
                                aspectRatio={project.aspectRatio}
                              />
                            ) : (
                              <div className="flex aspect-video items-center justify-center rounded-2xl border border-border bg-muted/40 text-sm text-muted-foreground">
                                Theme config not available
                              </div>
                            )}
                          </TabsContent>

                          {/* Code viewer tab */}
                          <TabsContent value="code" className="mt-4">
                            <div className="overflow-hidden rounded-2xl border border-border bg-muted/40">
                              <div className="flex items-center justify-between border-b border-border bg-muted/60 px-4 py-2">
                                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                                  <Code2 className="h-4 w-4" />
                                  Remotion Composition
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 gap-1.5 text-xs"
                                  onClick={() => { void navigator.clipboard.writeText(project.remotionComposition ?? ''); }}
                                >
                                  Copy
                                </Button>
                              </div>
                              <ScrollArea className="h-[calc(100vh-24rem)]">
                                <pre className="p-4 text-xs leading-relaxed text-foreground">
                                  <code>{project.remotionComposition}</code>
                                </pre>
                              </ScrollArea>
                            </div>
                          </TabsContent>
                        </Tabs>
                      </div>
                    </motion.div>
                  ) : project.status === 'failed' ? (
                    <motion.div
                      key="failed"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex flex-1 flex-col items-center justify-center gap-4 text-center"
                    >
                      <div className="rounded-full bg-destructive/10 p-4">
                        <AlertCircle className="h-10 w-10 text-destructive" />
                      </div>
                      <div>
                        <p className="text-lg font-semibold text-foreground">Generation failed</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          The pipeline encountered an error. You can try regenerating or create a new project.
                        </p>
                      </div>
                      <Button variant="outline" className="gap-2" onClick={() => navigate('/')}>
                        <RefreshCw className="h-4 w-4" />
                        Try again
                      </Button>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="generating"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex aspect-video w-full max-w-4xl mx-auto flex-col items-center justify-center rounded-2xl border border-border bg-muted/40 p-8 text-center"
                    >
                      <div className="rounded-full bg-primary/10 p-4">
                        <Film className="h-10 w-10 text-primary" />
                      </div>
                      <p className="mt-5 text-lg font-medium text-foreground">
                        {project.status === 'generating' ? 'AI is building your video…' : 'Queued for generation…'}
                      </p>
                      <p className="mt-1 max-w-md text-sm text-muted-foreground">
                        This page auto-refreshes. Your composition will appear here when done.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Progress steps – only while not terminal */}
              {!isTerminal && (
                <div className="border-t bg-card/50 px-6 py-5">
                  <h3 className="text-sm font-semibold text-foreground">Generation Progress</h3>
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {GENERATION_STEPS.map((step, index) => {
                      const state = getStepState(project.status, index);
                      return (
                        <div
                          key={step.id}
                          className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                            state === 'completed'
                              ? 'border-success/30 bg-success/5'
                              : state === 'active'
                                ? 'border-primary/30 bg-primary/5'
                                : 'border-border bg-background'
                          }`}
                        >
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium transition-colors ${
                              state === 'completed'
                                ? 'border-success bg-success/10 text-success'
                                : state === 'active'
                                  ? 'border-primary bg-primary text-primary-foreground'
                                  : 'border-border bg-background text-muted-foreground'
                            }`}
                          >
                            {state === 'completed' ? (
                              <Check className="h-4 w-4" />
                            ) : state === 'active' ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <span>{index + 1}</span>
                            )}
                          </div>
                          <p className={`text-sm font-medium ${state === 'idle' ? 'text-muted-foreground' : 'text-foreground'}`}>
                            {step.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
