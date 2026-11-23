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
