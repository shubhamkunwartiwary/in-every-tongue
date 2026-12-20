# In Every Tongue

A three-dimensional rose grown from the words **“I love you”** in 117 languages.

Every petal, leaf and stem is generated in code. Pink petals are curved surfaces printed with real phrases, wrapped in a fine luminous wire mesh. A mint type-covered stem and leaves hold the bloom. Drag to turn the rose from any angle, scroll or pinch to move closer, fold it back into a bud, or replay the opening flight.

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
| --- | --- |
| Drag | Turn the rose in any direction |
| Scroll / pinch | Move closer or pull back |
| `Space` or **Fold the rose** | Close the petals into a bud or open them again |
| `R` or **Replay** | Replay the opening camera flight and bloom |

Touching the flower during the opening hands control straight to you. After seven quiet seconds, the camera drifts slowly around the bloom again. The page respects reduced-motion settings.

## How it is built

- **Vite + React 19** for the page shell and overlay.
- **Three.js** for the scene, materials and post-processing.
- `src/data/languages.js` — 117 real translations with script and direction metadata.
- `src/three/typography.js` — seeded canvas textures for petals, leaves, stem and floating phrases.
- `src/three/petals.js` — 52 procedural petals in eight rings, vein mesh, spring-chased bloom and per-petal sway.
- `src/three/stem.js` — curved stem, four text leaves, sepals and wind sway.
- `src/three/atmosphere.js` — lights, floating phrases, pollen, and bloom post-processing.
- `src/three/motion.js` — intro camera arc, bloom choreography, auto-orbit and mouse handoff.
- `src/three/createExperience.js` — connects the modules, responsive framing and render loop.
- `src/App.jsx`, `src/styles.css` — interface, phrase ticker, loader and responsive layout.

Textures are drawn on canvas, so no image assets are downloaded. Fonts (Cormorant Garamond and Manrope) are bundled locally through Fontsource. Scripts not covered by those fonts fall back to the operating system’s script fonts.

## Notes

“Every language” here means 117 widely and less widely spoken languages, chosen to cover every major writing system. The typographic rose uses each phrase as material; some petal faces only show the phrases that fit their surface.
