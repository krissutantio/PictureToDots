# Shape mask

Shape mask is a Dot Art option for photographs and illustrations. It first
decides which grid cells receive dots, then chooses physical inks using the
source colors at those locations. Bright paper-like areas can disappear into
white space. Light but saturated colors such as yellow can still earn a dot.

**Threshold** is useful for large connected shapes with clear areas of paper.
The worker composites transparency onto white, measures ink from the least
bright RGB channel, and applies contrast before comparing high-resolution
samples with the threshold. Each grid cell turns on when enough of its area
passes. Local adaptation adjusts the threshold using the nearby ink level
relative to the image average. Speck removal discards small connected islands.

**Dither** averages ink over each grid cell first. Serpentine Floyd–Steinberg
error diffusion places sparse dots in lighter tones and more dots in darker
tones. Speck cleanup is skipped because an isolated dot can be intentional.
Raising the threshold reduces coverage in either mode.

For both modes the worker averages source color across a cell's footprint,
selects a palette from the enabled markers using only occupied cells and
assigns each occupied cell a marker. Empty cells are paper. The existing crop,
rotation, print dimensions, marker limits and symbol exports still apply.

## Subject-aware Dither

With **Dither** selected, enable **Subject-aware dither** and adjust
**Background dot reduction**. It starts off. Setting reduction to 0% restores
ordinary Dither. The option uses local face or object detections that intersect
the crop, protects their boxes, and reduces the ink fed into error diffusion
in estimated background areas. The estimate follows light, neutral regions
connected to the page border. If detection or the estimate is unusable,
the page uses ordinary Dither. Use **Edit importance map** and Preserve to
protect a missed detail, or lower the reduction and compare.

In the matched portrait at 35%, the left-wall patch dropped from 130 dots to
69 and the face retained nearly the same density. Individual dots shifted
as diffusion redistributed ink. The Quest suit still blended with nearby
equipment; some pale fabric lost dots. The rocket, with only a saliency
estimate, reproduced ordinary Dither exactly.
[Matched crops, print proofs and reproduction](research/SUBJECT_AWARE_DITHER.md).

## Relationship to Shape-first dots

Use **Shape mask** for automatic source-colored dots and white space. Use
**Shape-first dots** to trace connected color regions and match their fills
automatically. New Shape-first designs also match outline dots to source colors.
Long, narrow shapes orient their fill rows along their length.
Open **Adjust colors** to change the turtle’s head, leave a
shell band blank, or choose another outline ink. The two workflows are
mutually exclusive. Existing projects open with their saved artwork and
settings; Shape mask is opt-in.

## Controls and placement

Choose **Threshold** or **Dither** from **Shape mask** in Dot Art. Start at
42% threshold and 1× contrast. Raising local adaptation from 0% measures
each neighborhood relative to the whole image. In Threshold, the default
minimum cell coverage is 40%. Lower it for narrow marks, or raise it to
leave more paper. Speck removal starts at two cells and uses diagonal as
well as horizontal and vertical neighbors. Pure white and transparent
paper stay empty in both modes.

Regular placement centers one dot on each occupied cell, including when the
saved photo layout uses staggered rows. To use the adaptive packer, select
reference spacing under Letter placement and enable it for this mask. The
packer requires an occupied center and checks how much of the dot overlaps
the mask. Thin features can still be too small for the selected marker.
Changing the mask replaces manual recoloring. Undo restores the previous page.

## Thin-feature diagnostic

On the enlarged Situation Room crop, the main visible glasses rim is a bright
reflection beside the darker eye. At the saved 42% threshold, the bridge and three
marked rim locations all occupy cells that are already ON. The 4 × 4 source
footprints contain at least 14 qualifying pixels apiece. Eye and skin cells
beside the rim are also ON. Two faint temple points farther left are OFF,
with zero and two qualifying pixels out of 16. Dither leaves some holes
along the rim.

A binary edge union could add the missing temple cells. It cannot distinguish
the main rim from adjacent occupied cells. The worker averages source color
over each cell before choosing its marker, and adaptive spacing represents
only some occupied cells.
See the [six labeled samples and final marks](research/shape-mask-rim-diagnostic.png).
After generating the close proof fields below, reproduce the figure with
`python3 scripts/research/render-shape-mask-rim.py /tmp/mask-close /tmp/rim.png`
using the existing Pillow research environment.

Whole-cell averaging stays. Neither majority-cluster nor darkest-pixel
sampling made the rim read as a line. At 0.79–0.95 cell wide, the bright rim
and darker eye can share a cell with only one dot. Weighting all 13 traced
cells at 8 and testing each of 51 unused markers separated no merged pair.
Lower coverage recovered one near-temple dot, left the far temple blank and
added 20 bare-face and 40 pale-fabric dots. We rejected that rule. Finer local
sampling with adaptive spacing is deferred until physical print review.
[Fixed-palette sampling trial](research/RIM_SAMPLING.md).

## Matched photo proofs

The [regular proof booklet](research/shape-mask-regular.pdf) contains seven
photos. Each appears three times in order: ordinary photo dots, Threshold,
and Dither. View the 8 × 10 inch pages at actual size. The
[adaptive comparison](research/shape-mask-adaptive.pdf) covers the pale suit
and Situation Room. The [eyewear close crop](research/shape-mask-adaptive-close.pdf)
gives the glasses more page area.

On the Quest photo, Threshold opens white space around the arms and gloves,
but the pale suit and light equipment still merge where both fall below
threshold. Dither keeps some gradation across the fabric. On the enlarged
eyewear crop, Threshold separates the head from the wall, but the eyes and
rim shadows still read together. Neither mode reliably traces complete rims.

With `npm run dev` serving the repository on port 5173, run:

```sh
node scripts/recognition-research.mjs --shape-mask regular --page 8x10 --crop-page 8x10 --budget 12 --fields --output /tmp/mask-regular
node scripts/recognition-research.mjs --shape-mask adaptive --page 8x10 --crop-page 8x10 --budget 12 --fields --only quest-pale-suit --only situation-room --output /tmp/mask-adaptive
node scripts/recognition-research.mjs --shape-mask adaptive --page 8x10 --crop-page 8x10 --budget 12 --fields --only situation-room --eyewear-close-crop --output /tmp/mask-close
node scripts/research/bundle-shape-mask.mjs /tmp/mask-regular /tmp/mask-review regular
```

Each run retains the crop, assignments, final dot comparisons, project
backups and individual print PDFs. The last command collects the regular
pages into one print-size PDF and copies the comparison images and results.
