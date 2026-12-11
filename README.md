<p align="center"><img src="desktop/build/icon.png" width="96" alt=""></p>

# Battery Strip Calculator

**EN** · Battery-pack conductor calculator. Enter your pack (SxP, cells), the continuous and peak current and the strip or wire you have, and it tells you the minimum cross-section with no bottleneck — how many layers of your strip, or which AWG — with every formula shown step by step.

**ES** · Calculadora de conductores para packs de baterías. Metes el pack (SxP, celdas), la corriente continua y de pico y la tira o cable que tienes, y te dice la sección mínima sin cuellos de botella — cuántas capas de tu tira o qué AWG — con toda la matemática desglosada.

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

**Limitations / Limitaciones:** weld contact resistance is not included; cell resistance is nominal (higher when cold or near empty); `h` is the biggest uncertainty (≈6 closed pack, ≈12 open air, 30+ with airflow). This is an engineering estimate, not a safety certification.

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
App.tsx                 UI (Inputs / Result / Math) and language selector
src/calc/engine.ts      Calculation engine and step-by-step breakdown
src/calc/materials.ts   Materials, cell formats, AWG table
src/calc/format.ts      Number formatting (locale decimal separator)
src/i18n/               Dictionaries (es, en, fr, de, pt, it)
src/ui/                 Controls and theme
tests/engine.test.ts    Tests
desktop/                Electron wrapper, self-contained web build, packaging config
```

## License

[MIT](LICENSE) © 2026 Dabelu
