# Winter dot-by-letter reference

## What the page shows

The supplied private photo shows a partially colored portrait page with top
spiral binding, a compact light/dark key, and artwork running close to the side
and bottom edges. The photograph was reviewed upright. Its perspective and hand
occlusions make it unsuitable for measuring sheet margins or dot sizes in
millimeters.

- Dark blue dots form single-file curves along snowbanks. Some visually touch,
  and others have a narrow gap. In the central part of the page, neighboring
  painted discs along these curves often appear about one disc diameter apart
  from center to center. Small black dots likewise define the lantern, while
  green dots form the sign lettering. The continuity comes from a run of
  closely spaced, same-color dots along the shape.
- Color blocks also use dense placement. Larger blue dots form a broad sky and
  give way to smaller, closely spaced dots around silhouettes. Snowfields
  contain small gray `H` letters in flowing, locally staggered rows. Part of
  that field has already been colored pale blue. The remaining letters show
  where additional dots will go. Green trees and the red and orange post are
  readable as coherent shapes even at viewing distance.
- The printed letters vary in size within a color. Finished ink coverage varies
  with the marker and hand pressure. Lifelines explicitly instructs users to
  press firmly for large letters and tap lightly for small ones. The snapshot
  shows the relative spacing of these physical stamps under one person's hand.
  [Lifelines product and instructions](https://www.lifelines.com/products/flowart%C2%AE-dot-by-letter-winter-wonderland-copy-1?variant=46422226927695)

## Santa page (November 26)

A second private photograph shows a partly colored Santa page. In the upright
view, a single row of brown dots follows the scalloped beard down over the red
coat. The row turns at each scallop and continues along the other side. The
beard and hat trim both use pale blue, and the dark blue snowflake field comes
right up to the figure. The beard stays recognizable against both coat and sky.
The red sleeves use rows that follow their shape, and the black belt and square
orange buckle give the torso a clear center. Two short black arcs are enough to
suggest the eyes. The eight entries in the printed key describe this page.

This adds a visual acceptance check for photo conversion. Trace a recognizable
boundary across the colored proof at thumbnail size, then enlarge it and see
which marks carry the turn. Compare that path with the source and detailed ink
assignments before attributing a break to packing. A shared pale fill can work
when the neighboring shapes supply contrast. Drawn facial features in the
reference supply no location or color evidence for features in a source photo.

### Transfer check on a photographed saucer

The [aligned public close-up](research/coffee-saucer-boundary.png) compares the
sampled source, detailed ink field and packed marks for current Simplify at
12 colors. It uses the [coffee replay](IMPORTANCE_BRUSH_RESEARCH.md#coffee-cup-on-wood-november-25)
and the half-open rectangle (145, 25) to (223, 145) of its 240 × 156 detailed
field. The three panels show the same region at four times the sample scale.

The red saucer mass remains distinct along its upper and middle right arc.
The source highlight already breaks into several orange inks in the assignment
field. On detailed row 60 the four cells just outside red alternate between
codes 42 and 27, both also used on the wood. On row 75 there are three
consecutive code 42 cells, about 3 mm horizontally. These cross-sections do
not establish the width perpendicular to the curve. Lower down, the wood and
saucer share red and dark inks. In packed dots the upper red arc is still
recognizable, though the white gap beside it varies.

The [matched relocation trial](CONTOUR_RESEARCH.md#saucer-arc-relocation-november-26)
followed the red side of the upper arc with existing marks. A short section
looked more coherent enlarged at 60 colors. Both whole pages supported keeping
current placement.

## Page size confidence

The `NORTH POLE` sign and page number make **FlowArt Dot-by-Letter, The North
Pole** (LL-16-3368, UPC 810076215662) the likely title. The cover or barcode of
the photographed copy is unverified. Lifelines’ Fall 2026 trade catalog lists
**8 × 1 × 10.3 in** for this item and the neighboring full-size winter
Dot-by-Letter titles. Treat this as the retail product's exterior size, with
8 × 10.3 in the likely front footprint. The product page calls it full-size and
describes a detachable marker tray. The interior sheet and printed artwork
dimensions remain unverified.
[Lifelines Fall 2026 catalog, pp. 18–19](https://static1.squarespace.com/static/5258a219e4b00f431dc43607/t/6a6df9a34c4e5263aafdf23c/1785592229093/Lifelines%20Sales%20Catalog%20Final%208.1.pdf),
[Lifelines product page](https://www.lifelines.com/products/flowart%C2%AE-dot-by-letter-winter-wonderland-copy-1?variant=46422226927695)

PictureToDots defaults to a **5 × 7 in** sheet. Under **Advanced settings →
Physical page → Page size**, choose **8 × 10 in** for the first larger proof or
**US Letter (8.5 × 11 in)** for more area. These are standard print sizes. The
likely Lifelines retail footprint falls between them in area. The app's width
and height controls also accept custom sizes. Review the crop after changing
page proportions. The accepted crop, legend, binding and margins determine
how much area the generated artwork takes up.

## Proof results

V3 reference spacing places larger marks first and sets center separation to
**1.35 × the sum of footprint radii + 1.2 pt** (about 0.42 mm). For equal marks
whose circles determine their footprints, this gives a minimum center pitch of
3.12 mm for 2 mm circles and 4.74 mm for 3.2 mm circles. Glyphs can increase the
footprint. Only pairs of reserved portrait-detail marks use the separate
0.45 mm gap. The general aesthetic gap is large enough to keep broad fills
speckled and make same-color curves look discontinuous even where the palette
assignments already form the intended shapes. See [Adaptive layout](ADAPTIVE_LAYOUT.md)
and [the packing implementation](../src/free-dots.ts).

The matched size comparison kept the crop, sampling resolution, ink assignments
and dot limits fixed. At 8 × 10 in, both rims of the synthetic glasses became
recognizable in the 12-color portrait. The larger artwork supported more
marks, while physical dot density stayed broadly similar. The app's presets
change the page dimensions. The normal conversion also updates the crop aspect
ratio. [Page-size proofs and measurements](PAGE_SIZE_RESEARCH.md)

A separate proof applied a uniform 0.45 mm footprint gap at each matched
size. It added roughly 50% more dots. At 8 × 10 in, both rims were already
visible with current spacing, and most of the additional ink deepened the
hair, suit and backdrop. Production spacing stays as is. The synthetic tests
leave physical ink spread and letter readability unmeasured. Coherent contour
placement remains a possible experiment on measured color shapes.
[Spacing comparison](RECOGNITION_RESEARCH.md#tighter-dot-spacing-experiment)

## Use in the next proof

Compare continuity along a measured frame or clothing edge and the readability
of major scene shapes after local simplification. The reference guides visual
judgment about grouping, stagger and spacing. Use the app's existing physical
limits in the matched proof. Test 8 × 10 in explicitly and inspect the printed
template at actual size before drawing conclusions about usability with the
user's markers. [Feature roadmap](ROADMAP.md)
