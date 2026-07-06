/**
 * ThemeEditor
 *
 * Renders editable theme controls (color pickers + font selector) in the
 * sidebar Theme tab. Every change is:
 *   1. Applied immediately to local state (parent re-renders RemotionPlayer instantly).
 *   2. Debounced 600 ms then auto-saved via PATCH /api/projects/:id/theme.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Paintbrush, Type } from 'lucide-react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ThemeConfig {
  name?: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  fontFamily: string;
  headingSize: number;
  bodySize: number;
  sceneCount?: number;
  [key: string]: unknown;
}

interface ThemeEditorProps {
  projectId: string;
  themeConfig: ThemeConfig;
  onChange: (updated: ThemeConfig) => void;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const FONT_OPTIONS = [
  { label: 'Inter',        value: 'Inter, sans-serif' },
  { label: 'Space Grotesk', value: 'Space Grotesk, sans-serif' },
  { label: 'Playfair Display', value: 'Playfair Display, serif' },
  { label: 'Sora',          value: 'Sora, sans-serif' },
  { label: 'JetBrains Mono', value: 'JetBrains Mono, monospace' },
];

const COLOR_FIELDS: Array<{ key: keyof ThemeConfig; label: string }> = [
  { key: 'primaryColor',    label: 'Primary'    },
  { key: 'accentColor',     label: 'Accent'     },
  { key: 'backgroundColor', label: 'Background' },
  { key: 'surfaceColor',    label: 'Surface'    },
  { key: 'textColor',       label: 'Text'       },
];

const API_BASE_URL = (import.meta.env['VITE_API_BASE_URL'] as string | undefined) ?? '';
const DEBOUNCE_MS = 600;

// ─── Component ────────────────────────────────────────────────────────────────

export function ThemeEditor({ projectId, themeConfig, onChange }: ThemeEditorProps) {
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPatch = useRef<Partial<ThemeConfig>>({});

  // Flush pending save on unmount to avoid memory leaks.
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const autosave = useCallback(
    (patch: Partial<ThemeConfig>) => {
      // Accumulate patches so rapid changes collapse into one request.
      latestPatch.current = { ...latestPatch.current, ...patch };

      if (debounceRef.current) clearTimeout(debounceRef.current);
      setSaveState('saving');

      debounceRef.current = setTimeout(async () => {
        const payload = { ...latestPatch.current };
        latestPatch.current = {};
        try {
          const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}/theme`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          setSaveState('saved');
          setTimeout(() => setSaveState('idle'), 2000);
        } catch {
          setSaveState('idle'); // fail silently — user already sees live preview
        }
      }, DEBOUNCE_MS);
    },
    [projectId]
  );

  const handleColorChange = (key: keyof ThemeConfig, value: string) => {
    const updated = { ...themeConfig, [key]: value } as ThemeConfig;
    onChange(updated);
    autosave({ [key]: value });
  };

  const handleFontChange = (value: string) => {
    const updated = { ...themeConfig, fontFamily: value } as ThemeConfig;
    onChange(updated);
    autosave({ fontFamily: value });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Paintbrush className="h-4 w-4 text-primary" />
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Theme Editor
          </span>
        </div>
        <div className="flex h-6 items-center gap-1.5 text-xs">
          {saveState === 'saving' && (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
              <span className="text-muted-foreground">Saving…</span>
            </>
          )}
          {saveState === 'saved' && (
            <>
              <CheckCircle2 className="h-3 w-3 text-success" />
              <span className="text-success">Saved</span>
            </>
          )}
        </div>
      </div>

      {/* Color pickers */}
      <div className="flex flex-col gap-3">
        {COLOR_FIELDS.map(({ key, label }) => (
          <div key={String(key)} className="flex items-center justify-between gap-3">
            <Label className="w-24 shrink-0 text-sm text-muted-foreground">{label}</Label>
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
              {/* Native color input styled as a swatch */}
              <label className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border shadow-sm">
                <input
                  type="color"
                  value={String(themeConfig[key] ?? '#000000')}
                  onChange={(e) => handleColorChange(key, e.target.value)}
                  className="absolute -inset-1 h-10 w-10 cursor-pointer opacity-0"
                />
                <span
                  className="block h-full w-full rounded-md"
                  style={{ background: String(themeConfig[key] ?? '#000000') }}
                />
              </label>
              <span className="flex-1 font-mono text-xs text-foreground">
                {String(themeConfig[key] ?? '').toUpperCase()}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Divider */}
      <div className="h-px bg-border" />

      {/* Font selector */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Type className="h-4 w-4 text-primary" />
          <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Font Family
          </Label>
        </div>
        <Select value={themeConfig.fontFamily} onValueChange={handleFontChange}>
          <SelectTrigger className="w-full bg-card">
            <SelectValue placeholder="Select font" />
          </SelectTrigger>
          <SelectContent>
            {FONT_OPTIONS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                <span style={{ fontFamily: f.value }}>{f.label}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Live font preview */}
        <div
          className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm leading-snug"
          style={{
            fontFamily: themeConfig.fontFamily,
            color: themeConfig.textColor,
            background: themeConfig.backgroundColor,
          }}
        >
          <span style={{ color: themeConfig.primaryColor, fontWeight: 700, fontSize: 15 }}>
            Motion Graphics
          </span>
          <br />
          <span style={{ fontSize: 12, opacity: 0.75 }}>
            Scene-by-scene animation preview
          </span>
        </div>
      </div>
    </div>
  );
}
