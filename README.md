# Paper & Pigment

A static, browser-only photo-to-coloring studio built with React, TypeScript and Vite. Create letter-coded dot art or segmented coloring-book outlines, edit colors, save projects locally, and assemble printable spiral-bound notebooks.

## Current direction

The visual target is recognizable subjects with coherent outlines, simple facial
tones, measured accessories such as glasses, and a quieter background that retains
its setting. More dots are useful only when the final page reads better and remains
comfortable to color. See [Product direction](docs/PRODUCT_DIRECTION.md).

Latest release on `main` includes Milestone 16 (dark-neutral shading restraint in **Preserve whites** and explicit **Preserve**-brush focal detail recovery under **Portrait Simplification**).
For current work, start with [Handoff](docs/HANDOFF.md), the
[documentation index](docs/INDEX.md), and [prioritized roadmap](docs/ROADMAP.md).

## Run locally

Use Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173/`). On Home, choose or drop a picture, try one of four samples, or reopen a recent saved page. **New page** opens the studio without choosing a file. Your notebooks remain below the samples.

In the studio, **Picture & paper** groups framing and page size. Under **Style & detail**, open **Shape tools** for Shape mask or Shape-first editing. Select **Custom** resolution to enter an exact column count. **More views** contains Compare, Importance and Strategies when available. On desktop, **Hide panels** gives the preview more room and exits manual painting.

The **On page** swatches show usage counts for each ink. Select a swatch to see whether its color comes from the retailer chart, a custom value or a paper calibration. Switch to the full artwork palette to recolor with another assigned marker. Page keys and exports retain their previous layout.

In **Marker Sets**, search by name or code and filter by status. **Save copy** keeps an independent collection in this browser. Export the active collection for a portable backup. Save your artwork before changing active colors or enabling different markers because rebuilding can reset coloring edits.

**Compare colors** flags duplicate and similar screen colors. **Check a color** finds the nearest enabled marker and shows a disabled one if it is closer. These checks leave the artwork and collection unchanged. They compare digital values and cannot predict how physical ink will look on your paper.

On phones and smaller tablets, use **Picture**, **Style**, **Colors**, **Edit** and **Export** along the bottom. In portrait on a phone, drag the handle to resize the controls or select **Preview** to close them. Scroll within a panel for additional controls. Wider tablets and landscape phones place the controls beside the page. **Menu** opens projects, marker sets, notebooks and the manufacturing guide.

For an iPhone Home Screen installation, see [INSTALL](docs/INSTALL.md). After deploying this version, use Safari → Share → Add to Home Screen → Open as Web App (if shown) → Add.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

Build before running the full browser suite: it also tests `dist/` under `/PictureToDots/` and reloads the production app offline. Playwright generates original example artwork in `examples/`. The four included studies—flowers, portrait, animal and landscape—are procedural illustrations created for this application, not external photos.

## What works

- Local JPEG, PNG and WebP upload, browser orientation decoding and 90-degree rotation. Original upload bytes are retained alongside a normalized processing image; crop/rotation never overwrite either.
- Reviewable subject-focused crop suggestions and a draggable, resizable crop editor with keyboard nudging. Enable white paper margins to move in both axes at 1×.
- Optional self-hosted face landmarks, object detection and scene classification, with generic saliency fallback. Color Accuracy, Balanced, Feature Preservation and Maximum Recognizability priorities share your selected grid and physical marker limits.
- Source-coordinate importance brush, measured-feature protection and three-strategy comparison thumbnails with a printable comparison PDF. No generated facial landmarks or promised likeness.
- A Home library for multiple local notebooks, with confirmed deletion that preserves separately saved projects, and a compact shared navigation bar. The studio fits the viewport with one open step, crop-to-style progression, internally scrollable settings/lists, and mobile editing panels and a dedicated Export view.
- Dot art with regular/staggered placement or **Reference · spaced symbols**. Adaptive marks use continuous positions, independent IDs and individual sizes, with whitespace around individual marks and coarse-to-fine placement, rather than filling every gap. A higher-resolution measured field preserves more observed detail; preview/print share the same geometry. New pages default to reference-style spacing with a 2–3.2 mm mark range; older pages retain their layout and sizes until explicitly upgraded. Choose it under **Letter placement**; **Advanced settings → Dot diameter** controls its maximum size, and **Minimum usable dot** controls its minimum.
- Adjustable sampling resolution, physical mark sizes, light-gray letters or outlined circles, paper-white regions, cleanup and Floyd–Steinberg dithering. Small regions that cannot receive an adaptive mark are flagged for review.
- Traditional line art and color-by-letter art, based on edge-aware color segmentation, connected components, adjacent-region merging, closed contour tracing, shared-boundary simplification and interior label placement.
- New work defaults to a **60-color budget**, with all 60 chart swatches enabled. **Use full marker set** restores that budget after selecting a smaller limit. Full-set matching considers every enabled entry; images need not use all 60. Smaller budgets use CIELAB/Delta E 76 subset selection and avoid near-duplicate inks. Difficulty and sampling resolution remain independent.
- Permanent single-character symbols, visible physical marker numbers, wrapped legends and paginated color keys support all 60 colors. Old saved projects retain their color limits, palette and selected layout.
- Template, colored, source and side-by-side views; zoom and scroll-pan; palette-based dot painting and region recoloring; adjacent-region merging; undo/redo. Mode-specific values and valid mode edits survive switching.
- Configurable page size, binding clearance, margins, bleed and dot-size limits. Unsafe dot templates are blocked from export; narrow line-art regions omit their labels and show a review warning.
- PNG at 300 dpi, vector SVG and vector PDF; separate color-key PDFs and outlines-only line-art PDFs.
- IndexedDB project storage, reopen, title editing, duplication, deletion and JSON backup/import. No accounts or backend.
- Imported/custom palettes, swatch exclusion and editing, printable calibration charts, cropped-scan median sampling, white-reference correction and named paper profiles.
- Notebook ordering, duplication, per-page titles/settings, a title cover, color-key overview by page, individual marker keys, a reusable protective-sheet cutting/instruction page, backing specifications, manufacturing instructions and editable cost assumptions.
- A nine-file manufacturing ZIP, entirely generated in the browser.
- Responsive layouts, labeled controls, keyboard focus styles, live error/status messages and production-only offline asset caching.

## Marker accuracy

The selected set is the **Ohuhu Maui 60-color, water-based, fine/brush dual-tip set**. The user supplied the retailer's 60-color chart; all 60 printed numbers are now loaded by default. Each marker has a permanent single-character symbol and its physical number is visible in the studio swatch circle and printed keys.

Colors are sampled estimates from that chart image, **not calibrated ink values or official manufacturer sRGB specifications**. No manufacturer color names or unprovided codes are invented. See [PALETTE](docs/PALETTE.md) for the full number/symbol/RGB mapping and migration behavior.

Before using physical markers:

1. In Marker Sets, replace/add entries with identifiers from your actual markers, or import a collection.
2. Select your paper profile, print the calibration chart, and fill its boxes.
3. Scan it flat. Crop precisely to the outer rectangular frame; the app does not automatically rectify perspective or locate the chart.
4. Select the chart sheet and upload that cropped image. Review the sampled colors and manually correct them.
5. Print a proof and compare actual marker ink. Scanner/camera lighting and paper affect the result.

Example palette schema:

```json
{
  "name": "My measured marker collection",
  "paper": "140 gsm uncoated stock",
  "markers": [
    {
      "id": "my-marker-1",
      "name": "My green",
      "code": "ACTUAL-CODE",
      "hex": "#385B48",
      "enabled": true
    }
  ]
}
```

`code` is optional; only enter a manufacturer's code after verifying it. Importing normalizes entry IDs and enables all imported markers; individual exclusion is available afterward.

## Print and manufacturing files

Choose the blank template PDF or the colored reference PDF directly from the studio. Switching previews leaves those two downloads unchanged.

Use **Export notebook backup** to keep an editable copy. Keep that JSON private because it can include original photos and their metadata. Older manufacturing ZIPs may also contain this backup as `project.json`. Regenerate those packages before sharing. Review visible artwork and titles first, since a page title can come from a photo filename.

The manufacturing ZIP contains:

1. `interior_print_ready.pdf`
2. `front_cover.pdf`
3. `back_cover_spec.pdf`
4. `protective_sheet_template.pdf`
5. `color_key.pdf`
6. `marker_swatch_calibration.pdf`
7. `colored_preview.pdf`
8. `manufacturing_guide.pdf`
9. `bill_of_materials.csv`

PDF points use 72 points per inch. The default is 360 × 504 points (5 × 7 inches). Optional 0.125-inch bleed adds 9 points per side and a PDF trim box. Artwork is intentionally kept in the safe area; bleed does not invent extended image content. These are RGB files with standard PDF Helvetica, not certified CMYK/separation files.

Print at **100% / actual size**. Use single-sided artwork, a proof-tested uncoated stock, rigid backing and a reusable PP/PET insert. Prototype defaults are 120–160 gsm interiors, approximately 1.5–2 mm board and 0.6-inch top binding clearance. Confirm hole pattern, punch capacity, binding diameter, stock, material thickness and any printer-specific requirements. Binding holes are not pre-cut or assumed to match a universal pitch. Print the protective instructions on paper unless your process explicitly supports plastic.

Costs are editable assumptions, not supplier quotes. Quantity changes the total estimate; it does not assume an unverified volume discount. Tax, shipping and spoilage are excluded.

## References and current limits

The four supplied HEIC references informed the top-bound format, light-gray staggered letters, compact color key, page-indexed notebook key, and moveable protective-sheet workflow. The reference photos remain local, ignored by Git, and are not bundled into the website. Their branding, marketing copy and QR codes are not reproduced.

This is a working first implementation, not a claim of parity with hand-illustrated commercial coloring books:

- Line art uses classical browser segmentation, not a generative illustration model. Noisy photographs, subtle facial features, shadows and busy backgrounds may require manual cleanup. Use higher output detail, fewer colors or larger minimum regions and inspect a proof.
- Region contours are simplified polygons with rounded stroke joins. There is no freehand Bézier boundary editor or semantic subject/background extraction. The background control uses border connectivity; review subjects touching the image edge.
- Region cleanup combines processing-cell limits with a user-entered minimum fill area in square millimeters. Long thin regions can still be awkward to color; label fitting conservatively uses physical scale. No precise marker-tip specification is assumed.
- Crop uses the fixed printable artwork aspect ratio. Move or resize the crop frame; paper margins allow movement beyond the photograph. The Original view shows the uncropped source with rotation, while the template uses the accepted crop.
- Processing uses a normalized image up to 2,000 pixels on the long edge, while the original binary (including its metadata) is retained separately in saved projects and JSON backups. Large uploads increase storage and backup size; browser storage quotas still apply. HEIC conversion is not bundled; export HEIC to JPEG/PNG before uploading to unsupported browsers.
- Calibration requires a flat, accurately cropped scan. Automatic chart detection and perspective correction remain future work.
- The cover is a custom text-title cover, not a full cover-layout designer. The backing PDF is a dimensioned specification; the protective PDF contains a full-size cut outline.
- Adaptive placement is a deterministic approximation, not a hand-illustrated reconstruction. Its sampling raster stays at your selected resolution; it can omit tiny color regions where physical marks cannot fit, and warns when that happens. Recoloring keeps positions fixed; changing mark sizes or sampling can change which source cells receive marks.
- Output detail is processed at the selected resolution; exports use the same vectors rather than a second, higher-detail segmentation that could invalidate manual edits.
- Local models are probabilistic: faces can be missed and categories can be wrong. A real rocket photo was classified as a drilling platform in verification. Hair preservation uses observed edges, not semantic hair segmentation. At low resolution and 4–8 colors, small faces can lose recognizable detail; inspect the comparison proof and crop closer when needed. Profile, glasses, varied-lighting and real group portraits still need validation.
- The service worker provides offline revisits after a complete online production load. Vision assets load lazily from the same origin and become available offline after successful use; an uncached model falls back to generic saliency offline. A standalone manifest, local icons and Apple metadata support Home Screen installation; Safari installation remains a manual Share-menu action. Actual iOS installation/device behavior still needs manual verification. Browser eviction or private browsing can remove cached data.
- Browser tests cover Chromium. Safari/Firefox and physical paper/marker proofing still need real-device validation.

## Deployment to GitHub Pages

The application has no server routes, API keys, paid service, external runtime fonts or image-processing endpoints. Tabs are local UI state; refresh returns to Home instead of producing a deep-link 404. IndexedDB projects remain accessible through My Projects.

The configured target is [krissutantio/PictureToDots](https://github.com/krissutantio/PictureToDots).
The workflow in `.github/workflows/deploy.yml` runs tests, builds the app and
publishes `dist/` on pushes to `main`. The expected Pages address is
[krissutantio.github.io/PictureToDots](https://krissutantio.github.io/PictureToDots/).
Do not recreate the remote or change branch names as part of routine work.

For an authorized release, inspect the checkout and remote state, commit the
reviewed changes, and fast-forward the configured `main` target. Do not force-push.
Only report deployment success after it has been verified; a successful push
triggers the workflow but is not proof that deployment completed. An open app may
keep its previous service worker until its tabs close and it is reopened.

Vite defaults to `base: './'`, so the same build supports a repository subpath and a domain root. An explicit base is optional:

```sh
VITE_BASE_PATH=/PictureToDots/ npm run build
```

For a custom domain:

1. Configure the custom domain in repository **Settings → Pages**.
2. Set the domain's DNS records according to GitHub's current [custom-domain documentation](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site).
3. Optionally add `public/CNAME` containing the hostname (no protocol), then rebuild.
4. Retain the default relative base or use `/`; do not retain an explicit repository-only base when serving at a custom-domain root.
5. Enable HTTPS in Pages once DNS and certificate provisioning complete.

## Source map

- `src/processing.ts`: color science, palette optimization, cleanup, connected components, contour tracing, simplification and print geometry.
- `src/processor.worker.ts`: isolated processing jobs; obsolete workers are terminated.
- `src/dots.ts`, `src/free-dots.ts`: versioned continuous positions, independent mark IDs, variable physical sizes, collision checks and coverage advisories.
- `src/Home.tsx`, `src/StepPanel.tsx`: notebook gallery and collapsible studio flow.
- `public/manifest.webmanifest`, `public/icons/`: standalone install configuration and local icons.
- `src/crop.ts`, `src/CropEditor.tsx`, `src/input.ts`: reversible framing and source sampling.
- `src/analysis.ts`, `src/analysis.worker.ts`, `public/vision/`: saliency and self-hosted model inference in workers.
- `src/features.ts`, `src/ImportanceEditor.tsx`, `src/StrategyComparison.tsx`: importance edits, structure-aware conversion and comparison proofs.
- `src/main.tsx`: studio, project library, marker management, notebook and manufacturing interfaces.
- `src/render.ts`: shared artwork SVG and raster downloads.
- `src/export.ts`: vector PDFs, color keys, calibration, protective sheets and ZIP assembly.
- `src/storage.ts`: IndexedDB and project import validation.
- `src/samples.ts`: original procedural examples and browser image decoding.
- `scripts/service-worker.mjs`: production asset-cache generation.
- `tests/`: unit/integration and Playwright browser checks.

Photos and projects are processed locally. Model/SDK/WASM files are bundled under `public/vision/`; no CDN or inference endpoint is contacted at runtime. A restrictive CSP and worker fetch guard block outbound SDK telemetry. Real-photo Chromium tests observe zero external HTTP requests. The optional `npm run models:fetch` setup command downloads missing model files; existing files are reused. A purchase-link click navigates to the external retailer. Clearing browser site data can delete projects; export backups regularly.

## Choosing a conversion and page size

### Shape-first dots

After framing your picture, choose **Continue to shape-first dots**. For an
existing Dot Art page, open **Style & detail → Shape-first dots**. The editor
traces the shapes, matches their colors to your enabled markers, and shows the
dotted result. Choose **Generate shape-first dots** to use it immediately.

Open **Adjust colors** for optional changes. To change the turtle’s head or a
single rainbow band, choose a marker and tap that shape. **Leave blank** clears
a shape. **Clear all fills** gives you just the outlines, and **Use automatic
colors** restores the suggested fills. Reopening a saved design keeps its colors
and deliberately blank areas.

Illustrated contour/hatching Line Art remains deferred. The supplied dog/pickup/flowers/pumpkins illustration is documented as a future contour-and-hatching mode in [LINE_ART_REFERENCE](docs/LINE_ART_REFERENCE.md) and [ROADMAP](docs/ROADMAP.md). The present segmented line-art algorithm remains in place.

In Dot Art with Shape mask off and Shape-first inactive, choose **Style & detail → Portrait Simplification · 8 × 10 in** to apply Medium resolution (36 columns) and Advanced difficulty (up to 12 colors) together. The shortcut keeps your marker collection, physical dot limits and placement mode. Use **Review portrait crop** to check the new page proportions. Undo restores the previous settings and coloring. The **Feature Preservation portrait preset** applies the earlier feature adjustments and leaves paper size, resolution and difficulty alone.

To change only the conversion priority, choose **Style & detail → Conversion priority → Portrait Simplification**. It smooths minor tonal variation and preserves observed eye, glasses, nose and mouth contrast with reference spacing. Updated placement keeps nearby skin tones coherent, follows measured feature strokes and uses tighter spacing between supported detail dots. Older portrait projects offer **Review updated portrait detail → Use updated portrait**; Undo restores the previous artwork and edits. **Strategies** compares it against Color Accuracy and Maximum Recognizability at the same settings. See [PORTRAIT_SIMPLIFICATION](docs/PORTRAIT_SIMPLIFICATION.md) for matched proof results and remaining limitations; small faces and glasses can still lose detail.

Open **Style & detail → Preserve or simplify details** with a feature-aware conversion, or **More views → Importance**. Tap **Fine** (1.5%) for small features, drag **Medium** (3.5%) along a collar or tie, or use **Broad** (8%) over larger areas. The slider adjusts the brush radius relative to the photo’s shorter side. **Simplify** reduces detail. **Erase** removes the whole stroke you tap. Undo and redo are available during editing. Changing strokes can reset manual ink edits, so finish brushing before recoloring.

**Compare artwork** shows the accepted crop without any strokes beside the current result. Use **Last stroke detail** to inspect the same area on both pages. The brushes use the original source photo, including areas outside your crop. Strokes remain attached as you crop and rotate. Color Accuracy ignores them. Under **Portrait Simplification** Dot Art, **Preserve** taps on small dark non-face details (such as animal or plush eyes) can recover compact marks without changing unbrushed photos. For subject-aware Shape mask, use a positive background dot reduction.

**Preserve whites** is off by default. In **Style & detail → Portrait Simplification**, use adaptive dot placement with the updated portrait layout and both shape modes off. Toggle the checkbox to compare light clothing, fur or other pale areas. The app leaves some paper blank and uses neutral inks already selected for the page to shade measured edges (restraining shading automatically when the lightest available neutral is dark, so bright whites stay clean). If no suitable neutral is available, the artwork stays unchanged. Check pale backgrounds too. The setting is undoable and saves with the project. The template and colored reference use the same dot positions.

For Portrait Simplification in Dot Art, the app automatically checks the accepted crop on your device if no detected face center falls inside it. Existing detections inside the crop take priority. If the check finds no face, the original analysis remains in use.

For a group photo, choose **Style & detail → Find additional faces**. The optional search checks overlapping areas locally and looks again at a different scale before adding a candidate. It keeps up to five faces in total. Small or obscured faces can be missed, and a match can be wrong.

Compare **Whole page** or select a numbered face for matching close-ups. **Keep current** and **Cancel search** leave your page untouched. **Use enhanced** applies the preview and clears manual dot colors because placement can change. Undo restores your previous artwork and coloring. The saved enhancement applies to Portrait Simplification for the same crop and orientation. Search again after reframing or rotating.

Saved pages keep their artwork when opened. In **Strategies**, choose **Use updated portrait** if a newly detected face improves the preview. Applying it clears manual dot colors. Undo restores your previous artwork and edits.

**Subject Silhouette** blurs fine face detail, retains broad dark shapes such as
some glasses frames, and keeps the setting visible with
quieter background tones. In reference adaptive spacing, **Background tone
smoothing** blends estimated background colors and **Background dot reduction**
controls how many background dots remain after placement. At zero reduction all
placed dots remain. **Importance → Preserve** keeps painted source
tones through face blur. White paper applies only to near-white pixels. Use
**Remove background** for a cutout. These controls preserve your grid, color
budget and physical sizes. Older saved subjects can access the current controls
through **Review updated subject → Use updated subject**, with Undo. Sideways photos can
benefit from local rotated detection without rotating the artwork. Small faces and
white clothing remain challenging; review the Strategies proof.
Use **Face treatments** to compare Original and Softened for each detected face
before applying. Undo restores the previous artwork and manual coloring.
[Behavior and limits](docs/SUBJECT_SIMPLIFICATION.md).
[Research comparisons and findings](docs/RECOGNITION_RESEARCH.md).

In Dot Art, open **Physical page → Compare page sizes** to see how the same
photo reads at another size. The preview compares your current page with
8 × 10 in, or with US Letter if you already use 8 × 10. Each view shows its
source crop, colored artwork, dot count and a 2 × 2 in detail at the same
scale. Download the two-page PDF and print at 100%. The scale line should
measure one inch. Closing the comparison preserves your work. Choosing
**Use** applies the new dimensions. The dialog explains when this clears
manual coloring or restores edits saved for the target size. Your grid resolution, ink budget and dot limits carry over.
[Page-size research](docs/PAGE_SIZE_RESEARCH.md)

The [feature roadmap](docs/ROADMAP.md) tracks six follow-up proposals and
acceptance checks. The [contour fill trial](docs/CONTOUR_RESEARCH.md) documents
why the second pass at minimum dot size stayed experimental.
