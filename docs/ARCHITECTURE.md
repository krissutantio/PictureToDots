# Architecture map

## Entry points

| Concern                             | Files                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| Home library / step flow            | `src/Home.tsx`, `src/StepPanel.tsx`, [WORKSPACE](WORKSPACE.md)                  |
| React studio/navigation/state       | `src/main.tsx`, `src/types.ts`                                                  |
| Crop geometry and editor            | `src/crop.ts`, `src/CropEditor.tsx`                                             |
| Source sampling/original retention  | `src/input.ts`, `src/samples.ts`                                                |
| Subject orchestration               | `src/analysis.ts`, `src/analysis.worker.ts`, `src/saliency.ts`                  |
| Local model inference               | `public/vision/model-worker.js`, model files in the same folder                 |
| Feature importance/preprocessing    | `src/features.ts`, `src/ImportanceEditor.tsx`, `src/subject-types.ts`           |
| Palette/segmentation/print geometry | `src/processing.ts`, `src/processor.worker.ts`                                  |
| Strategy comparison                 | `src/StrategyComparison.tsx`                                                    |
| Adaptive mark packing               | `src/dots.ts`, `src/free-dots.ts` (shared physical geometry, versioned packing) |
| Rendering/downloads                 | `src/render.ts`, `src/export.ts`                                                |
| Persistence/import validation       | `src/storage.ts`                                                                |
| Deployment/offline                  | `vite.config.ts`, `scripts/service-worker.mjs`, `.github/workflows/deploy.yml`  |

## Coordinate contracts

- Detected boxes, facial points and importance brush points use normalized **unrotated source** coordinates (0–1). Never store these in preview CSS pixels.
- `Project.framing` uses center/zoom in the **rotated source** coordinate system. `cropRect` returns normalized crop dimensions; white-margin framing may extend outside 0–1.
- `cropPoint` rotates a source point, then maps it into the accepted crop. `unrotatePoint` reverses that mapping for importance sampling.
- `Settings.crop/cropX/cropY` are legacy fields. `legacyFrame` preserves old saved projects; new UI uses `framing`.
- Print geometry is points (72/inch). The processing raster remains regular. `Settings.dotLayout` explicitly selects regular/staggered marks or deterministic adaptive placement; conversion priority never selects a layout or changes resolution. Version-2 adaptive centers have independent stable IDs plus a source-cell/color reference; legacy centers refer to source cell IDs and use physical points from the same `dotMarks` helper in SVG/PNG/PDF. Layout uses unedited saved artwork, so recoloring cannot move it. See [ADAPTIVE_LAYOUT](ADAPTIVE_LAYOUT.md).

## Data flow

Upload → retain original bytes + normalized local image → subject analysis → suggested crop review → prepareInput (rotation/crop, baseline grid and higher-resolution buffers) → processing worker → SVG/PDF/export.

Color Accuracy uses the existing baseline pipeline. Other priorities preprocess higher-resolution pixels before reduction, compute importance/edge maps, weight palette selection and structural luminance decisions, and protect critical measured regions from cleanup. Small protected regions remain flagged rather than silently enlarged into invented anatomy.

All manual artwork edits live apart from source pixels. Cached mode variants use a processing signature; presentation-only controls must not erase merged regions. Include framing, analysis and source-space importance strokes in that signature. Restore saved artwork without re-segmenting away manual region merges.

## Storage

IndexedDB `paper-pigment`: `projects` keyed by ID; `preferences` for palette and notebook. JSON imports validate optional framing, source strokes, analysis, original bytes and artwork diagnostics. Malformed nested values return a validation failure rather than throwing. Missing `dotLayout` migrates to `regular`; stored color budgets/palettes are retained. New projects use a 60-color budget; only the untouched legacy demo preference upgrades to 60 chart-estimated swatches. New fields should migrate via defaults and validated optional fields, not break existing version-1 backups. Original upload bytes may be much larger than the normalized image; handle quota errors visibly.

## Performance/privacy

Use workers for pixel processing and local vision inference. Terminate obsolete jobs. Models load on demand, are served from the same static origin, and are cached after successful use; service-worker cache writes use `waitUntil`. MediaPipe 1.2.3 includes telemetry code: the blob classic-worker bootstrap must inherit a restrictive CSP, and its fetch guard must reject non-origin requests before importing the SDK. No remote CDN URLs are used at runtime. Face `confidence` records the configured 0.6 detection/presence threshold because the SDK supplies no per-face score; it is not a calibrated probability or likeness score.

## Full-set print keys

Full-set matching bypasses subset pruning when the budget covers all enabled markers. Output supports up to 60 colors; current defaults use permanent single-character vector symbols, while legacy A–Z/AA–BH labels remain supported for older projects. Disabled entries never participate. Wrapped legends reserve header rows; individual keys and notebook overviews paginate. Small physical pages whose legend/margins consume the artwork area are blocked. Current marker numbers come from the supplied chart; RGB values remain uncalibrated estimates. See [PALETTE](PALETTE.md).

## Standalone web app

See [INSTALL](INSTALL.md) for manifest/icon paths, iOS installation, offline behavior and device-verification limits. [WORKSPACE](WORKSPACE.md) documents multi-notebook preference migration and the fixed-height shell. Dot workers attach a validated high-resolution color/importance field for continuous placement while retaining the original regular artwork for compatibility.

## Marker identity and reference spacing

See [PALETTE](PALETTE.md) for the chart source, permanent symbol mapping and code display. `symbols.ts` and `reference-symbols.json` provide shared vector glyphs; `MarkerGlyph.tsx` renders the same paths in the UI. Matching signatures use marker IDs/hex/enabled state, not human labels. `editedArt` resolves current names/codes/symbols without recoloring saved assignments. Metadata edits update history snapshots so undo does not discard a newly entered code. V3 placement is coarse-to-fine with whitespace; legacy geometry remains versioned.

The future illustrated-hatching mode is specified only in [LINE_ART_REFERENCE](LINE_ART_REFERENCE.md) and [ROADMAP](ROADMAP.md); its algorithm is not implemented.

## Portrait simplification

The opt-in Dot Art priority calls `simplifyPortrait` with crop-mapped landmark
neighborhoods and observed pixels. It uses measured light and dark contrast in
the existing color-matching pipeline. The worker stores `dotField.portraitV2`
with high-resolution feature evidence and a regular-grid mask of facial tone
areas. In adaptive v3, the evidence reserves physically supported minimum-size
dots and the mask limits similar-ink fill for ordinary dots. Existing v3 artwork
with `dotField.portraitV1` uses its original reservation rule and geometry.
All preview and export paths share `dotMarks`. `comparisonPriorities` selects
the same strategies for the studio comparison and its PDF.
[Portrait simplification proof and limits](PORTRAIT_SIMPLIFICATION.md).

## Portrait placement V3

`portraitV3` reuses validated evidence/tone-area data and selects measured ridge
candidates plus local detail-pair spacing. Actual symbol/circle footprints and
configured sizes remain hard bounds. Ridge IDs use a fixed namespace independent
of the candidate-attempt budget, so size changes do not reassign edits. V1/V2
packing remains deterministic and unchanged. See
[PORTRAIT_DETAIL_EXPERIMENTS](PORTRAIT_DETAIL_EXPERIMENTS.md).

## Subject silhouette

`subject-simplify.ts` blends measured connected neutral backgrounds without
whitening them. `face-blur.ts` applies a face-box Gaussian low pass and retains
large connected dark measurements; it makes no semantic eyewear claim. Blur
respects the source crop, uses symmetric local bounds, and feathers its edge.
`featurePrepare` uses the retained evidence for both reduced palette weights and
high-resolution placement. A source-space stroke raster tracks explicit Preserve
separately from inferred feature protection. Subject face blur leaves those
pixels and their measured evidence intact. Negative strokes suppress evidence
and clear explicit Preserve where they overlap.

Tone smoothing runs during preparation. The worker scales the estimated
background map by `backgroundDotReduction` and stores validated
`dotField.backgroundQuietV1` values, plus `portraitV3` where faces exist. An
absent reduction setting follows `backgroundSimplification`. Reference adaptive
placement reads the map after physical packing. A reduction-only change keeps
manual recoloring when recomputed geometry-driving data matches. Otherwise the
studio clears those edits and shows a notice. Artwork without the field keeps
its packing until explicitly updated through Strategies. Strict near-white
paper matching and a mild neutral-ink preference operate in both dot passes.
Line Art uses its existing segmentation.
See [Subject Silhouette](SUBJECT_SIMPLIFICATION.md), the
[feature roadmap](ROADMAP.md), and the [contour fill trial](CONTOUR_RESEARCH.md).

The local model worker can retry rotated views for sideways or undetected faces.
Only a higher face count replaces the result; points map back to unrotated source
coordinates before boxes/groups are computed. Original pixels/framing do not change.
