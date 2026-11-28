# Architecture

PictureToDots is a static React/TypeScript/Vite app for GitHub Pages. Source
photos, inference, matching and export stay in the browser. The app needs no
accounts, API keys or inference service.

## Source map

| To change                                                | Start here                                                                                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Notebook library, navigation and studio steps            | `src/Home.tsx`, `src/StepPanel.tsx`, `src/main.tsx`, [workspace behavior](WORKSPACE.md)                                                   |
| Crop geometry, editing and sampled inputs                | `src/crop.ts`, `src/CropEditor.tsx`, `src/input.ts`, `src/samples.ts`                                                                     |
| Subject detection, model fallback and coordinate mapping | `src/analysis.ts`, `src/analysis.worker.ts`, `src/saliency.ts`, `public/vision/model-worker.js`                                           |
| Feature controls, masks and prepared tones               | `src/features.ts`, `src/ImportanceEditor.tsx`, `src/portrait.ts`, `src/subject-simplify.ts`, `src/face-blur.ts`                           |
| Marker matching, regions and worker strategy runs        | `src/processing.ts`, `src/color.ts`, `src/processor.worker.ts`                                                                            |
| Physical layout and rendering                            | `src/dots.ts`, `src/free-dots.ts`, `src/render.ts`, `src/export.ts`, [layout versions](ADAPTIVE_LAYOUT.md)                                |
| Marker identity and glyphs                               | `src/palettes.json`, `src/symbols.ts`, `src/reference-symbols.json`, `src/MarkerGlyph.tsx`, [palette provenance](PALETTE.md)              |
| Strategy comparisons, cache and edit history             | `src/StrategyComparison.tsx`, `src/main.tsx` (`variantKey`, processing effect, project editing)                                           |
| Backups, validation and IndexedDB                        | `src/types.ts`, `src/subject-types.ts`, `src/storage.ts`                                                                                  |
| Subpath build, offline and install                       | `vite.config.ts`, `scripts/service-worker.mjs`, `public/manifest.webmanifest`, `.github/workflows/deploy.yml`, [installation](INSTALL.md) |

## Source, coordinates and geometry

1. Keep the original upload bytes alongside a local normalized working image.
   Crop, rotation and brush edits affect metadata and derived samples. The
   suggested crop enters review before replacing the accepted framing.
2. Store detected boxes, facial points and importance brush points in normalized
   **unrotated source** coordinates. Store `Project.framing` center/zoom in
   **rotated source** coordinates. The accepted `cropRect` can extend outside
   0–1 for white margins. `cropPoint` rotates and maps to crop space.
   `unrotatePoint` maps rotated coordinates back to source space when sampling
   the analysis maps. `legacyFrame` interprets saved `crop/cropX/cropY` values.
3. `prepareInput` samples the accepted crop and rotation into baseline pixels and
   a bounded higher-resolution buffer. The worker produces regular artwork
   assignments and, for dots, an optional detailed color/importance field.
   Difficulty and priority leave the selected grid width and physical dot limits
   alone. Page aspect ratio derives the sampling height and affects framing.
4. Print geometry uses points (72 per inch). `dotMarks` derives positions and
   footprints from unedited saved artwork. Regular and adaptive v1 marks use
   source-cell IDs. Adaptive v2/v3 marks have independent stable IDs and
   underlying source-cell/color references. Preview, PDF, SVG, PNG, comparison
   and notebook exports use shared geometry.

## Processing and detail fields

Color Accuracy matches baseline samples. Feature-aware priorities derive
importance and edges in the prepared crop, use measured detail to weight palette
selection and preserve local structure, and flag protected regions below the
preferred fill area. The detailed field reuses the artwork's selected physical
ink palette. Paper is represented separately from marker colors. Full-set
matching bypasses subset pruning when the budget covers enabled markers.

Portrait Simplification uses detected face neighborhoods and observed contrast.
New artwork may include `dotField.portraitV3` with a high-resolution evidence map
and regular-grid facial tone mask. The adaptive packer reserves supported small
ridge marks and applies 0.45 mm whitespace between supported detail pairs. The
tone mask limits similar-ink support for ordinary marks. V1/V2 evidence and
geometry retain their versioned placement rules. Ridge IDs use a fixed namespace
independent of the candidate-attempt budget. See the [portrait proof
record](PORTRAIT_SIMPLIFICATION.md) and [V3 detail
experiments](PORTRAIT_DETAIL_EXPERIMENTS.md).

Subject Silhouette blends measured connected neutral regions and applies a
face-box Gaussian blur, controlled by Texture removal, that retains broad
connected dark measurements. Sampling stays symmetrical and crop-local, and blur
feathers at face boundaries. Prepared tones and retained evidence feed both
palette weighting and high-resolution placement. The source-space brush
raster tracks explicit Preserve as `manualKeep` separately from inferred
`protected` feature pixels and the `suppressed` mask. Explicit Preserve bypasses
face blur. In overlaps the last stroke sets the manual keep/suppression state.
Simplify lowers importance and clears protection in its painted area.

For Subject Silhouette dot work with adaptive v3 and `backgroundQuietV1`, the UI
shows separate **Background tone smoothing** and **Background dot reduction**
controls. Smoothing uses `backgroundSimplification` during preparation. The worker
weights estimated background coverage by
`sqrt((backgroundDotReduction ?? backgroundSimplification) / 100)`. The
v3 packer uses the stored map after physical packing, preserving foreground
geometry. Older art without the field keeps its geometry until the user
explicitly applies a Strategies update. Strict near-white paper matching and a
mild neutral-ink preference apply in the dot passes. Line Art remains segmented
art. See [subject behavior](SUBJECT_SIMPLIFICATION.md) and the deferred
[illustrated line-art design](LINE_ART_REFERENCE.md).

## Edits, cached variants and persistence

- Manual artwork edits live separately from source pixels and artwork
  assignments. The mode-variant key combines project/source identity, relevant
  settings, adaptive-field requirement, marker IDs/hex/enabled state and framing.
  Analysis and strokes matter for feature-aware priorities. Color Accuracy
  excludes that unused input. Presentation changes reuse processing where the
  required field is already available.
- Strategies samples the accepted source and can compute previews while keeping
  active completed artwork and merged regions. Explicitly applying a preview
  replaces the artwork through edit history. Reopen and mode restore reuse saved
  artwork and manual edits when the variant key matches. Reduction-only changes
  carry recoloring forward when regenerated artwork data matches after excluding
  diagnostics and the reduction map. A mismatch clears incompatible edits and
  shows a notice.
- Marker names, physical numbers and symbols resolve for rendering through
  `editedArt` and are excluded from marker matching identity. Metadata changes
  update history snapshots so a recoloring Undo preserves the entered code.
  Full-set output supports 60 colors, paginated keys and wrapped legends. Page
  guards account for label footprints, legends and remaining artwork area.
- IndexedDB `paper-pigment` stores projects keyed by ID and preferences for
  palette/notebook state. Version-1 JSON accepts legacy defaults and validates
  optional nested fields including framing, strokes, analysis, original bytes,
  diagnostics and detailed artwork. Missing layout defaults to regular. Missing
  version on adaptive work restores v1. Existing custom palettes and saved
  projects retain their marker choices. Quota failures must stay visible,
  especially when retaining large original images and the detailed field.

## Workers, privacy and deployment

Use workers for pixel processing and vision. Transfer job pixel buffers, cancel
obsolete work and ignore stale responses. Local vision first computes generic
saliency, then tries same-origin models on demand. Missing/unavailable models
use saliency. Sideways/undetected faces can trigger an inference retry on a
rotated view. A retry is adopted only if it detects more faces than the current result;
landmarks map back into unrotated source coordinates. Face `confidence` stores
the configured 0.6 detection/presence threshold because the SDK supplies no
per-face score. Detection is probabilistic, and these fields establish neither
semantic segmentation nor a likeness score.

The MediaPipe 1.2.3 blob classic-worker bootstrap inherits the restrictive
production CSP. Its fetch guard blocks non-origin requests before the SDK
imports. Runtime assets are self-hosted. The service worker caches the app shell
and install resources, and uses `waitUntil` for lazy model-cache writes. Build
and verify the `/PictureToDots/` subpath using the [test suite](TESTING.md).
