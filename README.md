<p align="center"><img src="desktop/build/icon.png" width="96" alt=""></p>

# Battery Strip Calculator

**EN** · Battery-pack conductor calculator. Enter your pack (SxP, cells), the continuous and peak current and the strip or wire you have, and it tells you the minimum cross-section with no bottleneck — how many layers of your strip, or which AWG — with every formula shown step by step. Since 1.1 it also includes a database of tabless cells and tells you how many weld pairs each cell needs, and where, so the welds are not the bottleneck.

**ES** · Calculadora de conductores para packs de baterías. Metes el pack (SxP, celdas), la corriente continua y de pico y la tira o cable que tienes, y te dice la sección mínima sin cuellos de botella — cuántas capas de tu tira o qué AWG — con toda la matemática desglosada. Desde la 1.1 incluye además una base de datos de celdas tabless y te dice cuántos pares de puntos necesita cada celda, y dónde, para que las soldaduras no sean el cuello de botella.

Android · iOS · Windows · Linux — English, Español, Français, Deutsch, Português, Italiano.

## Download / Descarga

[**Releases**](https://github.com/Dabelu/BatteryStripCalculator/releases/latest)

| | |
|---|---|
| **Windows** | `BatteryStripCalculator-x.y.z-portable.exe` — portable, no install. Not code-signed: SmartScreen will warn the first time (*More info → Run anyway*). / Portable, sin instalar. Sin firmar: SmartScreen avisará la primera vez (*Más información → Ejecutar de todas formas*). |
| **Linux** | `BatteryStripCalculator-x.y.z-x86_64.AppImage` — `chmod +x` and run. Without FUSE 2: `--appimage-extract-and-run`. |
| **Android / iOS** | Run it with Expo Go (see *Development*) or build your own install with EAS. / Con Expo Go (ver *Desarrollo*) o compilando con EAS. |

## What it calculates / Qué calcula

It finds the minimum thickness (strip) or diameter (wire) of the main material that meets **all three** criteria, and keeps the largest:

1. **Continuous thermal.** The Joule heat per metre `I²·R′(Tmax)` must be removed without exceeding the maximum temperature:
   - convection + radiation through the surface: `h·p·(T − Ta)`;
   - *welded to cells* mode: also conduction along each span between welds into the cells (heat sink at `Tc`). For a span of length `l` with uniform generation and ends at `Tc`: `T_max − Tc = q′·l² / (8·k·A)`, i.e. a conductance `K′ = 8·Σ(k·A) / l²`.
   - Closed forms shown in the app: free strip `t² + w·t − I²ρ/(2·w·h·ΔT) = 0`; free wire `d³ = 4·I²·ρ / (π²·h·ΔT)`; welded strip, conduction only `t = (I·l/w)·√(ρ / (8·k·ΔTc))`.
2. **Peak thermal.** First-order model `C′·dT/dt = I²·R′ − H·(T − T_ref)` from the continuous equilibrium: `T(t) = T∞ + (T₀ − T∞)·e^(−t/τ)`, `τ = C′/H`.
3. **Bottleneck.** The resistance of the current path must not exceed `k %` of the internal resistance of the pack's cells, `R_pack = S·R_cell / P`. Path length estimated as `L = (S − 1)·(Ø + gap) + L_extra`, or entered by hand.

Resistivity is temperature-corrected, `ρ(T) = ρ₂₀·(1 + α·(T − 20))`. An optional fixed extra layer (e.g. the 0.1 mm stainless of a copper/steel sandwich) adds conductance, thermal mass and conduction in parallel. Materials: copper, pure nickel, nickel-plated steel, stainless 304, aluminium, brass (`src/calc/materials.ts`).

With that minimum it recommends a number of layers of your strip (or AWG / mm² for wire) and checks the result: resistance, % of the cells' resistance, voltage drop, losses, equilibrium and end-of-peak temperatures, current density.

### Tabless cells / Celdas tabless

The *Cells* tab lists 25 tabless (full-tab) lithium-ion cells — 18650, 21700 and 46xx — from Ampace, EVE, Tenpower, Reliance, BAK, Highstar, Samsung SDI, Amprius and Tesla, with capacity, AC and DC resistance, currents, weight, size and a link to every source. Data compiled in December 2026 (`src/calc/cells.ts`):

- anything a source does not publish stays empty. The exceptions are voltage (3.6 V if not given) and size (the format's nominal size, shown with ≈);
- the current a cell can hold **without** a temperature cut-off and the higher **temperature-limited** figure are kept apart, because makers mix them;
- cells we could not confirm as tabless are left out (Molicel P45B / P50B, Great Power 50Q / 60Q, Linkdata 50T / 60P / 65P, Lishen 50PT, Tenpower 50SG).

Corrections with a datasheet are welcome: open an issue or a pull request.

### Welds / Soldaduras

The *Welds* tab finds the fewest pairs of spots per terminal that keep both welds under a set share of the cell's own resistance (5 % by default):

- **Resistance of a terminal with `n` pairs:** `R(n) = R₁·n^(−b)`, fitted to [4-wire tests on Ampace JP40 cells](https://forum.esk8.news/t/the-unofficial-spot-weld-resistance-testing-and-discussion-thread/91305) by SternWake (August 2026). The added resistance he measured per cell is split evenly between the two terminals:

  | first layer on the cell | 1 pair | 2 | 3 | 4 | fit |
  |---|---|---|---|---|---|
  | copper 0.20 mm + stainless 0.10 mm | 0.19 mΩ | 0.14 | 0.075 | 0.06 | `0.19·n^−0.84` |
  | bare copper 0.15 mm | 0.375 | 0.30 | 0.215 | 0.18 | `0.375·n^−0.52` |
  | nickel 0.15 mm | 1.415 | 1.165 | 0.99 | 0.825 | `1.42·n^−0.39` |

- **Other thicknesses and materials:** `R₁ ∝ (ρ/t)^0.75`.
- **Position:** a finite-difference model of two sheets (0.3 mm steel can bottom and the strip) joined only at the spots. If the factory laser weld is near the rim, bunching the spots in the centre adds about 0.07 mΩ at the negative and 0.04 mΩ at the positive.
- **Hot spot:** `ΔT ≈ V² / (8·L·T)`, with `L = 2.44·10⁻⁸ V²/K²`.
- You can enter the resistance of your own weld to replace the reference.

These are one hobbyist's measurements with a 1 kHz meter. They are good enough to size a pack, not to certify one: measure your own welds.

**Limitations / Limitaciones:** weld resistance is not part of the strip sizing (see *Welds*); cell resistance is nominal (higher when cold or near empty); `h` is the biggest uncertainty (≈6 closed pack, ≈12 open air, 30+ with airflow). This is an engineering estimate, not a safety certification.

## Development / Desarrollo

```bash
npm install
npx expo start          # scan the QR with Expo Go (Android / iOS)
npx expo start --web    # in the browser
npm test                # engine tests (numerical solver vs closed forms, all languages)
npm run typecheck
```

Desktop (Electron):

```bash
cd desktop
npm install
npm run dist            # web export + Windows portable .exe + Linux AppImage → ../dist-desktop/
npm run web && npm start   # run without packaging
```

The `.exe` icon and version info are written by `desktop/scripts/after-pack.cjs` with `resedit` (pure JS), so the Windows build also works from Linux without wine. Pushing a `vX.Y.Z` tag, or publishing a release on GitHub, builds both and attaches them to the release (`.github/workflows/release.yml`).

Mobile installers with EAS: `npx eas-cli@latest build -p android --profile preview` (APK) / `-p ios` (needs an Apple Developer account).

### Translations / Traducciones

One file per language in `src/i18n/`. `en.ts` is the reference type: if another language misses a key, TypeScript fails. To add a language, copy `en.ts`, translate it and register it in `src/i18n/index.ts`. The app follows the system language and can be switched from the top-right selector.

### Layout

```
App.tsx                 UI (Cells / Inputs / Result / Welds / Math) and language selector
src/calc/engine.ts      Calculation engine and step-by-step breakdown
src/calc/materials.ts   Materials, cell formats, AWG table
src/calc/format.ts      Number formatting (locale decimal separator)
src/i18n/               Dictionaries (es, en, fr, de, pt, it)
src/ui/                 Cells and Welds screens, controls and theme
src/calc/cells.ts       Tabless cell database and sources
src/calc/weld.ts        Weld resistance, pairs per terminal and spot layout
tests/                  Tests
desktop/                Electron wrapper, self-contained web build, packaging config
```

## License

© 2026 Dabelu. [All rights reserved](LICENSE). You may download the app and use it for free for personal use.
