# Rizqm Motion — Design System & Theme Rules

## Brand Identity

**Name**: Rizqm Motion  
**Tagline**: AI-Powered Motion Graphic Video Generator  
**Personality**: Creative, futuristic, premium, energetic, trustworthy.

---

## Color Palette

All colors defined as HSL values in CSS variables.

### Primary
- **Primary Violet**: `258 70% 55%` — `#7C4DFF`  
  Used for CTAs, active states, links, key interactive elements.
- **Primary Violet Hover**: `258 70% 48%` — `#6938E8`
- **Primary Violet Light**: `258 70% 95%` — `#F0EAFF`

### Accent (Motion Teal)
- **Accent Teal**: `174 72% 56%` — `#2DD4BF`  
  Used for highlights, badges, progress indicators, emphasis.
- **Accent Teal Hover**: `174 72% 48%` — `#26B8A5`
- **Accent Glow**: `174 72% 56% / 0.3` — subtle glow effects.

### Surfaces
- **Background**: `0 0% 100%` (light) / `222 47% 6%` (dark)
- **Card**: `0 0% 100%` (light) / `222 47% 10%` (dark)
- **Muted Surface**: `220 20% 97%` (light) / `222 30% 14%` (dark)
- **Border**: `220 15% 90%` (light) / `222 20% 20%` (dark)

### Text
- **Foreground**: `222 47% 11%` (light) / `210 40% 98%` (dark)
- **Muted Foreground**: `215 16% 47%` (light) / `215 20% 65%` (dark)
- **Inverted**: `210 40% 98%` on primary backgrounds.

### Semantic
- **Destructive**: `0 84% 60%`
- **Success**: `142 76% 36%`
- **Warning**: `38 92% 50%`

### Gradients
- **Gradient Primary**: `linear-gradient(135deg, hsl(258 70% 55%), hsl(174 72% 56%))`
- **Gradient Hero Background**: `radial-gradient(ellipse at top, hsl(258 40% 95%), hsl(0 0% 100%))`
- **Gradient Dark Hero**: `radial-gradient(ellipse at top, hsl(258 30% 18%), hsl(222 47% 6%))`

---

## Typography

- **Font Family**: Inter (Google Fonts), system-ui fallback.
- **Weights**: 400 (regular), 500 (medium), 600 (semibold), 700 (bold).
- **Scale**:
  - Display: 48–64px, weight 700, line-height 1.1
  - H1: 36–40px, weight 700, line-height 1.2
  - H2: 28–32px, weight 600, line-height 1.25
  - H3: 20–24px, weight 600, line-height 1.3
  - Body: 16px, weight 400, line-height 1.6
  - Small / Caption: 14px, weight 400, line-height 1.5
  - Label / Badge: 12px, weight 500, line-height 1.4, uppercase tracking.

---

## Spacing System

Base unit: 4px
- `xs`: 4px
- `sm`: 8px
- `md`: 16px
- `lg`: 24px
- `xl`: 32px
- `2xl`: 48px
- `3xl`: 64px
- `4xl`: 96px

Container max-width: 1280px, centered with `mx-auto` and `px-6 md:px-8`.

---

## Component Patterns

### Buttons
- **Primary**: `bg-primary text-primary-foreground` with rounded-lg (8px). Hover: slight scale (1.02) + shadow.
- **Secondary**: `bg-secondary text-secondary-foreground` with border.
- **Outline**: `border border-input bg-background` for cancel/secondary actions.
- **Ghost**: transparent background, hover `bg-accent`.
- **CTA height**: 44–48px, font-medium 14–16px.

### Cards
- Background: `bg-card`
- Border: `1px solid border`
- Border-radius: 12px (`rounded-xl`)
- Shadow: subtle `shadow-sm` or `shadow-card`
- Hover: `shadow-md` + `translateY(-2px)` transition

### Inputs
- Height: 44px minimum
- Border-radius: 10px
- Border: `border-input`
- Focus ring: `ring-2 ring-primary/30`

### Badges / Tags
- Border-radius: full (`rounded-full`)
- Padding: `px-2.5 py-0.5`
- Font: 12px medium, uppercase tracking-wide

---

## Elevation & Depth

- Light mode: use box-shadow for elevation.
- Dark mode: use surface brightness variation (lighter card on darker background), minimize shadows.
- Hero section: large gradient background with subtle noise/texture.
- Cards: at least 2 elevation levels visible on any page.

---

## Animation Principles

- **Entrance**: fade-in + translateY(10px) over 0.5s ease-out.
- **Hover**: scale(1.02) + shadow increase, 0.2s ease.
- **Focus**: ring transition 0.15s.
- **Loading**: subtle pulse or shimmer on skeletons.
- **Motion branding**: Use `motion` (Framer Motion) for scroll-driven reveals.

---

## Responsive Breakpoints

Mobile-first approach:
- Default: < 768px
- `md`: >= 768px (desktop)

No `sm`, `lg`, `xl` usage — keep it simple per project rules.

---

## Accessibility

- WCAG AA contrast on all text.
- Interactive elements: min 48×48px touch target.
- Focus rings visible on keyboard navigation.
- Color never used alone to convey meaning; pair with icon or label.

---

## Dark Mode

All CSS variables swap in `.dark` class. Dark background is deep charcoal (not pure black). Primary violet becomes slightly brighter in dark mode for visibility. Accent teal remains vibrant.

---

## Iconography

- Use `lucide-react` exclusively.
- No emojis in titles, headers, nav, buttons, labels.
- Icons paired with text where meaning isn't obvious.
