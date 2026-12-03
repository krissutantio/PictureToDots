# Subject-aware Dither proofs

Both arms ran the production conversion worker on the same public photo, crop,
sampling grid, enabled Maui chart-estimate palette and physical page. The
candidate alone supplied `shapeMask.subjectAwareV1: 1`. Both arms set Background
dot reduction to 35%. The 8 × 10 inch pages use 60 × 66 cells, a 240 × 264 source
sample, 2–2.6 mm regular dots and a 12-marker budget. The ink selector can choose
a different subset when occupied cells change.

| Fixture and crop-relative region | Dither | Subject-aware Dither |
| -------------------------------- | -----: | -------------------: |
| Situation Room, whole crop       |  1,949 |                1,556 |
| Left wall                        |    130 |                   69 |
| Detected face in crop            |    582 |                  581 |
| Quest, whole crop                |  2,754 |                2,716 |
| Left suit fabric                 |    197 |                  191 |
| Right suit fabric                |     84 |                   68 |
| Lower airlock panel              |     50 |                   50 |
| Overhead equipment               |    560 |                  560 |
| Rocket, whole crop               |  3,622 |                3,622 |

## Situation Room

The wall recedes and the head reads more clearly. The shoulder fabric also
thins where its neutral tones connect to the wall in the estimate. There are
still no complete glasses rims or bridge. Diffusion removed 145 face-box cells
and added 144, so the nearly equal face count still hides a rearrangement. The
same ten inks were selected and retained cells used the same ink.

[Colored dots](shape-mask-subject-aware-close-situation-room-12.png) ·
[Foreground estimate, ink assignments and dots](shape-mask-subject-aware-close-stages.png) ·
[8 × 10 inch print pages](shape-mask-subject-aware-close.pdf) ·
[Measurements](shape-mask-subject-aware-close.json)

## Quest suits and Rocket fallback

The Quest estimate quiets a small patch at the right edge, including suit
fabric. Most of the airlock and both suits remain dense. The pale fabric and
airlock equipment are still difficult to distinguish. Two selected inks changed
and 14 cells occupied in both arms switched ink.

Rocket analysis returned an image classifier category plus saliency. The
worker fell back to ordinary Dither. The harness checked byte-for-byte
serialized artwork and mark identity for that fallback.

[Quest colored dots](shape-mask-subject-aware-scene-quest-pale-suit-12.png) ·
[Quest foreground estimate, ink assignments and dots](shape-mask-subject-aware-quest-stages.png) ·
[Rocket colored dots](shape-mask-subject-aware-scene-rocket-12.png) ·
[8 × 10 inch print pages](shape-mask-subject-aware-scene.pdf) ·
[Measurements](shape-mask-subject-aware-scene.json)

The foreground estimates derive from detected boxes and connected neutral tones.
This comparison is digital. Marker spread and symbol readability on paper
remain unverified.

## Replay

With `npm run dev` serving the repository on port 5173:

```sh
node scripts/recognition-research.mjs --shape-mask regular --subject-aware-dither --page 8x10 --crop-page 8x10 --budget 12 --fields --only situation-room --eyewear-close-crop --output /tmp/dither-proof-close
node scripts/recognition-research.mjs --shape-mask regular --subject-aware-dither --page 8x10 --crop-page 8x10 --budget 12 --fields --only quest-pale-suit --only rocket --output /tmp/dither-proof-quest
node scripts/research/bundle-shape-mask.mjs /tmp/dither-proof-close /tmp/dither-review subject-aware-close
node scripts/research/bundle-shape-mask.mjs /tmp/dither-proof-quest /tmp/dither-review subject-aware-scene
```

Each fixture appears first as ordinary Dither and then as subject-aware Dither.
The harness checks output dimensions, palette eligibility, mark geometry,
round-trip backup placement and outbound HTTP requests. The output folders
also retain the source samples, assignments and estimate field for inspection.
