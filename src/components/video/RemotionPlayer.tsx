/**
 * RemotionPlayer
 *
 * Transpiles AI-generated Remotion composition code (a JSX string) in the
 * browser via @babel/standalone, then renders it with @remotion/player.
 *
 * Flow:
 *  1. Pre-process: strip ES-module import statements, inject remotion APIs
 *     and React from module-level globals set up in this file.
 *  2. Transpile JSX + modern JS via Babel.transform().
 *  3. Evaluate using new Function() to extract the MainComposition export.
 *  4. Feed into <Player> with inputProps = { theme, scenes, fps, totalFrames }.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as RemotionLib from 'remotion';
import { Player, type PlayerRef } from '@remotion/player';
import * as Babel from '@babel/standalone';
import { Loader2, AlertCircle, RefreshCw, Maximize2, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ThemeConfig {
  name?: string;
  backgroundColor: string;
  surfaceColor: string;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  fontFamily: string;
  headingSize: number;
  bodySize: number;
  sceneCount?: number;
}

interface SceneFrame {
  startFrame: number;
  endFrame: number;
  description: string;
  visualStyle: string;
  transition: string;
}

interface AiPrompt {
  summary: string;
  duration: number;
  aspectRatio: string;
  scenes: Array<{
    startTime: number;
    endTime: number;
    description: string;
    visualStyle: string;
    transition: string;
  }>;
}

interface RemotionPlayerProps {
  compositionCode: string;
  themeConfig: ThemeConfig;
  aiPromptJson: string | null;
  duration: number;
  aspectRatio: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Strip ES-module import lines AND CommonJS require() calls, replace with accesses to injected globals. */
function preprocessCode(code: string): string {
  return code
    // ── ES import stripping ────────────────────────────────────────────────
    // Remove: import React from 'react';
    .replace(/^\s*import\s+React\s+from\s+['"]react['"];?\s*$/gm, '')
    // Remove: import { ... } from 'remotion';
    .replace(/^\s*import\s+\{[^}]*\}\s+from\s+['"]remotion['"];?\s*$/gm, '')
    // Remove any remaining import statements
    .replace(/^\s*import\s+.*from\s+['"][^'"]+['"];?\s*$/gm, '')

    // ── CommonJS require() stripping ───────────────────────────────────────
    // Remove: const React = require('react');
    .replace(/^\s*(?:const|let|var)\s+React\s*=\s*require\(['"]react['"]\);?\s*$/gm, '')
    // Remove: const { A, B, C } = require('remotion');
    .replace(/^\s*(?:const|let|var)\s+\{[^}]*\}\s*=\s*require\(['"]remotion['"]\);?\s*$/gm, '')
    // Remove any remaining require() assignment for known modules
    .replace(/^\s*(?:const|let|var)\s+\w+\s*=\s*require\(['"](react|remotion)['"]\);?\s*$/gm, '')

    // ── Export conversion ──────────────────────────────────────────────────
    // Convert "export const MainComposition" / "export default" to plain assignments
    .replace(/export\s+const\s+(\w+)/g, 'const $1')
    .replace(/export\s+default\s+/g, 'exports.default = ');
}

/** Use Babel to transpile preprocessed JSX into plain JS. */
function transpile(code: string): string {
  const result = Babel.transform(code, {
    presets: [
      ['env', { targets: { browsers: 'last 2 Chrome versions' }, modules: false }],
      'react',
    ],
    filename: 'composition.tsx',
    sourceType: 'script',
  });
  if (!result.code) throw new Error('Babel produced empty output');
  return result.code;
}

/** Evaluate transpiled code and return the MainComposition component. */
function evaluate(
  transpiledCode: string,
  remotionApis: Record<string, unknown>,
  reactLib: typeof React
): React.ComponentType<Record<string, unknown>> {
  const exports: Record<string, unknown> = {};

  // Build a preamble that maps every remotion export to a local const,
  // and also exposes React — covers both ES-import and require() patterns
  // after preprocessCode has stripped the import/require lines.
  const remotionDestructure = Object.keys(remotionApis)
    .map((k) => `var ${k} = __remotion__["${k}"];`)
    .join('\n');

  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const factory = new Function(
    'React',
    '__remotion__',
    'exports',
    `${remotionDestructure}\n${transpiledCode}`
  );

  factory(reactLib, remotionApis, exports);

  const Component =
    (exports['MainComposition'] as React.ComponentType<Record<string, unknown>> | undefined) ??
    (exports['default'] as React.ComponentType<Record<string, unknown>> | undefined);

  if (!Component) throw new Error('Composition did not export MainComposition or a default export');
  return Component;
}

// ─── Hook: compile composition code string → React component ─────────────────

function useCompiledComponent(code: string) {
  const [component, setComponent] = useState<React.ComponentType<Record<string, unknown>> | null>(null);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(true);

  useEffect(() => {
    if (!code) return;
    setCompiling(true);
    setCompileError(null);

    // Async so we don't block the render thread.
    setTimeout(() => {
      try {
        const preprocessed = preprocessCode(code);
        const transpiled = transpile(preprocessed);
        const Component = evaluate(transpiled, RemotionLib as unknown as Record<string, unknown>, React);
        setComponent(() => Component);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setCompileError(msg);
      } finally {
        setCompiling(false);
      }
    }, 0);
  }, [code]);

  return { component, compileError, compiling };
}

// ─── Main component ───────────────────────────────────────────────────────────

export function RemotionPlayer({
  compositionCode,
  themeConfig,
  aiPromptJson,
  duration,
  aspectRatio,
}: RemotionPlayerProps) {
  const playerRef = useRef<PlayerRef>(null);
  const [playing, setPlaying] = useState(false);
  const { component, compileError, compiling } = useCompiledComponent(compositionCode);

  const FPS = 30;
  const totalFrames = Math.round(duration * FPS);
  const [playerWidth, playerHeight] = aspectRatio === '9:16' ? [1080, 1920] : [1920, 1080];

  // Build inputProps from saved themeConfig + parsed aiPrompt scenes.
  const inputProps = useMemo<Record<string, unknown>>(() => {
    const scenes: SceneFrame[] = (() => {
      if (!aiPromptJson) return [];
      try {
        const parsed = JSON.parse(aiPromptJson) as AiPrompt;
        return parsed.scenes.map((s) => ({
          startFrame: Math.round(s.startTime * FPS),
          endFrame: Math.round(s.endTime * FPS),
          description: s.description,
          visualStyle: s.visualStyle,
          transition: s.transition,
        }));
      } catch {
        return [];
      }
    })();

    return {
      theme: themeConfig,
      scenes,
      fps: FPS,
      totalFrames,
    };
  }, [themeConfig, aiPromptJson, totalFrames]);

  // Toggle play / pause
  const togglePlay = () => {
    if (!playerRef.current) return;
    if (playing) {
      playerRef.current.pause();
      setPlaying(false);
    } else {
      playerRef.current.play();
      setPlaying(true);
    }
  };

  if (compiling) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-muted/40 text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm">Compiling composition…</p>
      </div>
    );
  }

  if (compileError) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
        <AlertCircle className="h-8 w-8 text-destructive" />
        <div>
          <p className="font-semibold text-foreground">Composition compile error</p>
          <p className="mt-1 max-w-md text-xs text-muted-foreground break-words">{compileError}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => window.location.reload()}
        >
          <RefreshCw className="h-4 w-4" />
          Reload
        </Button>
      </div>
    );
  }

  if (!component) return null;

  return (
    <div className="flex w-full flex-col gap-3">
      {/* Player */}
      <div className="relative w-full overflow-hidden rounded-2xl border border-border bg-black shadow-lg">
        <Player
          ref={playerRef}
          component={component}
          durationInFrames={totalFrames}
          compositionWidth={playerWidth}
          compositionHeight={playerHeight}
          fps={FPS}
          inputProps={inputProps}
          style={{ width: '100%', aspectRatio: aspectRatio === '9:16' ? '9/16' : '16/9' }}
          controls={false}
          loop
          clickToPlay={false}
        />

        {/* Custom controls overlay */}
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-gradient-to-t from-black/70 to-transparent px-5 py-4">
          <button
            onClick={togglePlay}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition-all hover:bg-white/25 hover:scale-105"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-0.5" />}
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-white/70 truncate">
              {duration}s · {FPS}fps · {aspectRatio}
            </p>
          </div>
          <button
            onClick={() => playerRef.current?.requestFullscreen()}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/70 backdrop-blur-sm transition-all hover:bg-white/20"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Theme colour swatch */}
      <div className="flex items-center gap-2 px-1">
        <span className="text-xs text-muted-foreground">Theme:</span>
        {(['backgroundColor', 'surfaceColor', 'primaryColor', 'accentColor'] as const).map((key) => (
          <div
            key={key}
            title={`${key}: ${themeConfig[key]}`}
            className="h-5 w-5 rounded-full border border-border shadow-sm"
            style={{ background: themeConfig[key] }}
          />
        ))}
        <span className="text-xs text-muted-foreground/60">{themeConfig.name ?? 'Custom'}</span>
      </div>
    </div>
  );
}
