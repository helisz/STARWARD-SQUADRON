# STARWARD SQUADRON

> **Play Online (Web):** https://helisz.github.io/STARWARD-SQUADRON/  
> **Download Android APK (4.2 MB Online Shell — Always Up-to-Date):** https://github.com/helisz/STARWARD-SQUADRON/raw/main/apk/starward-squadron-online.apk

An arcade 3D sci-fi starfighter combat game inspired by *Ace Combat* and classic *Star Wars* dogfights. Built for instant browser play on mobile touchscreens, Xbox controllers, and desktop keyboards — plus a lightweight 4.2 MB Android Capacitor shell that automatically loads the latest GitHub Pages release.

---

## Tech Stack

- **3D Engine & Rendering**: [Three.js](https://threejs.org/) (`WebGL2`, `InstancedMesh` batching, custom `GLTFLoader` 3D ship/cockpit/flagship assets)
- **Custom Shaders & Post-Processing**:
  - Custom GLSL ACES filmic tone mapping, selective quarter-res bloom, anamorphic sun lens flare, boost chromatic aberration, and optional retro Bayer 4×4 dithering ([`PixelPipeline.ts`](src/render/PixelPipeline.ts))
  - World-space height-based atmospheric scattering & distance fog injector ([`AtmosphereShaders.ts`](src/render/AtmosphereShaders.ts))
  - Per-stage baked `PMREM` HDR-style environment reflections (Space, Daylight Desert, Dusk City) + texel-snapped `PCFSoftShadowMap` directional sun shadows
  - Sun-reactive Fresnel + specular glare 1P canopy glass shader & procedural tangent-space PBR normal/roughness maps
- **Physics & Collision**:
  - Spring-damped *Ace Combat*-style dynamic chase/cockpit camera with G-force inertia & aerodynamic micro-buffet
  - Exact Z-bucketed triangle-mesh surface collider ([`MeshCollider.ts`](src/render/MeshCollider.ts)) for the Dreadnought flagship (zero invisible air walls)
  - Shared procedural dune heightfield & city skyscraper/skybridge AABB collision volumes
- **Procedural Audio**: Zero-dependency Web Audio API synthesizer ([`AudioEngine.ts`](src/audio/AudioEngine.ts)) generating engine thrust, blasters, lock-on ticks, proximity-scaled missile alerts, EMP blasts, and explosions
- **Frontend & Build**: TypeScript 5, Vite 6, self-hosted `@fontsource/chakra-petch` & `@fontsource/jetbrains-mono`
- **Mobile & Distribution**: [Capacitor](https://capacitorjs.com/) Android thin online shell (`sensorLandscape`, sticky immersive fullscreen, `FLAG_KEEP_SCREEN_ON`) + automated GitHub Actions deployment to GitHub Pages

---

## Operations (Campaign Stages)

Each operation features **5 escalating combat waves** — progressing from interceptor squadrons and missile gunboats to aggressive **Elite Aces** (Waves 3–5), culminating in a multi-stage **Dreadnought Flagship Boss** battle (Shield Domes → Turret Array → Reactor Core):

1. **OPERATION 01 — VANGUARD BELT (Deep Space)**  
   Dogfight across an asteroid field beneath a ringed gas giant, clustered starfield, and spiral galaxies.
2. **OPERATION 02 — SUNBURST CANYON (Daylight Twin-Sun Desert)**  
   Wide `1.8 km × 1.8 km` sunlit desert canyon with wind-carved sand dunes, sandstone cliffs, natural arches, a static outpost, low-altitude sand kick-up trails, a distant crashed Dreadnought landmark, and a hovering Dreadnought flagship overhead.
3. **OPERATION 03 — ECLIPSE CITADEL (Dusk Megacity)**  
   Twilight *Coruscant*-style skyscraper metropolis with 5 distinct architectural tower archetypes, illuminated multi-level ground highways & 340 hover-speeder traffic streams, solid skybridges you can fly under or over, **12 active destructible rooftop AA turrets**, and an overhead Dreadnought.

---

## Gameplay Features

- **Ace Combat Flight Modes (Quick-Switch on HUD)**:
  - **NOVICE**: Horizon-stabilized steering — horizontal input turns and auto-banks, automatically leveling wings when released.
  - **EXPERT**: Full 360° roll + pitch aerobatics — bank hard and pull back for high-G turns, loops, and inverted flight.
  - **LVL (Auto-Level)**: One-tap HUD button (or `L` key) smoothly levels pitch and roll parallel to the horizon while preserving your heading.
- **Dual Camera Perspectives**:
  - **1P Cockpit View**: Custom 3D cockpit model with high-FOV depth extension, sun-glare canopy glass, and a live interactive 3D instrument display (tap `BAL / WPN / SHD / ENG` directly on the console).
  - **3P Chase View**: Spring-damped dynamic camera with *Star Fox*-style 360° backflip somersault framing.
- **Combat Systems**:
  - **Evasive Roll & Somersault**: 4-directional evasive roll (left/right barrel roll, up/down 360° backflip loop) that vents weapon heat, shatters incoming missiles, and deflects enemy bolts.
  - **Energy Distribution**: Shift power on the fly between `BAL` (Balanced), `WPN` (Weapons), `SHD` (Shields), and `ENG` (Engines).
  - **Inter-Wave Upgrades**: Pick 1 of 3 tactical upgrade cards after every cleared wave (`RAPID BLASTER`, `SHIELD BOOST`, `MISSILE POD`, `VECTOR THRUST`, `EMP OVERDRIVE`).
  - **Difficulty Modes**: `EASY` (`-50%` damage taken; terrain/building impacts bounce instead of instant crash), `NORMAL` (standard; terrain/building crash explodes), `HARD` (`+35%` damage taken).

---

## Controls

Switch between **TOUCH** and **GAMEPAD** in `SETTINGS` (touch UI remains clickable even in gamepad mode; full Xbox controller UI menu navigation is supported across all menus and modals):

| Action | Touch | Xbox Gamepad | Keyboard |
| :--- | :--- | :--- | :--- |
| **Steer / Roll & Pitch** | Left Virtual Stick | Left Stick (`LS`) | `W A S D` / Arrow Keys |
| **Throttle** | Left Throttle Slider | Right Stick Y (`RS`) | `E` / `Q` |
| **Primary Blaster** | `FIRE` Button | `RT` | `Space` |
| **Homing Missile** | `MSL` Button | `RB` | `F` |
| **Afterburner Boost** | `BST` Button | `LT` | `Shift` |
| **Drift / Brake** | `DRF` Button | `LB` | `X` |
| **Evasive Roll / Loop** | `ROLL` Button | `A` | `R` |
| **EMP Pulse** | `EMP` Button | `X` | `G` |
| **Toggle 1P / 3P View** | `VIEW` Button | `L3` (Press Left Stick) / `Y` | `V` |
| **Power Preset** | Cockpit Panel / HUD | `D-Pad` | `1` `2` `3` `4` |
| **Level Horizon** | `LVL` Button | — | `L` |
| **Pause / Back** | `II` Button | `Start` / `B` | `Esc` / `P` |

---

## Local Development

```bash
npm install
npm run dev        # Start local Vite dev server
npm run build      # TypeScript check + production build (dist/)
npm run android:apk # Rebuild lightweight 4.2 MB Android online shell APK
```
