# Testing

## Run the current suite

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Install Playwright Chromium once per required browser version. The E2E config
starts or reuses Vite on 127.0.0.1:5173. The production spec serves the built
`dist/` separately on 127.0.0.1:5178 under `/PictureToDots/`. Build before running
the full suite or that spec. To focus a run, pass a path, for example
`npm test -- tests/face-blur.test.ts` or
`npm run test:e2e -- tests/e2e/background-controls.spec.ts`.

The verified application baseline is commit `5331741` on `origin/main`
(2026-11-23). **52 unit tests, the production build, and 22 Chromium scenarios
passed**. The Pages deployment result was intentionally left unverified at the
user's request. Earlier runs are recorded in [HISTORY](HISTORY.md). Browser results and private proof files belong outside version
control. The examples spec rewrites the tracked procedural outputs in
`examples/`, including timestamps. Review the diff and keep only intentional
example changes.

## Coverage map

| Area                                             | Unit tests                                                                                                                         | Browser specs under `tests/e2e/`                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color, region edits, physical output and backups | `tests/core.test.ts`, `tests/paper.test.ts`                                                                                        | `studio.spec.ts` checks full workflow, merged-region restoration through Strategies, and all exports. `examples.spec.ts` regenerates four procedural studies in both modes.                                                                                                                                                                                     |
| Framing, feature priorities and local inference  | `tests/features.test.ts`                                                                                                           | `editing.spec.ts` checks 1× crop controls, source-space brushes and unchanged upload bytes through backups. `vision.spec.ts` checks face/object/classifier inference, blank input, missing models, cancellation, and outbound-request blocking.                                                                                                                 |
| Adaptive geometry and palette identity           | `tests/dots.test.ts`, `tests/core.test.ts`                                                                                         | `adaptive.spec.ts` checks 60-color matching and keys, stable symbols and manual edits, exact geometry after reopening/backup, and explicit legacy upgrade.                                                                                                                                                                                                      |
| Portrait and subject detail                      | `tests/features.test.ts`, `tests/dots.test.ts`, `tests/subject-simplify.test.ts`, `tests/paper.test.ts`, `tests/face-blur.test.ts` | `portrait.spec.ts` and `subject.spec.ts` check Strategies comparisons, PDFs, explicit upgrades and Undo/Redo. `background-controls.spec.ts` covers the independent controls and legacy fallback.                                                                                                                                                                |
| Physical paper size                              | `tests/core.test.ts`                                                                                                               | `page-size.spec.ts` checks 5 × 7 in, US Letter, Custom and 8 × 10 in controls, held grid/color/dot limits, exact 576 × 720 pt PDF output for 8 × 10, and saved settings after reload.                                                                                                                                                                           |
| Home, notebooks and offline install resources    |                                                                                                                                    | `workspace.spec.ts` checks notebook migration, creation and deletion, stale tabs, crop-driven step progression, fitting at 1440 × 1000 / 1280 × 720 / 1024 × 768 and mobile controls at 390 × 844. `production.spec.ts` covers subpath assets, CSP-compatible inference, offline Home/studio, standalone manifest and icon metadata, and cached face inference. |

Background controls coverage holds the source, palette assignments and foreground
geometry fixed during reduction-only changes. It checks recoloring through
slider round trips and reload, removes incompatible edits, and exercises mode and
presentation changes during processing. Unit tests validate imported reduction
values and last-stroke precedence for explicit Preserve and Simplify in a rotated
crop. Separate physical-layout regressions verify deterministic placement,
minimum/maximum sizes, true circle and label spacing, safe bounds, legacy
geometry, and stable portrait ridge IDs across size changes.

The public inference fixtures and their licenses are in the [fixture
inventory](../tests/fixtures/README.md). The astronaut detects one face and a
duplicated close-crop composite detects two. Chelsea is detected as a cat. The
rocket classifier incorrectly suggests a drilling platform. Monitored runs saw
zero outbound HTTP requests, and worker guard tests exercise string, URL, and
Request inputs. Sideways coordinate mapping is covered separately.

## Visual evidence and reproduction

- Historical Poppler review covered adaptive flower/portrait templates and
  colored pages, all four 60-color key pages, and three strategy comparison PDF
  pages. No clipping or overlap was observed in the reviewed files. The full
  portrait at 24 columns/four colors had poor face detail and an eye-spacing
  warning. To render locally, use `pdftoppm -r 150 -png input.pdf /tmp/proof`.
  If fontconfig fails on this host, point `FONTCONFIG_FILE` at a temporary
  configuration that includes `/System/Library/Fonts` and a writable cache
  directory under `/tmp`.
- The earlier portrait proof rounds include eight private matched V2 cases and
  14 final V3 cases (8 private, 4 astronaut, 2 cat), plus independent stress
  checks for large pages, imported 750 × 1056 evidence, 0.5 mm dots and legacy
  labels. See [portrait proofs](PORTRAIT_SIMPLIFICATION.md) and
  [portrait detail experiments](PORTRAIT_DETAIL_EXPERIMENTS.md).
- Current public Subject Silhouette comparison output is written to ignored
  `test-results/subject-public-comparison.png`. Private screenshots and proofs
  stay untracked, and earlier temporary files may no longer exist. See
  [subject behavior and controls](SUBJECT_SIMPLIFICATION.md).
- With `npm run dev` running, use
  `node scripts/recognition-research.mjs --arms scripts/research/face-arms.json`
  to compare prepared tones, ink fields and final dots at held settings. The
  glasses overlays are synthetic; see the [blur-first experiments](RECOGNITION_RESEARCH.md).
  The same harness can freeze sampling across paper sizes, and its rejected
  contour retry can be reproduced using an isolated overlay. See the
  [page-size runs](PAGE_SIZE_RESEARCH.md) and [contour trial](CONTOUR_RESEARCH.md).

- The brush pass reran all 52 unit tests, the production build and all 22
  Chromium scenarios on the same application baseline. Its research harness
  ran 40 arms through prepared tones, worker ink matching, final dots and PDF
  export. See [Importance Brush Research](IMPORTANCE_BRUSH_RESEARCH.md) for
  settings, archived alternatives and the exact replay command.

## Manual verification

- Print at actual size and proof all 60 symbols at the smallest chosen diameter.
  Confirm the marker tips can reproduce the range and check actual ink, paper
  and show-through. Chart-image RGB values are approximate. Use the local
  print-and-sample calibration workflow in [PALETTE](PALETTE.md).
- Safari, Firefox and actual iPhone/iPad installation still need manual checks.
  Follow the device checklist in [INSTALL](INSTALL.md).
- Broader real profile, eyewear, lighting, group, flower and landscape photos
  need review. The composite exercises detection count. Rendered PDFs and the
  synthetic glasses experiments establish specific layout and algorithm behavior.
  User acceptance of photographic likeness remains open.
