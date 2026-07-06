import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Clock, Monitor, Smartphone, Play, Heart, User, Loader2, Plus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';

const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';

// ── Community placeholder projects ───────────────────────────────────────────
interface CommunityProject {
  id: string;
  title: string;
  prompt: string;
  duration: string;
  aspectRatio: '16:9' | '9:16';
  thumbnailColor: string;
  author: string;
  createdAt: string;
  likes: number;
}

const COMMUNITY_PROJECTS: CommunityProject[] = [
  { id: '1', title: 'Neon City Flythrough', prompt: 'A cinematic flythrough of a futuristic neon-lit cyberpunk city at night', duration: '10s', aspectRatio: '16:9', thumbnailColor: 'from-violet-600 to-indigo-900', author: 'Alex Chen', createdAt: '2026-07-01', likes: 124 },
  { id: '2', title: 'Ocean Particle Waves', prompt: 'Abstract flowing particles forming ocean waves with bioluminescent colors', duration: '15s', aspectRatio: '9:16', thumbnailColor: 'from-cyan-500 to-blue-700', author: 'Maria Silva', createdAt: '2026-07-01', likes: 89 },
  { id: '3', title: 'Geometric Morph', prompt: 'Smooth morphing between colorful geometric shapes with dynamic lighting', duration: '5s', aspectRatio: '16:9', thumbnailColor: 'from-amber-500 to-rose-600', author: 'James Park', createdAt: '2026-06-30', likes: 256 },
  { id: '4', title: 'Data Visualization Flow', prompt: 'Elegant data streams flowing through a dark space with glowing connections', duration: '10s', aspectRatio: '16:9', thumbnailColor: 'from-emerald-500 to-teal-800', author: 'Priya Patel', createdAt: '2026-06-30', likes: 167 },
  { id: '5', title: 'Liquid Gold', prompt: 'Luxurious liquid gold splashing and forming elegant abstract patterns', duration: '20s', aspectRatio: '9:16', thumbnailColor: 'from-yellow-400 to-amber-700', author: 'David Kim', createdAt: '2026-06-29', likes: 312 },
  { id: '6', title: 'Starry Portal', prompt: 'A swirling portal of stars and cosmic dust opening into another dimension', duration: '15s', aspectRatio: '16:9', thumbnailColor: 'from-purple-700 to-pink-900', author: 'Elena Rossi', createdAt: '2026-06-29', likes: 198 },
];

// ── Types for real user projects ──────────────────────────────────────────────
interface ApiProject {
  id: string;
  projectId: string;
  title: string;
  prompt: string;
  duration: number;
  aspectRatio: string;
  status: string;
  themeConfig?: {
    backgroundColor?: string;
    primaryColor?: string;
    accentColor?: string;
  } | null;
  generatedVideos?: Array<{ url?: string }>;
  createdAt: string;
}

// ── Hover-autoplay video card for user projects ───────────────────────────────
function UserProjectCard({ project, index }: { project: ApiProject; index: number }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hovered, setHovered] = useState(false);

  const videoUrl = project.generatedVideos?.[0]?.url ?? null;

  // Derive thumbnail gradient from themeConfig colors
  const bg = project.themeConfig?.backgroundColor ?? '#0a0a0f';
  const primary = project.themeConfig?.primaryColor ?? '#7c3aed';
  const accent = project.themeConfig?.accentColor ?? '#db2777';

  const handleMouseEnter = () => {
    setHovered(true);
    if (videoUrl && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play();
    }
  };

  const handleMouseLeave = () => {
    setHovered(false);
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  };

  const isPortrait = project.aspectRatio === '9:16';
  const statusColors: Record<string, string> = {
    completed: 'bg-success/20 text-success border-success/30',
    generating: 'bg-primary/20 text-primary border-primary/30',
    pending: 'bg-muted text-muted-foreground border-border',
    failed: 'bg-destructive/20 text-destructive border-destructive/30',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.4, delay: index * 0.08 }}
    >
      <Link to={`/project/${project.projectId}`}>
        <Card
          className="group overflow-hidden rounded-xl border-border bg-card transition-all hover:shadow-[var(--shadow-hover)] hover:-translate-y-1"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* Thumbnail / Video */}
          <div
            className={`relative w-full overflow-hidden ${isPortrait ? 'aspect-[9/16] max-h-48' : 'aspect-video'}`}
            style={{ background: `linear-gradient(135deg, ${bg} 0%, ${primary} 50%, ${accent} 100%)` }}
          >
            {/* Hover video */}
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                muted
                loop
                playsInline
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${hovered ? 'opacity-100' : 'opacity-0'}`}
              />
            ) : null}

            {/* Overlay with play icon (hidden on hover if video exists) */}
            <div className={`absolute inset-0 flex items-center justify-center bg-black/20 transition-opacity duration-300 ${hovered && videoUrl ? 'opacity-0' : 'opacity-100'}`}>
              <Play className="h-10 w-10 text-white/70 transition-transform group-hover:scale-110" />
            </div>

            {/* Aspect ratio badge */}
            <div className="absolute top-2 right-2">
              <Badge variant="secondary" className="bg-black/40 text-white backdrop-blur-sm border-0 text-xs">
                {isPortrait ? <Smartphone className="mr-1 h-3 w-3" /> : <Monitor className="mr-1 h-3 w-3" />}
                {project.aspectRatio}
              </Badge>
            </div>

            {/* Duration badge */}
            <div className="absolute bottom-2 left-2">
              <Badge variant="secondary" className="bg-black/40 text-white backdrop-blur-sm border-0 text-xs">
                <Clock className="mr-1 h-3 w-3" />
                {project.duration}s
              </Badge>
            </div>

            {/* Status badge */}
            {project.status !== 'completed' && (
              <div className="absolute bottom-2 right-2">
                <Badge className={`border text-xs ${statusColors[project.status] ?? statusColors.pending}`}>
                  {project.status}
                </Badge>
              </div>
            )}
          </div>

          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-foreground line-clamp-1">{project.title}</h3>
            <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{project.prompt}</p>
            <div className="mt-3 text-xs text-muted-foreground">
              {new Date(project.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </CardContent>
        </Card>
      </Link>
    </motion.div>
  );
}

// ── Community project card (unchanged visual) ─────────────────────────────────
function CommunityCard({ project, index }: { project: CommunityProject; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-50px' }}
      transition={{ duration: 0.4, delay: index * 0.08 }}
    >
      <Card className="group overflow-hidden rounded-xl border-border bg-card transition-all hover:shadow-[var(--shadow-hover)] hover:-translate-y-1">
        <div className={`relative aspect-video w-full bg-gradient-to-br ${project.thumbnailColor} overflow-hidden`}>
          <div className="absolute inset-0 flex items-center justify-center">
            <Play className="h-10 w-10 text-white/70" />
          </div>
          <div className="absolute top-2 right-2">
            <Badge variant="secondary" className="bg-black/40 text-white backdrop-blur-sm border-0 text-xs">
              {project.aspectRatio === '16:9' ? <Monitor className="mr-1 h-3 w-3" /> : <Smartphone className="mr-1 h-3 w-3" />}
              {project.aspectRatio}
            </Badge>
          </div>
          <div className="absolute bottom-2 left-2">
            <Badge variant="secondary" className="bg-black/40 text-white backdrop-blur-sm border-0 text-xs">
              <Clock className="mr-1 h-3 w-3" />{project.duration}
            </Badge>
          </div>
        </div>
        <CardContent className="p-4">
          <h3 className="text-sm font-semibold text-foreground line-clamp-1">{project.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{project.prompt}</p>
          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <User className="h-3 w-3" /><span>{project.author}</span>
            </div>
            {project.likes > 0 && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Heart className="h-3 w-3" /><span>{project.likes}</span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────
export function ProjectsSection() {
  const { user } = useAuth();
  const [userProjects, setUserProjects] = useState<ApiProject[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    fetch(`${API_BASE_URL}/api/users/${user.id}/projects`)
      .then((r) => r.ok ? r.json() : Promise.reject(r.status))
      .then((data: { projects?: ApiProject[] } | ApiProject[]) => {
        const list = Array.isArray(data) ? data : (data as { projects?: ApiProject[] }).projects ?? [];
        setUserProjects(list);
      })
      .catch(() => setUserProjects([]))
      .finally(() => setLoading(false));
  }, [user?.id]);

  const isLoggedIn = !!user;
  const sectionTitle = isLoggedIn ? 'Your Projects' : 'Community Creations';
  const sectionSubtitle = isLoggedIn
    ? 'Continue working on your motion graphic videos'
    : 'Discover what others are creating with Rizqm Motion';

  return (
    <section className="relative w-full bg-background py-12 md:py-20">
      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-8 md:mb-10"
        >
          <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {sectionTitle}
          </h2>
          <p className="mt-2 text-base text-muted-foreground">{sectionSubtitle}</p>
        </motion.div>

        {/* User projects */}
        {isLoggedIn && (
          <>
            {loading ? (
              <div className="flex items-center gap-3 py-12 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-sm">Loading your projects…</span>
              </div>
            ) : userProjects.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/30 py-16 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <Plus className="h-6 w-6 text-primary" />
                </div>
                <p className="text-base font-medium text-foreground">No projects yet</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Describe a video above to create your first motion graphic.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {userProjects.map((project, i) => (
                  <UserProjectCard key={project.projectId} project={project} index={i} />
                ))}
              </div>
            )}
          </>
        )}

        {/* Community projects (logged out) */}
        {!isLoggedIn && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {COMMUNITY_PROJECTS.map((project, index) => (
              <CommunityCard key={project.id} project={project} index={index} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
