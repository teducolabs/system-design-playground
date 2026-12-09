# SysLab brand

| | |
|---|---|
| Product name | **SysLab** |
| Full brand name | **SysLab by TEDU** |
| Tagline | **Explore. Experiment. Engineer.** |
| Parent brand | TEDU |
| Production URL | https://syslab.tedu.com.vn (API: https://api-syslab.tedu.com.vn) |
| Positioning | A free engineering playground for developers to explore, experiment with, and learn system design, software architecture, and engineering concepts. Part of the TEDU developer education ecosystem; supports the TEDU-70 System Design course. |

Use **SysLab** in product UI (headers, buttons, page titles) and **SysLab by TEDU** where the product is introduced
to someone new (login page footer, metadata, social cards, README).

## Colours

| Token | Hex | Tailwind class | Use |
|---|---|---|---|
| Navy | `#07152F` | `brand-navy` | Brand surfaces: login, loading screen, logo background, `theme-color` |
| Primary blue | `#2563EB` | `brand-blue` (same value as `primary`) | Primary actions, links, wordmark gradient start |
| Cyan | `#06B6D4` | `brand-cyan` | Accents on dark surfaces only (too light for text on white) |
| Purple | `#8B5CF6` | `brand-purple` | Wordmark gradient end, accents |
| White | `#FFFFFF` | `white` | Text on navy, cards |

Tokens are defined in the Tailwind config in `index.html`; the same values are in `config/brand.ts`.
The editor keeps its light, neutral theme for readability of dense diagrams: the brand appears in the logo, the
primary blue and the navy entry screens rather than across the canvas.

## Logo assets

All derived from the supplied SysLab logo artwork (flask + `</>` mark, cyan→purple ring, wordmark, tagline), with the
background flattened to brand navy. Paths are relative to `src/frontend/system-design-playground/public/`.

| File | Size | Variant | Used by |
|---|---|---|---|
| `brand/syslab-logo.png` | 1200×443 | Full logo (mark + wordmark + tagline), on navy | Login page, README |
| `brand/og-image.png` | 1200×630 | Full logo centred, on navy | Open Graph / Twitter card |
| `brand/syslab-icon-512.png` | 512×512 | Mark only | Web app manifest |
| `brand/syslab-icon-192.png` | 192×192 | Mark only | Manifest, app header, editor top bar, loading screen |
| `apple-touch-icon.png` | 180×180 | Mark only | iOS home screen |
| `favicon.ico` | 16/32/48 | Mark only (tighter crop) | Browser tab |
| `favicon-32x32.png` | 32×32 | Mark only (tighter crop) | Browser tab |

All variants have the navy background baked in, so they only work on dark or navy surfaces (the header shows the
mark as a rounded navy tile). The full logo's white "Sys" disappears on white. A vector (SVG) master and a
transparent-background version are still needed from the designer for crisp scaling and for light backgrounds.

On light surfaces the wordmark is rendered as text by `BrandWordmark` (`components/BrandLogo.tsx`): "Sys" in ink,
"Lab" in a blue→purple gradient.

## Where brand values live

| Place | What | Keep in step with |
|---|---|---|
| `config/brand.ts` | Name, full name, tagline, description, site URL, asset paths, colours | Source of truth for React code |
| `components/BrandLogo.tsx` | `BrandMark`, `BrandWordmark` | – |
| `hooks/useDocumentTitle.ts` | Per-page tab titles: `Projects · SysLab` | – |
| `index.html` | `<title>`, description, canonical, Open Graph, Twitter, JSON-LD, favicons, Tailwind tokens | `config/brand.ts` (HTML cannot import TS) |
| `public/site.webmanifest` | Name, short name, colours, icons | `config/brand.ts` |
| `.env.development` / `.env.production` | `VITE_PUBLIC_SITE_URL` (canonical and Open Graph URLs) | – |

## Names that intentionally did not change

These identifiers still say "playground" / "SystemDesign". Users never see them, and renaming them is churn with no
user-visible effect. Domains, server app names, paths, services, workflows, the database and the JWT issuer all use
`syslab` / `SysLab` now.

| Identifier | Why it stays |
|---|---|
| Repository, `src/frontend/system-design-playground/` folder, npm package name | Paths used by CI, deploy workflows and docs |
| `SystemDesignPlayground.sln`, `SystemDesign.*` projects and namespaces | Code churn with no user-visible effect |
