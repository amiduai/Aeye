# VibeFather Design Systems & Styles Archive

Extracted reference library of [VibeFather](https://vibefather.ai) website templates, tag taxonomy, and `DESIGN.md` design systems.

## Summary Stats

- **Total Templates Indexed (`catalog.json`):** 611
- **Total Tags (`tags.json`):** 254 tags across 7 facets (33 Style tags)
- **`DESIGN.md` Downloaded (`design/*.md`):** 30 / 611 (28 with full YAML design tokens, 2 benchmark prompt without a design system)
- **Rate-Limit Status:** VibeFather's `/api/v1/templates/<slug>/design` endpoint enforces an anonymous limit of **30 unique templates/hour** (`HTTP 429`, `Retry-After: 1800`; or **50/hour** with a free personal API token from `https://vibefather.ai/account`). All 611 templates and 254 tags are fully indexed in `catalog.json` and `tags.json`; the remaining 581 `DESIGN.md` files can be fetched incrementally over time.

## Directory Layout

```text
vibefather-styles/
├── README.md            # Overview, usage guide, and Style tag directory
├── catalog.json         # Full 611-template metadata, URLs, stack, tags, overview, Q&A
├── tags.json            # All 254 tags grouped across 7 facets (Type, Use case, Role, Style, Effect, Stack, Industry)
├── styles-index.json    # Parsed YAML frontmatter (colors, typography, spacing, radius) & sections for downloaded DESIGN.md files
├── design/<slug>.md     # Raw DESIGN.md design system files from /api/v1/templates/<slug>/design
└── raw/
    ├── llms.txt         # Official VibeFather llms.txt index
    └── llms-full.txt    # Official VibeFather full template catalog & Q&A
```

## How to Use

- **Browse styles & tokens programmatically:** Query `styles-index.json` for parsed `colors` (hex tokens), `typography` / `fonts` (families & weights), `spacing`, `radius`, and section prose (`Colors`, `Typography`, `Spacing & shape`, `Motion`, `Imagery`, `Tone`).
- **Search all 611 templates:** Filter `catalog.json` by `tags`, `stack`, or `overview`, or inspect tag counts in `tags.json`.
- **Apply a design system to an existing project via CLI:**
  ```bash
  npx vibefather add <slug> --design-only
  ```
- **Apply directly from local archive:** Copy `design/<slug>.md` into your project or reference its tokens directly when prompting.

## Style Tag Directory (33 Style Tags)

Each Style tag from `tags.json` is listed below with its total catalog count, downloaded `DESIGN.md` entries (with hex colors and font families), and representative catalog entries.

### Minimal (`minimal` — 378 templates)

- Tag page: https://vibefather.ai/tags/minimal | Downloaded `DESIGN.md`: 17 / 378

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `webgl-gradient-saas-landing-page` | WebGL Gradient SaaS Landing Page | `#FBFAF8`, `#FFFFFF`, `#F3F1EE`, `#E6E2DC`, `#0E1525` | Instrument Sans, Inter, JetBrains Mono | [design/webgl-gradient-saas-landing-page.md](design/webgl-gradient-saas-landing-page.md) · [Demo](https://demo.vibefather.ai/1b3140e8-b296-4551-9fb2-bc60de751b4f/index.html) |
| `e-commerce-admin-dashboard` | E-commerce Admin Dashboard | `#F4F5F7`, `#FFFFFF`, `#F7F8FA`, `#E3E5EA`, `#171A20` | Instrument Sans, JetBrains Mono | [design/e-commerce-admin-dashboard.md](design/e-commerce-admin-dashboard.md) · [Demo](https://demo.vibefather.ai/d3aabe35-2a58-4f81-b9a3-f1740abf3e05/index.html) |
| `3d-photo-gallery` | 3D Photo Gallery | `#0b0a09`, `#15130f`, `#2a241d`, `#ece4d6`, `#8f877a` | Cormorant Garamond, Hanken Grotesk, IBM Plex Mono | [design/3d-photo-gallery.md](design/3d-photo-gallery.md) · [Demo](https://demo.vibefather.ai/dc09a434-d7f5-413a-b789-1f40dd8a8342/index.html) |
| `hot-air-balloon-rides-website` | Hot Air Balloon Rides Website | `#FFC9B3`, `#C9A8E0`, `#FFF9F3`, `#46365B`, `#EE8A63` | Cormorant Garamond, Jost Variable | [design/hot-air-balloon-rides-website.md](design/hot-air-balloon-rides-website.md) · [Demo](https://demo.vibefather.ai/df560261-d0e6-4351-acab-f8d7c719fae6/index.html) |
| `home-energy-dashboard` | Home Energy Dashboard | `#0B0F14`, `#11161D`, `#161D26`, `#1F2833`, `#2A3542` | Space Grotesk Variable (@fontsource-variable/space-grotesk), Inter Variable (@fontsource-variable/inter), JetBrains Mono (@fontsource/jetbrains-mono) | [design/home-energy-dashboard.md](design/home-energy-dashboard.md) · [Demo](https://demo.vibefather.ai/8582df9a-5a8e-42b4-adad-913ec0b7c6a0/index.html) |
| `saas-app-dashboard-starter` | SaaS App Dashboard Starter | `#FFFFFF`, `#F4F7FB`, `#172338`, `#52627A`, `#E2E8F0` | Manrope, Inter | [design/saas-app-dashboard-starter.md](design/saas-app-dashboard-starter.md) · [Demo](https://demo.vibefather.ai/9f2fb2d1-0ca2-4fd6-9cd0-b57461042152/index.html) |
| `luxury-watch-brand-website` | Luxury Watch Brand Website | `#0A0A0B`, `#151619`, `#2A2D33`, `#8A9096`, `#C8A96A` | Marcellus, Jost, IBM Plex Mono | [design/luxury-watch-brand-website.md](design/luxury-watch-brand-website.md) · [Demo](https://demo.vibefather.ai/c05488a6-e54f-4cc4-9a4c-aab022919585/index.html) |
| `snow-globe-toy` | Snow Globe Toy | `#0B1917`, `#132B26`, `#1B3932`, `#315047`, `#F3EFE3` | Fraunces, DM Sans | [design/snow-globe-toy.md](design/snow-globe-toy.md) · [Demo](https://demo.vibefather.ai/ae86ef32-2773-49e0-85c1-d5c1909cf217/index.html) |
| `solar-system-3d-explainer` | Solar System 3D Explainer | `#05070D`, `rgba(11,15,26,0.78)`, `rgba(200,210,230,0.16)`, `#E8ECF4`, `#8E99AD` | Instrument Serif, IBM Plex Sans, IBM Plex Mono | [design/solar-system-3d-explainer.md](design/solar-system-3d-explainer.md) · [Demo](https://demo.vibefather.ai/2458a5d9-5c88-4671-ac54-d4f335a30bea/index.html) |
| `liquid-glass-product-page` | Liquid Glass Product Page | `#f2f0eb`, `#e8e5de`, `#141417`, `#2b2b31`, `#6f6d69` | Newsreader Variable (opsz axis, roman + italic), Geist Variable, Geist Mono Variable | [design/liquid-glass-product-page.md](design/liquid-glass-product-page.md) · [Demo](https://demo.vibefather.ai/6645b66c-4c07-42a2-9872-e1ba2732fc0a/index.html) |
| `fashion-lookbook-website` | Fashion Lookbook Website | `#111214`, `#1B1D21`, `#2E3136`, `#EDEDEA`, `#6E7176` | Oswald, Manrope | [design/fashion-lookbook-website.md](design/fashion-lookbook-website.md) · [Demo](https://demo.vibefather.ai/25707fc6-d3ec-4db2-a842-199a79db9b8d/index.html) |
| `industrial-manufacturing-company-website` | Industrial Manufacturing Company Website | `#3A4048`, `#2C3138`, `#1F6FFF`, `#E9F1FE`, `#FFC400` | Archivo, IBM Plex Mono | [design/industrial-manufacturing-company-website.md](design/industrial-manufacturing-company-website.md) · [Demo](https://demo.vibefather.ai/894325ce-528f-4333-b4dc-1b3436bef02e/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `3d-product-configurator-page` — **3D Product Configurator Page** ([Demo](https://demo.vibefather.ai/47817830-3ba1-40ff-a5af-99ba068026c1/index.html) · [Page](https://vibefather.ai/templates/3d-product-configurator-page))
- `first-person-ski-run-game` — **First-Person Ski Run Game** ([Demo](https://demo.vibefather.ai/8edde067-23c8-4ff0-a579-7bef876f99a5/index.html) · [Page](https://vibefather.ai/templates/first-person-ski-run-game))
- `personal-budget-dashboard` — **Personal Budget Dashboard** ([Demo](https://demo.vibefather.ai/32da5ac6-1443-4006-82fb-157c5b37bb13/index.html) · [Page](https://vibefather.ai/templates/personal-budget-dashboard))

### Editorial (`editorial` — 313 templates)

- Tag page: https://vibefather.ai/tags/editorial | Downloaded `DESIGN.md`: 10 / 313

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `cinematic-scroll-product-story` | Cinematic Scroll Product Story | `#0A0B0D`, `#16181C`, `#24272D`, `#ECE6DC`, `#9A958C` | Barlow Condensed, Manrope, IBM Plex Mono | [design/cinematic-scroll-product-story.md](design/cinematic-scroll-product-story.md) · [Demo](https://demo.vibefather.ai/4a1b05a9-8953-4ec9-b7c3-ee56ab3ac47d/index.html) |
| `3d-photo-gallery` | 3D Photo Gallery | `#0b0a09`, `#15130f`, `#2a241d`, `#ece4d6`, `#8f877a` | Cormorant Garamond, Hanken Grotesk, IBM Plex Mono | [design/3d-photo-gallery.md](design/3d-photo-gallery.md) · [Demo](https://demo.vibefather.ai/dc09a434-d7f5-413a-b789-1f40dd8a8342/index.html) |
| `interactive-3d-globe-travel-journal` | Interactive 3D Globe Travel Journal | `#0A1220`, `#0F1B2D`, `#131F33`, `#24324A`, `#E8E2D4` | Fraunces, Manrope, IBM Plex Mono | [design/interactive-3d-globe-travel-journal.md](design/interactive-3d-globe-travel-journal.md) · [Demo](https://demo.vibefather.ai/88f653ff-2923-4a3a-8542-a9bbe3a3d703/index.html) |
| `black-hole-interactive-explainer` | Black Hole Interactive Explainer | `#050508`, `#0E1019`, `#FF8A2A`, `#FFD27A`, `#9DB8FF` | Space Grotesk, Inter, JetBrains Mono | [design/black-hole-interactive-explainer.md](design/black-hole-interactive-explainer.md) · [Demo](https://demo.vibefather.ai/e08ad67c-5e56-4f03-b4a3-5cd6879e1641/index.html) |
| `liquid-glass-product-page` | Liquid Glass Product Page | `#f2f0eb`, `#e8e5de`, `#141417`, `#2b2b31`, `#6f6d69` | Newsreader Variable (opsz axis, roman + italic), Geist Variable, Geist Mono Variable | [design/liquid-glass-product-page.md](design/liquid-glass-product-page.md) · [Demo](https://demo.vibefather.ai/6645b66c-4c07-42a2-9872-e1ba2732fc0a/index.html) |
| `fashion-lookbook-website` | Fashion Lookbook Website | `#111214`, `#1B1D21`, `#2E3136`, `#EDEDEA`, `#6E7176` | Oswald, Manrope | [design/fashion-lookbook-website.md](design/fashion-lookbook-website.md) · [Demo](https://demo.vibefather.ai/25707fc6-d3ec-4db2-a842-199a79db9b8d/index.html) |
| `3d-cathedral-light-tour` | 3D Cathedral Light Tour | `#12110F`, `#1B1916`, `#F2ECE1`, `#B8AA93`, `#A69B8B` | Newsreader Variable, Inter Variable, IBM Plex Mono | [design/3d-cathedral-light-tour.md](design/3d-cathedral-light-tour.md) · [Demo](https://demo.vibefather.ai/a8823f9c-6399-48c1-89ab-f800529f6b71/index.html) |
| `kinetic-typography-portfolio` | Kinetic Typography Portfolio | `#0B0B0C`, `#141416`, `#F2EFE8`, `#A9A59C`, `#2A2A2D` | Anybody Variable (@fontsource-variable/anybody, wdth axis file), Inter Variable (@fontsource-variable/inter), JetBrains Mono Variable (@fontsource-variable/jetbrains-mono) | [design/kinetic-typography-portfolio.md](design/kinetic-typography-portfolio.md) · [Demo](https://demo.vibefather.ai/43aea4b9-161b-43f9-93dd-8f6354dc4a69/index.html) |
| `personal-blog-website` | Personal Blog Website | `#FBF8F1`, `#F3EDE0`, `#1B1B1B`, `#5A564E`, `#E5533D` | Newsreader, Inter, JetBrains Mono | [design/personal-blog-website.md](design/personal-blog-website.md) · [Demo](https://demo.vibefather.ai/20aab8fd-b9ef-4201-af69-0f086f3dfe42/index.html) |
| `3d-colosseum-history-explorer` | 3D Colosseum History Explorer | `#EEEAE0`, `#C7B79B`, `#8F8068`, `#303B38`, `[ACCENT]` | Newsreader, DM Sans | [design/3d-colosseum-history-explorer.md](design/3d-colosseum-history-explorer.md) · [Demo](https://demo.vibefather.ai/09136cc4-8a8c-4406-9fa3-b303960cdc35/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `interactive-lesson-slides` — **Interactive Lesson Slides** ([Demo](https://demo.vibefather.ai/4188fe48-fb9e-4033-8327-bb2c87c97d5c/index.html) · [Page](https://vibefather.ai/templates/interactive-lesson-slides))
- `travel-agency-tour-packages-website` — **Travel Agency Tour Packages Website** ([Demo](https://demo.vibefather.ai/383216e1-f7b6-42eb-b71b-fc6a0a77dcd3/index.html) · [Page](https://vibefather.ai/templates/travel-agency-tour-packages-website))
- `personal-budget-dashboard` — **Personal Budget Dashboard** ([Demo](https://demo.vibefather.ai/32da5ac6-1443-4006-82fb-157c5b37bb13/index.html) · [Page](https://vibefather.ai/templates/personal-budget-dashboard))

### Dark (`dark` — 161 templates)

- Tag page: https://vibefather.ai/tags/dark | Downloaded `DESIGN.md`: 14 / 161

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `aquarium-exhibits-and-tickets-website` | Aquarium Exhibits and Tickets Website | `#041220`, `#0B2740`, `#16405E`, `#E8F4F8`, `#9DB9C9` | Outfit, Inter, IBM Plex Mono | [design/aquarium-exhibits-and-tickets-website.md](design/aquarium-exhibits-and-tickets-website.md) · [Demo](https://demo.vibefather.ai/6daee0bb-3e30-46a2-b6af-73c69965aa0b/index.html) |
| `cinematic-scroll-product-story` | Cinematic Scroll Product Story | `#0A0B0D`, `#16181C`, `#24272D`, `#ECE6DC`, `#9A958C` | Barlow Condensed, Manrope, IBM Plex Mono | [design/cinematic-scroll-product-story.md](design/cinematic-scroll-product-story.md) · [Demo](https://demo.vibefather.ai/4a1b05a9-8953-4ec9-b7c3-ee56ab3ac47d/index.html) |
| `3d-photo-gallery` | 3D Photo Gallery | `#0b0a09`, `#15130f`, `#2a241d`, `#ece4d6`, `#8f877a` | Cormorant Garamond, Hanken Grotesk, IBM Plex Mono | [design/3d-photo-gallery.md](design/3d-photo-gallery.md) · [Demo](https://demo.vibefather.ai/dc09a434-d7f5-413a-b789-1f40dd8a8342/index.html) |
| `y2k-chrome-fashion-drop-page` | Y2K Chrome Fashion Drop Page | `#07060D`, `#160B36`, `#27F2FF`, `#FF2FB3`, `#B79CFF` | Unbounded, Hanken Grotesk, Martian Mono | [design/y2k-chrome-fashion-drop-page.md](design/y2k-chrome-fashion-drop-page.md) · [Demo](https://demo.vibefather.ai/c2380ec9-9c0a-4c6f-80da-eb30533bc8fd/index.html) |
| `home-energy-dashboard` | Home Energy Dashboard | `#0B0F14`, `#11161D`, `#161D26`, `#1F2833`, `#2A3542` | Space Grotesk Variable (@fontsource-variable/space-grotesk), Inter Variable (@fontsource-variable/inter), JetBrains Mono (@fontsource/jetbrains-mono) | [design/home-energy-dashboard.md](design/home-energy-dashboard.md) · [Demo](https://demo.vibefather.ai/8582df9a-5a8e-42b4-adad-913ec0b7c6a0/index.html) |
| `interactive-3d-globe-travel-journal` | Interactive 3D Globe Travel Journal | `#0A1220`, `#0F1B2D`, `#131F33`, `#24324A`, `#E8E2D4` | Fraunces, Manrope, IBM Plex Mono | [design/interactive-3d-globe-travel-journal.md](design/interactive-3d-globe-travel-journal.md) · [Demo](https://demo.vibefather.ai/88f653ff-2923-4a3a-8542-a9bbe3a3d703/index.html) |
| `black-hole-interactive-explainer` | Black Hole Interactive Explainer | `#050508`, `#0E1019`, `#FF8A2A`, `#FFD27A`, `#9DB8FF` | Space Grotesk, Inter, JetBrains Mono | [design/black-hole-interactive-explainer.md](design/black-hole-interactive-explainer.md) · [Demo](https://demo.vibefather.ai/e08ad67c-5e56-4f03-b4a3-5cd6879e1641/index.html) |
| `indie-game-launch-page` | Indie Game Launch Page | `#141019`, `#1E1822`, `#3A2F33`, `#E86A33`, `#B34A22` | Cinzel, Alegreya | [design/indie-game-launch-page.md](design/indie-game-launch-page.md) · [Demo](https://demo.vibefather.ai/15fce2de-5687-400e-ad3a-217beead5860/index.html) |
| `saas-app-dashboard-starter` | SaaS App Dashboard Starter | `#FFFFFF`, `#F4F7FB`, `#172338`, `#52627A`, `#E2E8F0` | Manrope, Inter | [design/saas-app-dashboard-starter.md](design/saas-app-dashboard-starter.md) · [Demo](https://demo.vibefather.ai/9f2fb2d1-0ca2-4fd6-9cd0-b57461042152/index.html) |
| `luxury-watch-brand-website` | Luxury Watch Brand Website | `#0A0A0B`, `#151619`, `#2A2D33`, `#8A9096`, `#C8A96A` | Marcellus, Jost, IBM Plex Mono | [design/luxury-watch-brand-website.md](design/luxury-watch-brand-website.md) · [Demo](https://demo.vibefather.ai/c05488a6-e54f-4cc4-9a4c-aab022919585/index.html) |
| `solar-system-3d-explainer` | Solar System 3D Explainer | `#05070D`, `rgba(11,15,26,0.78)`, `rgba(200,210,230,0.16)`, `#E8ECF4`, `#8E99AD` | Instrument Serif, IBM Plex Sans, IBM Plex Mono | [design/solar-system-3d-explainer.md](design/solar-system-3d-explainer.md) · [Demo](https://demo.vibefather.ai/2458a5d9-5c88-4671-ac54-d4f335a30bea/index.html) |
| `3d-cathedral-light-tour` | 3D Cathedral Light Tour | `#12110F`, `#1B1916`, `#F2ECE1`, `#B8AA93`, `#A69B8B` | Newsreader Variable, Inter Variable, IBM Plex Mono | [design/3d-cathedral-light-tour.md](design/3d-cathedral-light-tour.md) · [Demo](https://demo.vibefather.ai/a8823f9c-6399-48c1-89ab-f800529f6b71/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `boxing-and-strength-gym-website` — **Boxing and Strength Gym Website** ([Demo](https://demo.vibefather.ai/334702f0-0981-4390-9b1a-60e47104f5c3/index.html) · [Page](https://vibefather.ai/templates/boxing-and-strength-gym-website))
- `sushi-omakase-restaurant-website` — **Sushi Omakase Restaurant Website** ([Demo](https://demo.vibefather.ai/a2aa2a3b-9d85-47e7-a73b-a3109c0095ab/index.html) · [Page](https://vibefather.ai/templates/sushi-omakase-restaurant-website))
- `music-festival-website` — **Music Festival Website** ([Demo](https://demo.vibefather.ai/a9634369-3148-41b7-a74d-e9cae6af01ee/index.html) · [Page](https://vibefather.ai/templates/music-festival-website))

### Playful (`playful` — 98 templates)

- Tag page: https://vibefather.ai/tags/playful | Downloaded `DESIGN.md`: 7 / 98

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `3d-flower-garden-toy` | 3D Flower Garden Toy | `#DDEDE6`, `#FFFDF4`, `#1F342B`, `#526C59`, `#84A96B` | Fraunces, DM Sans | [design/3d-flower-garden-toy.md](design/3d-flower-garden-toy.md) · [Demo](https://demo.vibefather.ai/d0526e1a-69f1-4981-b059-1708f3d15e54/index.html) |
| `pelican-riding-a-bicycle-svg` | Pelican Riding a Bicycle SVG | — | — | [design/pelican-riding-a-bicycle-svg.md](design/pelican-riding-a-bicycle-svg.md) · [Demo](https://demo.vibefather.ai/8410fce5-cd35-4039-90dd-bdec05eec846/index.html) |
| `snow-globe-toy` | Snow Globe Toy | `#0B1917`, `#132B26`, `#1B3932`, `#315047`, `#F3EFE3` | Fraunces, DM Sans | [design/snow-globe-toy.md](design/snow-globe-toy.md) · [Demo](https://demo.vibefather.ai/ae86ef32-2773-49e0-85c1-d5c1909cf217/index.html) |
| `harbor-town-delivery-game` | Harbor Town Delivery Game | `#173647`, `#397F8C`, `#69ADB0`, `#C7E4DF`, `#FFF8E8` | Fredoka Variable, DM Sans Variable | [design/harbor-town-delivery-game.md](design/harbor-town-delivery-game.md) · [Demo](https://demo.vibefather.ai/ccba294f-395a-4fb1-82bb-c4ad9ef76a2c/index.html) |
| `isometric-3d-room-portfolio` | Isometric 3D Room Portfolio | `#FDE8D7`, `#E4E0F6`, `#121836`, `#2B2459`, `#F6E6D3 / #3A3F6E` | Fredoka (Fontsource variable), Figtree (Fontsource variable), JetBrains Mono (Fontsource) | [design/isometric-3d-room-portfolio.md](design/isometric-3d-room-portfolio.md) · [Demo](https://demo.vibefather.ai/b2acc2a0-84ad-4fc3-a6d3-85fe9f297357/index.html) |
| `browser-flight-simulator-game` | Browser Flight Simulator Game | `#FF9E5E`, `#3B7DD8`, `#1C8C9E`, `#E05A47`, `#F2D7A0` | Space Grotesk, JetBrains Mono | [design/browser-flight-simulator-game.md](design/browser-flight-simulator-game.md) · [Demo](https://demo.vibefather.ai/7d56e1cc-5ba7-408f-91f4-4c3fe212eccd/index.html) |
| `animated-pelican-riding-a-bicycle` | Animated Pelican Riding a Bicycle | — | — | [design/animated-pelican-riding-a-bicycle.md](design/animated-pelican-riding-a-bicycle.md) · [Demo](https://demo.vibefather.ai/14d5b9cc-8331-46b2-a833-ec7fce447d5f/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `interactive-lesson-slides` — **Interactive Lesson Slides** ([Demo](https://demo.vibefather.ai/4188fe48-fb9e-4033-8327-bb2c87c97d5c/index.html) · [Page](https://vibefather.ai/templates/interactive-lesson-slides))
- `kanban-project-board-app` — **Kanban Project Board App** ([Demo](https://demo.vibefather.ai/c16af1a9-c0a3-4941-8870-0b480e61e33b/index.html) · [Page](https://vibefather.ai/templates/kanban-project-board-app))
- `music-festival-website` — **Music Festival Website** ([Demo](https://demo.vibefather.ai/a9634369-3148-41b7-a74d-e9cae6af01ee/index.html) · [Page](https://vibefather.ai/templates/music-festival-website))

### Swiss (`swiss` — 96 templates)

- Tag page: https://vibefather.ai/tags/swiss | Downloaded `DESIGN.md`: 2 / 96

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `e-commerce-admin-dashboard` | E-commerce Admin Dashboard | `#F4F5F7`, `#FFFFFF`, `#F7F8FA`, `#E3E5EA`, `#171A20` | Instrument Sans, JetBrains Mono | [design/e-commerce-admin-dashboard.md](design/e-commerce-admin-dashboard.md) · [Demo](https://demo.vibefather.ai/d3aabe35-2a58-4f81-b9a3-f1740abf3e05/index.html) |
| `industrial-robotics-company-website` | Industrial Robotics Company Website | `#ECEEF0`, `#FFFFFF`, `#F6F7F8`, `#D8DCE0`, `#F1F3F5` | Saira Variable, Barlow Variable, IBM Plex Mono | [design/industrial-robotics-company-website.md](design/industrial-robotics-company-website.md) · [Demo](https://demo.vibefather.ai/167161bc-4088-416d-8e15-21ef596b31c1/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `biotech-startup-website` — **Biotech Startup Website** ([Demo](https://demo.vibefather.ai/3ff723b7-612b-43d1-a47b-ad45a0a3b32f/index.html) · [Page](https://vibefather.ai/templates/biotech-startup-website))
- `drone-services-company-website` — **Drone Services Company Website** ([Demo](https://demo.vibefather.ai/2b6afae9-21d4-4402-82a4-4ef03a8c3fc9/index.html) · [Page](https://vibefather.ai/templates/drone-services-company-website))
- `3d-exploded-view-product-showcase` — **3D Exploded View Product Showcase** ([Demo](https://demo.vibefather.ai/a70cbf88-cb2b-41df-9908-73b7cf525547/index.html) · [Page](https://vibefather.ai/templates/3d-exploded-view-product-showcase))

### Luxury (`luxury` — 93 templates)

- Tag page: https://vibefather.ai/tags/luxury | Downloaded `DESIGN.md`: 1 / 93

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `luxury-watch-brand-website` | Luxury Watch Brand Website | `#0A0A0B`, `#151619`, `#2A2D33`, `#8A9096`, `#C8A96A` | Marcellus, Jost, IBM Plex Mono | [design/luxury-watch-brand-website.md](design/luxury-watch-brand-website.md) · [Demo](https://demo.vibefather.ai/c05488a6-e54f-4cc4-9a4c-aab022919585/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `perfume-product-page` — **Perfume Product Page** ([Demo](https://demo.vibefather.ai/df3cbeab-f022-4a31-bfa6-d7675f7d9fd9/index.html) · [Page](https://vibefather.ai/templates/perfume-product-page))
- `sushi-omakase-restaurant-website` — **Sushi Omakase Restaurant Website** ([Demo](https://demo.vibefather.ai/a2aa2a3b-9d85-47e7-a73b-a3109c0095ab/index.html) · [Page](https://vibefather.ai/templates/sushi-omakase-restaurant-website))
- `corporate-company-website` — **Corporate Company Website** ([Demo](https://demo.vibefather.ai/812fe3db-fbb4-4962-845c-8b6ad34c8d2b/index.html) · [Page](https://vibefather.ai/templates/corporate-company-website))

### Warm (`warm` — 33 templates)

- Tag page: https://vibefather.ai/tags/warm | Downloaded `DESIGN.md`: 0 / 33

**Additional catalog templates (DESIGN.md pending fetch):**
- `campground-and-rv-park-website` — **Campground and RV Park Website** ([Demo](https://demo.vibefather.ai/c63c517c-06cb-4283-b5df-ecbf728a728d/index.html) · [Page](https://vibefather.ai/templates/campground-and-rv-park-website))
- `coding-bootcamp-website` — **Coding Bootcamp Website** ([Demo](https://demo.vibefather.ai/082085ed-b9be-4632-b0e2-50c81a11f95d/index.html) · [Page](https://vibefather.ai/templates/coding-bootcamp-website))
- `recipe-blog-website` — **Recipe Blog Website** ([Demo](https://demo.vibefather.ai/66133727-6936-4cb2-b968-0ae074b54993/index.html) · [Page](https://vibefather.ai/templates/recipe-blog-website))
- `boutique-stay-booking-mobile-app` — **Boutique Stay Booking Mobile App** ([Demo](https://demo.vibefather.ai/f4aa6d21-6ff5-4712-a6a8-7cfb7115c894/index.html) · [Page](https://vibefather.ai/templates/boutique-stay-booking-mobile-app))
- `pet-care-vaccine-tracker-mobile-app` — **Pet Care Vaccine Tracker Mobile App** ([Demo](https://demo.vibefather.ai/ffe9ba79-c55e-48bf-adbb-e6ee6280dd2d/index.html) · [Page](https://vibefather.ai/templates/pet-care-vaccine-tracker-mobile-app))

### Light (`light` — 28 templates)

- Tag page: https://vibefather.ai/tags/light | Downloaded `DESIGN.md`: 0 / 28

**Additional catalog templates (DESIGN.md pending fetch):**
- `circadian-fasting-window-tracker` — **Circadian Fasting Window Tracker** ([Demo](https://demo.vibefather.ai/09388a26-b55a-4c40-b3b4-476f2ee4bb6b/index.html) · [Page](https://vibefather.ai/templates/circadian-fasting-window-tracker))
- `urban-e-cargo-fleet-pitch-deck` — **Urban E-Cargo Fleet Pitch Deck** ([Demo](https://demo.vibefather.ai/7728e98f-2e16-47ca-a2bd-699de0a0f673/index.html) · [Page](https://vibefather.ai/templates/urban-e-cargo-fleet-pitch-deck))
- `ai-token-cache-finops-studio` — **AI Token Cache FinOps Studio** ([Demo](https://demo.vibefather.ai/c317fbb5-5e0f-472b-92d9-bf4b9383422a/index.html) · [Page](https://vibefather.ai/templates/ai-token-cache-finops-studio))
- `precision-fermentation-bio-foundry` — **Precision Fermentation Bio-Foundry** ([Demo](https://demo.vibefather.ai/e1a88149-606d-42cd-8130-c74870b621e1/index.html) · [Page](https://vibefather.ai/templates/precision-fermentation-bio-foundry))
- `hydrogen-electric-seaplane-deck` — **Hydrogen Electric Seaplane Deck** ([Demo](https://demo.vibefather.ai/2ef7fced-8f0c-441d-9a23-cb81beee5df5/index.html) · [Page](https://vibefather.ai/templates/hydrogen-electric-seaplane-deck))

### Tactile (`tactile` — 28 templates)

- Tag page: https://vibefather.ai/tags/tactile | Downloaded `DESIGN.md`: 0 / 28

**Additional catalog templates (DESIGN.md pending fetch):**
- `euclidean-polymeter-groove-sequencer` — **Euclidean Polymeter Groove Sequencer** ([Demo](https://demo.vibefather.ai/bb26a4f5-3e2c-468f-a140-ede0ac02494f/index.html) · [Page](https://vibefather.ai/templates/euclidean-polymeter-groove-sequencer))
- `tactile-ambient-soundscape-field-mixer` — **Tactile Ambient Soundscape Field Mixer** ([Demo](https://demo.vibefather.ai/2eedf8ec-afa6-4cca-9515-ee62f08d9662/index.html) · [Page](https://vibefather.ai/templates/tactile-ambient-soundscape-field-mixer))
- `event-ticket-conference-badge-studio` — **Event Ticket Conference Badge Studio** ([Demo](https://demo.vibefather.ai/107bd976-cf32-4dfe-8fdd-27ec1b7fe2ee/index.html) · [Page](https://vibefather.ai/templates/event-ticket-conference-badge-studio))
- `brass-mechanical-planetary-orrery-lab` — **Brass Mechanical Planetary Orrery Lab** ([Demo](https://demo.vibefather.ai/3358555a-beb6-42a9-bd49-ae8a82deb653/index.html) · [Page](https://vibefather.ai/templates/brass-mechanical-planetary-orrery-lab))
- `mechanical-split-flap-departure-board` — **Mechanical Split Flap Departure Board** ([Demo](https://demo.vibefather.ai/926e5427-822d-45cd-ac95-dcb00e7a2426/index.html) · [Page](https://vibefather.ai/templates/mechanical-split-flap-departure-board))

### Clean (`clean` — 24 templates)

- Tag page: https://vibefather.ai/tags/clean | Downloaded `DESIGN.md`: 0 / 24

**Additional catalog templates (DESIGN.md pending fetch):**
- `online-learning-platform` — **Online Learning Platform** ([Demo](https://demo.vibefather.ai/0b27d891-35e4-4b76-9efd-5eef9cdd3013/index.html) · [Page](https://vibefather.ai/templates/online-learning-platform))
- `consumer-electronics-store` — **Consumer Electronics Store** ([Demo](https://demo.vibefather.ai/f7de7bf0-6beb-4e23-b512-8b1c6c88e915/index.html) · [Page](https://vibefather.ai/templates/consumer-electronics-store))
- `pathfinding-algorithms-visualizer` — **Pathfinding Algorithms Visualizer** ([Demo](https://demo.vibefather.ai/9a20a83b-3e97-4a7a-bbf4-31e9cd6ca3b2/index.html) · [Page](https://vibefather.ai/templates/pathfinding-algorithms-visualizer))
- `hospital-website` — **Hospital Website** ([Demo](https://demo.vibefather.ai/bac74a33-fde2-49bb-abca-d0e259eb59e3/index.html) · [Page](https://vibefather.ai/templates/hospital-website))
- `local-secondhand-marketplace-app` — **Local Secondhand Marketplace App** ([Demo](https://demo.vibefather.ai/5cfdf2d6-77a2-42b6-952d-083f76dac051/index.html) · [Page](https://vibefather.ai/templates/local-secondhand-marketplace-app))

### Retro (`retro` — 21 templates)

- Tag page: https://vibefather.ai/tags/retro | Downloaded `DESIGN.md`: 1 / 21

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `y2k-chrome-fashion-drop-page` | Y2K Chrome Fashion Drop Page | `#07060D`, `#160B36`, `#27F2FF`, `#FF2FB3`, `#B79CFF` | Unbounded, Hanken Grotesk, Martian Mono | [design/y2k-chrome-fashion-drop-page.md](design/y2k-chrome-fashion-drop-page.md) · [Demo](https://demo.vibefather.ai/c2380ec9-9c0a-4c6f-80da-eb30533bc8fd/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `techno-club-night-event-page` — **Techno Club Night Event Page** ([Demo](https://demo.vibefather.ai/2392216c-3d86-46ae-b023-cac51818f016/index.html) · [Page](https://vibefather.ai/templates/techno-club-night-event-page))
- `virtual-pet-companion` — **Virtual Pet Companion** ([Demo](https://demo.vibefather.ai/a2c27a78-f8c4-45bc-b368-d5668767ab28/index.html) · [Page](https://vibefather.ai/templates/virtual-pet-companion))
- `arcade-game-studio-landing-page` — **Arcade Game Studio Landing Page** ([Demo](https://demo.vibefather.ai/2bd3687d-f73f-4118-a336-c77efb812591/index.html) · [Page](https://vibefather.ai/templates/arcade-game-studio-landing-page))

### Bento Grid (`bento` — 20 templates)

- Tag page: https://vibefather.ai/tags/bento | Downloaded `DESIGN.md`: 0 / 20

**Additional catalog templates (DESIGN.md pending fetch):**
- `bento-grid-saas-landing-page` — **Bento Grid SaaS Landing Page** ([Demo](https://demo.vibefather.ai/83055d14-8919-423e-a3c8-8dbca3b1f008/index.html) · [Page](https://vibefather.ai/templates/bento-grid-saas-landing-page))
- `ai-tools-directory-website` — **AI Tools Directory Website** ([Demo](https://demo.vibefather.ai/255fe86b-8d61-4894-9e62-1c7ca48842d8/index.html) · [Page](https://vibefather.ai/templates/ai-tools-directory-website))
- `marketplace-shopping-app` — **Marketplace Shopping App** ([Demo](https://demo.vibefather.ai/e02fab4a-96fa-4f8b-8519-3351551dbe3a/index.html) · [Page](https://vibefather.ai/templates/marketplace-shopping-app))
- `ai-image-generator-landing-page` — **AI Image Generator Landing Page** ([Demo](https://demo.vibefather.ai/ad255b62-71d1-4921-9d6b-f983931801d8/index.html) · [Page](https://vibefather.ai/templates/ai-image-generator-landing-page))
- `animated-ui-components-gallery` — **Animated UI Components Gallery** ([Demo](https://demo.vibefather.ai/70945929-420e-48dc-9370-27648869eb4b/index.html) · [Page](https://vibefather.ai/templates/animated-ui-components-gallery))

### Brutalist (`brutalist` — 17 templates)

- Tag page: https://vibefather.ai/tags/brutalist | Downloaded `DESIGN.md`: 1 / 17

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `fashion-lookbook-website` | Fashion Lookbook Website | `#111214`, `#1B1D21`, `#2E3136`, `#EDEDEA`, `#6E7176` | Oswald, Manrope | [design/fashion-lookbook-website.md](design/fashion-lookbook-website.md) · [Demo](https://demo.vibefather.ai/25707fc6-d3ec-4db2-a842-199a79db9b8d/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `boxing-and-strength-gym-website` — **Boxing and Strength Gym Website** ([Demo](https://demo.vibefather.ai/334702f0-0981-4390-9b1a-60e47104f5c3/index.html) · [Page](https://vibefather.ai/templates/boxing-and-strength-gym-website))
- `physics-playground-landing-page` — **Physics Playground Landing Page** ([Demo](https://demo.vibefather.ai/9126a881-09a8-4bb2-adbf-a16a6d5d143d/index.html) · [Page](https://vibefather.ai/templates/physics-playground-landing-page))
- `neo-brutalist-blog-and-portfolio` — **Neo-Brutalist Blog and Portfolio** ([Demo](https://demo.vibefather.ai/ea746b8f-6b4a-470a-a617-456235f3af60/index.html) · [Page](https://vibefather.ai/templates/neo-brutalist-blog-and-portfolio))

### Technical (`technical` — 17 templates)

- Tag page: https://vibefather.ai/tags/technical | Downloaded `DESIGN.md`: 0 / 17

**Additional catalog templates (DESIGN.md pending fetch):**
- `developer-utilities-toolbox` — **Developer Utilities Toolbox** ([Demo](https://demo.vibefather.ai/1d175a60-c7f8-4a4b-a287-ea49b16d69ee/index.html) · [Page](https://vibefather.ai/templates/developer-utilities-toolbox))
- `online-code-playground` — **Online Code Playground** ([Demo](https://demo.vibefather.ai/a5cc8c47-8a3e-44a6-b894-ab1e652bd923/index.html) · [Page](https://vibefather.ai/templates/online-code-playground))
- `humanoid-robotics-ai-lab-website` — **Humanoid Robotics AI Lab Website** ([Demo](https://demo.vibefather.ai/9ebace73-c960-428f-8f61-5242f1d8472c/index.html) · [Page](https://vibefather.ai/templates/humanoid-robotics-ai-lab-website))
- `autonomous-drone-delivery-website` — **Autonomous Drone Delivery Website** ([Demo](https://demo.vibefather.ai/eacae208-99c6-4045-8564-3113fad7ddb3/index.html) · [Page](https://vibefather.ai/templates/autonomous-drone-delivery-website))
- `cloud-hosting-edge-platform-website` — **Cloud Hosting Edge Platform Website** ([Demo](https://demo.vibefather.ai/3c397060-f1b1-400b-832b-441a208f5231/index.html) · [Page](https://vibefather.ai/templates/cloud-hosting-edge-platform-website))

### Bold (`bold` — 16 templates)

- Tag page: https://vibefather.ai/tags/bold | Downloaded `DESIGN.md`: 0 / 16

**Additional catalog templates (DESIGN.md pending fetch):**
- `roofing-company-website` — **Roofing Company Website** ([Demo](https://demo.vibefather.ai/989de33c-8321-4d80-81eb-9321570757b0/index.html) · [Page](https://vibefather.ai/templates/roofing-company-website))
- `car-wash-and-detailing-website` — **Car Wash and Detailing Website** ([Demo](https://demo.vibefather.ai/81d6151f-d12a-400b-ac55-33b92e86832a/index.html) · [Page](https://vibefather.ai/templates/car-wash-and-detailing-website))
- `used-car-dealership-website` — **Used Car Dealership Website** ([Demo](https://demo.vibefather.ai/ef98aa5d-d4cc-42d6-9c70-edc0c0d25ef3/index.html) · [Page](https://vibefather.ai/templates/used-car-dealership-website))
- `commercial-print-shop-website` — **Commercial Print Shop Website** ([Demo](https://demo.vibefather.ai/14d1e0ad-7f87-4e6f-afb3-fd05c9ab3151/index.html) · [Page](https://vibefather.ai/templates/commercial-print-shop-website))
- `self-storage-facility-website` — **Self Storage Facility Website** ([Demo](https://demo.vibefather.ai/abb7b5cc-f968-46d9-b62c-8eec1e8bd3d8/index.html) · [Page](https://vibefather.ai/templates/self-storage-facility-website))

### Industrial (`industrial` — 15 templates)

- Tag page: https://vibefather.ai/tags/industrial | Downloaded `DESIGN.md`: 1 / 15

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `industrial-manufacturing-company-website` | Industrial Manufacturing Company Website | `#3A4048`, `#2C3138`, `#1F6FFF`, `#E9F1FE`, `#FFC400` | Archivo, IBM Plex Mono | [design/industrial-manufacturing-company-website.md](design/industrial-manufacturing-company-website.md) · [Demo](https://demo.vibefather.ai/894325ce-528f-4333-b4dc-1b3436bef02e/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `roofing-company-website` — **Roofing Company Website** ([Demo](https://demo.vibefather.ai/989de33c-8321-4d80-81eb-9321570757b0/index.html) · [Page](https://vibefather.ai/templates/roofing-company-website))
- `euclidean-polymeter-groove-sequencer` — **Euclidean Polymeter Groove Sequencer** ([Demo](https://demo.vibefather.ai/bb26a4f5-3e2c-468f-a140-ede0ac02494f/index.html) · [Page](https://vibefather.ai/templates/euclidean-polymeter-groove-sequencer))
- `tactile-ambient-soundscape-field-mixer` — **Tactile Ambient Soundscape Field Mixer** ([Demo](https://demo.vibefather.ai/2eedf8ec-afa6-4cca-9515-ee62f08d9662/index.html) · [Page](https://vibefather.ai/templates/tactile-ambient-soundscape-field-mixer))

### Glass (`glass` — 14 templates)

- Tag page: https://vibefather.ai/tags/glass | Downloaded `DESIGN.md`: 4 / 14

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `aquarium-exhibits-and-tickets-website` | Aquarium Exhibits and Tickets Website | `#041220`, `#0B2740`, `#16405E`, `#E8F4F8`, `#9DB9C9` | Outfit, Inter, IBM Plex Mono | [design/aquarium-exhibits-and-tickets-website.md](design/aquarium-exhibits-and-tickets-website.md) · [Demo](https://demo.vibefather.ai/6daee0bb-3e30-46a2-b6af-73c69965aa0b/index.html) |
| `webgl-gradient-saas-landing-page` | WebGL Gradient SaaS Landing Page | `#FBFAF8`, `#FFFFFF`, `#F3F1EE`, `#E6E2DC`, `#0E1525` | Instrument Sans, Inter, JetBrains Mono | [design/webgl-gradient-saas-landing-page.md](design/webgl-gradient-saas-landing-page.md) · [Demo](https://demo.vibefather.ai/1b3140e8-b296-4551-9fb2-bc60de751b4f/index.html) |
| `snow-globe-toy` | Snow Globe Toy | `#0B1917`, `#132B26`, `#1B3932`, `#315047`, `#F3EFE3` | Fraunces, DM Sans | [design/snow-globe-toy.md](design/snow-globe-toy.md) · [Demo](https://demo.vibefather.ai/ae86ef32-2773-49e0-85c1-d5c1909cf217/index.html) |
| `liquid-glass-product-page` | Liquid Glass Product Page | `#f2f0eb`, `#e8e5de`, `#141417`, `#2b2b31`, `#6f6d69` | Newsreader Variable (opsz axis, roman + italic), Geist Variable, Geist Mono Variable | [design/liquid-glass-product-page.md](design/liquid-glass-product-page.md) · [Demo](https://demo.vibefather.ai/6645b66c-4c07-42a2-9872-e1ba2732fc0a/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `ai-image-generator-landing-page` — **AI Image Generator Landing Page** ([Demo](https://demo.vibefather.ai/ad255b62-71d1-4921-9d6b-f983931801d8/index.html) · [Page](https://vibefather.ai/templates/ai-image-generator-landing-page))
- `ai-agent-startup-landing-page` — **AI Agent Startup Landing Page** ([Demo](https://demo.vibefather.ai/f93c558d-eb9f-4aef-8ed4-36fc90b4e9e7/index.html) · [Page](https://vibefather.ai/templates/ai-agent-startup-landing-page))
- `fintech-app-landing-page` — **Fintech App Landing Page** ([Demo](https://demo.vibefather.ai/9aa8646f-585d-4e70-ab7b-b4b22fb06adb/index.html) · [Page](https://vibefather.ai/templates/fintech-app-landing-page))

### Hand-drawn (`hand-drawn` — 13 templates)

- Tag page: https://vibefather.ai/tags/hand-drawn | Downloaded `DESIGN.md`: 1 / 13

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `indie-game-launch-page` | Indie Game Launch Page | `#141019`, `#1E1822`, `#3A2F33`, `#E86A33`, `#B34A22` | Cinzel, Alegreya | [design/indie-game-launch-page.md](design/indie-game-launch-page.md) · [Demo](https://demo.vibefather.ai/15fce2de-5687-400e-ad3a-217beead5860/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `hand-drawn-scroll-explainer` — **Hand-Drawn Scroll Explainer** ([Demo](https://demo.vibefather.ai/7fffdce7-d15e-4f7f-ac4e-952bdaf67a84/index.html) · [Page](https://vibefather.ai/templates/hand-drawn-scroll-explainer))
- `coffee-shop-website` — **Coffee Shop Website** ([Demo](https://demo.vibefather.ai/ea87a570-73fd-4297-9e56-5e84a89fae7e/index.html) · [Page](https://vibefather.ai/templates/coffee-shop-website))
- `illustrator-portfolio-website` — **Illustrator Portfolio Website** ([Demo](https://demo.vibefather.ai/55d5dd58-3fd6-4585-80c0-dd40b90ac24a/index.html) · [Page](https://vibefather.ai/templates/illustrator-portfolio-website))

### Terminal (`terminal` — 13 templates)

- Tag page: https://vibefather.ai/tags/terminal | Downloaded `DESIGN.md`: 0 / 13

**Additional catalog templates (DESIGN.md pending fetch):**
- `stock-trading-dashboard` — **Stock Trading Dashboard** ([Demo](https://demo.vibefather.ai/28012101-7c1c-4895-a52f-b46a7f8b866e/index.html) · [Page](https://vibefather.ai/templates/stock-trading-dashboard))
- `minimal-developer-portfolio` — **Minimal Developer Portfolio** ([Demo](https://demo.vibefather.ai/3409412e-3611-41e2-8584-a66e6901e5d4/index.html) · [Page](https://vibefather.ai/templates/minimal-developer-portfolio))
- `ev-charging-network-website` — **EV Charging Network Website** ([Demo](https://demo.vibefather.ai/e4dba3c7-d7f4-4088-9a04-985b08839992/index.html) · [Page](https://vibefather.ai/templates/ev-charging-network-website))
- `cybersecurity-saas-landing-page` — **Cybersecurity SaaS Landing Page** ([Demo](https://demo.vibefather.ai/26d457ce-90e7-418d-847a-7d3a67be9d7d/index.html) · [Page](https://vibefather.ai/templates/cybersecurity-saas-landing-page))
- `code-hosting-platform-app` — **Code Hosting Platform App** ([Demo](https://demo.vibefather.ai/20464864-d9d7-464f-b5d3-6974df1dc7ed/index.html) · [Page](https://vibefather.ai/templates/code-hosting-platform-app))

### Aurora (`aurora` — 11 templates)

- Tag page: https://vibefather.ai/tags/aurora | Downloaded `DESIGN.md`: 2 / 11

| Slug | Title | Primary Hex Colors | Font Families | Links |
| :--- | :--- | :--- | :--- | :--- |
| `webgl-gradient-saas-landing-page` | WebGL Gradient SaaS Landing Page | `#FBFAF8`, `#FFFFFF`, `#F3F1EE`, `#E6E2DC`, `#0E1525` | Instrument Sans, Inter, JetBrains Mono | [design/webgl-gradient-saas-landing-page.md](design/webgl-gradient-saas-landing-page.md) · [Demo](https://demo.vibefather.ai/1b3140e8-b296-4551-9fb2-bc60de751b4f/index.html) |
| `hot-air-balloon-rides-website` | Hot Air Balloon Rides Website | `#FFC9B3`, `#C9A8E0`, `#FFF9F3`, `#46365B`, `#EE8A63` | Cormorant Garamond, Jost Variable | [design/hot-air-balloon-rides-website.md](design/hot-air-balloon-rides-website.md) · [Demo](https://demo.vibefather.ai/df560261-d0e6-4351-acab-f8d7c719fae6/index.html) |

**Additional catalog templates (DESIGN.md pending fetch):**
- `perfume-product-page` — **Perfume Product Page** ([Demo](https://demo.vibefather.ai/df3cbeab-f022-4a31-bfa6-d7675f7d9fd9/index.html) · [Page](https://vibefather.ai/templates/perfume-product-page))
- `template-library-landing-page` — **Template Library Landing Page** ([Demo](https://demo.vibefather.ai/3e09db51-c28a-4a06-a5ab-699addbd2ab8/index.html) · [Page](https://vibefather.ai/templates/template-library-landing-page))
- `music-audio-visualizer` — **Music Audio Visualizer** ([Demo](https://demo.vibefather.ai/6b44b8bd-118d-4a64-8bb3-681074957785/index.html) · [Page](https://vibefather.ai/templates/music-audio-visualizer))

### Dark Tech (`dark-tech` — 10 templates)

- Tag page: https://vibefather.ai/tags/dark-tech | Downloaded `DESIGN.md`: 0 / 10

**Additional catalog templates (DESIGN.md pending fetch):**
- `database-schema-er-diagram-whiteboard` — **Database Schema ER Diagram Whiteboard** ([Demo](https://demo.vibefather.ai/bc63bd25-432a-449e-8a85-330c2fe6b1dd/index.html) · [Page](https://vibefather.ai/templates/database-schema-er-diagram-whiteboard))
- `handcrafted-kitchen-knife-forge` — **Handcrafted Kitchen Knife Forge** ([Demo](https://demo.vibefather.ai/83a79c7f-996c-499c-853e-795b1aafd66a/index.html) · [Page](https://vibefather.ai/templates/handcrafted-kitchen-knife-forge))
- `distributed-job-queue-cron-scheduler-ui` — **Distributed Job Queue Cron Scheduler UI** ([Demo](https://demo.vibefather.ai/3b1bc3ae-43a4-458d-8d25-1112b64b13bb/index.html) · [Page](https://vibefather.ai/templates/distributed-job-queue-cron-scheduler-ui))
- `open-source-repo-social-preview-studio` — **Open Source Repo Social Preview Studio** ([Demo](https://demo.vibefather.ai/2defd421-4f52-4b08-a822-c0532345702d/index.html) · [Page](https://vibefather.ai/templates/open-source-repo-social-preview-studio))
- `enterprise-data-lakehouse-pitch-deck` — **Enterprise Data Lakehouse Pitch Deck** ([Demo](https://demo.vibefather.ai/2022799e-f969-4a7a-b694-998a0912045d/index.html) · [Page](https://vibefather.ai/templates/enterprise-data-lakehouse-pitch-deck))

### Earthy (`earthy` — 6 templates)

- Tag page: https://vibefather.ai/tags/earthy | Downloaded `DESIGN.md`: 0 / 6

**Additional catalog templates (DESIGN.md pending fetch):**
- `landscaping-and-lawn-care-website` — **Landscaping and Lawn Care Website** ([Demo](https://demo.vibefather.ai/889cc2f9-852e-471e-b8e4-29766d492634/index.html) · [Page](https://vibefather.ai/templates/landscaping-and-lawn-care-website))
- `outdoor-urban-furniture-manufacturer` — **Outdoor Urban Furniture Manufacturer** ([Demo](https://demo.vibefather.ai/da0b351b-f916-4cdf-bfba-7982e2b99245/index.html) · [Page](https://vibefather.ai/templates/outdoor-urban-furniture-manufacturer))
- `houseplant-care-watering-app` — **Houseplant Care Watering App** ([Demo](https://demo.vibefather.ai/5f76b7d2-51da-497a-83af-3e749ec03deb/index.html) · [Page](https://vibefather.ai/templates/houseplant-care-watering-app))
- `dermatology-aesthetic-clinic-website` — **Dermatology Aesthetic Clinic Website** ([Demo](https://demo.vibefather.ai/9e0f036e-8454-46ba-acdc-08d401d239ca/index.html) · [Page](https://vibefather.ai/templates/dermatology-aesthetic-clinic-website))
- `b2b-wholesale-catalog-website` — **B2B Wholesale Catalog Website** ([Demo](https://demo.vibefather.ai/b5aa96d7-8afc-45cd-adec-d0fa5915bdf7/index.html) · [Page](https://vibefather.ai/templates/b2b-wholesale-catalog-website))

### Colorful (`colorful` — 5 templates)

- Tag page: https://vibefather.ai/tags/colorful | Downloaded `DESIGN.md`: 0 / 5

**Additional catalog templates (DESIGN.md pending fetch):**
- `draw-battle-simulator-game` — **Draw Battle Simulator Game** ([Demo](https://demo.vibefather.ai/3a770449-ae99-4794-91f7-f34aebc9a3ae/index.html) · [Page](https://vibefather.ai/templates/draw-battle-simulator-game))
- `spend-a-billion-dollars-game` — **Spend a Billion Dollars Game** ([Demo](https://demo.vibefather.ai/b93489a8-ce71-43bb-9a95-59cb23ad35eb/index.html) · [Page](https://vibefather.ai/templates/spend-a-billion-dollars-game))
- `vinyl-record-sleeve-label-studio` — **Vinyl Record Sleeve Label Studio** ([Demo](https://demo.vibefather.ai/e1212163-5396-431c-b7f6-0d7a0a6ee8c9/index.html) · [Page](https://vibefather.ai/templates/vinyl-record-sleeve-label-studio))
- `bento-milestone-metric-card-studio` — **Bento Milestone Metric Card Studio** ([Demo](https://demo.vibefather.ai/3a712062-404a-45b8-8bc2-0c2c8bb2e299/index.html) · [Page](https://vibefather.ai/templates/bento-milestone-metric-card-studio))
- `app-store-screenshot-mockup-studio` — **App Store Screenshot Mockup Studio** ([Demo](https://demo.vibefather.ai/692ff52d-c36b-4a6b-8f31-ceae6c0d16d4/index.html) · [Page](https://vibefather.ai/templates/app-store-screenshot-mockup-studio))

### Modern (`modern` — 5 templates)

- Tag page: https://vibefather.ai/tags/modern | Downloaded `DESIGN.md`: 0 / 5

**Additional catalog templates (DESIGN.md pending fetch):**
- `consumer-electronics-store` — **Consumer Electronics Store** ([Demo](https://demo.vibefather.ai/f7de7bf0-6beb-4e23-b512-8b1c6c88e915/index.html) · [Page](https://vibefather.ai/templates/consumer-electronics-store))
- `hospital-website` — **Hospital Website** ([Demo](https://demo.vibefather.ai/bac74a33-fde2-49bb-abca-d0e259eb59e3/index.html) · [Page](https://vibefather.ai/templates/hospital-website))
- `photonic-ai-interconnect-chip-deck` — **Photonic AI Interconnect Chip Deck** ([Demo](https://demo.vibefather.ai/af0ee2e9-eb55-4663-a8ba-f9ecc7d8ffb9/index.html) · [Page](https://vibefather.ai/templates/photonic-ai-interconnect-chip-deck))
- `offline-flight-boarding-pass-trip-wallet` — **Offline Flight Boarding Pass Trip Wallet** ([Demo](https://demo.vibefather.ai/5da2e8be-d6dc-4e46-b95c-0cfd83d2eae1/index.html) · [Page](https://vibefather.ai/templates/offline-flight-boarding-pass-trip-wallet))
- `app-store-screenshot-mockup-studio` — **App Store Screenshot Mockup Studio** ([Demo](https://demo.vibefather.ai/692ff52d-c36b-4a6b-8f31-ceae6c0d16d4/index.html) · [Page](https://vibefather.ai/templates/app-store-screenshot-mockup-studio))

### Pixel Art (`pixel` — 4 templates)

- Tag page: https://vibefather.ai/tags/pixel | Downloaded `DESIGN.md`: 0 / 4

**Additional catalog templates (DESIGN.md pending fetch):**
- `retro-desktop-os-portfolio` — **Retro Desktop OS Portfolio** ([Demo](https://demo.vibefather.ai/e411c82e-b135-4649-b865-c1384d5c5cdd/index.html) · [Page](https://vibefather.ai/templates/retro-desktop-os-portfolio))
- `virtual-pet-companion` — **Virtual Pet Companion** ([Demo](https://demo.vibefather.ai/a2c27a78-f8c4-45bc-b368-d5668767ab28/index.html) · [Page](https://vibefather.ai/templates/virtual-pet-companion))
- `arcade-game-studio-landing-page` — **Arcade Game Studio Landing Page** ([Demo](https://demo.vibefather.ai/2bd3687d-f73f-4118-a336-c77efb812591/index.html) · [Page](https://vibefather.ai/templates/arcade-game-studio-landing-page))
- `falling-sand-physics-toy` — **Falling Sand Physics Toy** ([Demo](https://demo.vibefather.ai/4c30de54-9132-4e54-b496-75065373cd98/index.html) · [Page](https://vibefather.ai/templates/falling-sand-physics-toy))

### Studio (`studio` — 4 templates)

- Tag page: https://vibefather.ai/tags/studio | Downloaded `DESIGN.md`: 0 / 4

**Additional catalog templates (DESIGN.md pending fetch):**
- `database-schema-er-diagram-whiteboard` — **Database Schema ER Diagram Whiteboard** ([Demo](https://demo.vibefather.ai/bc63bd25-432a-449e-8a85-330c2fe6b1dd/index.html) · [Page](https://vibefather.ai/templates/database-schema-er-diagram-whiteboard))
- `distributed-job-queue-cron-scheduler-ui` — **Distributed Job Queue Cron Scheduler UI** ([Demo](https://demo.vibefather.ai/3b1bc3ae-43a4-458d-8d25-1112b64b13bb/index.html) · [Page](https://vibefather.ai/templates/distributed-job-queue-cron-scheduler-ui))
- `api-webhook-inspector-replay-console` — **API Webhook Inspector Replay Console** ([Demo](https://demo.vibefather.ai/37b14ac6-6295-41f5-bcc3-12fc09305fc5/index.html) · [Page](https://vibefather.ai/templates/api-webhook-inspector-replay-console))
- `social-media-carousel-slide-designer` — **Social Media Carousel Slide Designer** ([Demo](https://demo.vibefather.ai/f2584341-702f-4627-9a86-9c4cbc85d624/index.html) · [Page](https://vibefather.ai/templates/social-media-carousel-slide-designer))

### Daylight (`daylight` — 3 templates)

- Tag page: https://vibefather.ai/tags/daylight | Downloaded `DESIGN.md`: 0 / 3

**Additional catalog templates (DESIGN.md pending fetch):**
- `first-person-ski-run-game` — **First-Person Ski Run Game** ([Demo](https://demo.vibefather.ai/8edde067-23c8-4ff0-a579-7bef876f99a5/index.html) · [Page](https://vibefather.ai/templates/first-person-ski-run-game))
- `gongfu-tea-brewing-timer-app` — **Gongfu Tea Brewing Timer App** ([Demo](https://demo.vibefather.ai/f2e06a19-2d34-490e-97dc-98e1af0825d8/index.html) · [Page](https://vibefather.ai/templates/gongfu-tea-brewing-timer-app))
- `coastal-tide-swell-planner-app` — **Coastal Tide Swell Planner App** ([Demo](https://demo.vibefather.ai/4086720e-9916-4971-9b14-2711ff45057a/index.html) · [Page](https://vibefather.ai/templates/coastal-tide-swell-planner-app))

### Futuristic (`futuristic` — 3 templates)

- Tag page: https://vibefather.ai/tags/futuristic | Downloaded `DESIGN.md`: 0 / 3

**Additional catalog templates (DESIGN.md pending fetch):**
- `particle-morph-3d-landing-page` — **Particle Morph 3D Landing Page** ([Demo](https://demo.vibefather.ai/abc2cbe9-f726-47c1-bd32-8272071d1bb8/index.html) · [Page](https://vibefather.ai/templates/particle-morph-3d-landing-page))
- `spatial-computing-os-keynote-deck` — **Spatial Computing OS Keynote Deck** ([Demo](https://demo.vibefather.ai/a1a283e8-62c2-440f-90c2-29817ebacff1/index.html) · [Page](https://vibefather.ai/templates/spatial-computing-os-keynote-deck))
- `liquid-glass-spatial-app-showcase` — **Liquid Glass Spatial App Showcase** ([Demo](https://demo.vibefather.ai/1be974cb-a5cb-44c3-997c-26905a835989/index.html) · [Page](https://vibefather.ai/templates/liquid-glass-spatial-app-showcase))

### Cinematic (`cinematic` — 2 templates)

- Tag page: https://vibefather.ai/tags/cinematic | Downloaded `DESIGN.md`: 0 / 2

**Additional catalog templates (DESIGN.md pending fetch):**
- `movie-promo-website` — **Movie Promo Website** ([Demo](https://demo.vibefather.ai/ae098322-41fe-4ca6-bdb3-a79d07f98efa/index.html) · [Page](https://vibefather.ai/templates/movie-promo-website))
- `3d-portal-worlds-journey` — **3D Portal Worlds Journey** ([Demo](https://demo.vibefather.ai/358dc16a-c6f4-4ff9-9080-7d8ad849a2f1/index.html) · [Page](https://vibefather.ai/templates/3d-portal-worlds-journey))

### Glassmorphism (`glassmorphism` — 2 templates)

- Tag page: https://vibefather.ai/tags/glassmorphism | Downloaded `DESIGN.md`: 0 / 2

**Additional catalog templates (DESIGN.md pending fetch):**
- `weather-forecast-app` — **Weather Forecast App** ([Demo](https://demo.vibefather.ai/dde3ed94-1f57-47db-ba84-1b321162e232/index.html) · [Page](https://vibefather.ai/templates/weather-forecast-app))
- `liquid-glass-spatial-app-showcase` — **Liquid Glass Spatial App Showcase** ([Demo](https://demo.vibefather.ai/1be974cb-a5cb-44c3-997c-26905a835989/index.html) · [Page](https://vibefather.ai/templates/liquid-glass-spatial-app-showcase))

### Japanese (`japanese` — 2 templates)

- Tag page: https://vibefather.ai/tags/japanese | Downloaded `DESIGN.md`: 0 / 2

**Additional catalog templates (DESIGN.md pending fetch):**
- `architectural-cedar-outdoor-sauna-studio` — **Architectural Cedar Outdoor Sauna Studio** ([Demo](https://demo.vibefather.ai/e73ccc00-6d9c-4fcf-9c7a-c56df85a1772/index.html) · [Page](https://vibefather.ai/templates/architectural-cedar-outdoor-sauna-studio))
- `architectural-matcha-tea-house-deck` — **Architectural Matcha Tea House Deck** ([Demo](https://demo.vibefather.ai/b50c56c4-848d-4cca-9bf8-5db5dc65f76d/index.html) · [Page](https://vibefather.ai/templates/architectural-matcha-tea-house-deck))

### Neon Dark (`neon-dark` — 2 templates)

- Tag page: https://vibefather.ai/tags/neon-dark | Downloaded `DESIGN.md`: 0 / 2

**Additional catalog templates (DESIGN.md pending fetch):**
- `voice-ai-contact-center-pitch-deck` — **Voice AI Contact Center Pitch Deck** ([Demo](https://demo.vibefather.ai/12c5f5c2-1f9a-4628-b0f4-f5f6b7924f8b/index.html) · [Page](https://vibefather.ai/templates/voice-ai-contact-center-pitch-deck))
- `music-festival-companion-mobile-app` — **Music Festival Companion Mobile App** ([Demo](https://demo.vibefather.ai/d2162bc7-92d2-46aa-803e-a0c26ccdd886/index.html) · [Page](https://vibefather.ai/templates/music-festival-companion-mobile-app))

### Vibrant (`vibrant` — 2 templates)

- Tag page: https://vibefather.ai/tags/vibrant | Downloaded `DESIGN.md`: 0 / 2

**Additional catalog templates (DESIGN.md pending fetch):**
- `annual-recap-story-card-studio` — **Annual Recap Story Card Studio** ([Demo](https://demo.vibefather.ai/7baf8d38-5375-465b-8ea1-92589a014dcb/index.html) · [Page](https://vibefather.ai/templates/annual-recap-story-card-studio))
- `music-festival-companion-mobile-app` — **Music Festival Companion Mobile App** ([Demo](https://demo.vibefather.ai/d2162bc7-92d2-46aa-803e-a0c26ccdd886/index.html) · [Page](https://vibefather.ai/templates/music-festival-companion-mobile-app))

