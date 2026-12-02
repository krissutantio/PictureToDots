# Sampling the Situation Room glasses

This experiment uses the same threshold occupancy and selected physical inks
as the [eyeglass diagnostic](shape-mask-rim-diagnostic.png). Only the sampling
arms share a fixed mask. The separate temple trial deliberately varies
occupancy. The photograph, crop and palette are held fixed within each trial.

## What one dot can show

The cropped worker input measures 240 × 264 pixels and the dot grid measures
60 × 66 cells. Each dot represents a 4 × 4 source footprint. Vertical profiles
across three bright upper-rim locations give apparent widths of about 3.8,
3.1 and 3.7 input pixels at x = 116, 122 and 136. That is **0.79–0.95 of a
cell**. These are measurements of the visible reflection in the sampled
photo. The actual frame thickness cannot be inferred from them.

For reproduction, use zero-based input coordinates and Rec. 709 luma
(0.2126 R + 0.7152 G + 0.0722 B). At the three x coordinates above, peaks
occur at y = 86, 86 and 87, between trough pairs (83, 93), (82, 90) and
(83, 93). Interpolate the two crossings halfway between each peak and its
higher neighboring trough. For the dark temple at x = 69, use the dip at
y = 85 and the lower of the maxima at y = 83 and 90. Its apparent width
is 3.22 pixels, or 0.80 cell.

A single mark may suggest the reflection if its ink contrasts with adjoining
marks. One dot cannot depict the reflection and the darker eye inside the
same cell. A run of consistently lighter cells is therefore a more relevant
check than the number of cells that change ink.

## Fixed-position sampling results

The three arms use the same 1,839 occupied regular cells on the 8 × 10 inch
page. The 12-color budget selected nine enabled Maui inks. Each arm uses the
saved Subject Silhouette Lab marker metric, including its neutral-color
adjustment, so the baseline reproduces the saved marker IDs. Plain squared
Lab distance changes 39 baseline page assignments. The JSON also includes the
plain-Lab results for the original diagnostic points and their neighbors.

The majority arm splits each cell's 16 pixels into two deterministic Lab
clusters. It averages RGB within the larger cluster. Equal counts favor the
cluster with the pixel nearest the footprint center. The darkest arm takes
the lowest L* pixel in edge-flagged cells and keeps the mean elsewhere.

Of the 13 occupied cells traced across the bridge, upper rim and visible outer
descent, the majority arm changes **5** markers and the darkest arm changes
**9**. Different marker IDs occur in 16 of 26 rim-to-neighbor comparisons
with the mean, 19 with majority sampling and 17 with darkest sampling. The
majority arm produces isolated light marks. The darkest arm broadens the
eye shadow. Neither gives the reflection a continuous path across the eye.
[Matched renders](shape-mask-rim-sampling.png) and [full measurements](shape-mask-rim-sampling.json).

### Marker IDs and signed lightness differences

Coordinates are zero-based grid cells. Each arm lists the physical Maui
codes in rim/eye/skin order, then assigned-marker ΔL* in rim−eye/rim−skin
order. Positive ΔL* means the rim ink is lighter. Values are based on the
saved chart estimates. The marked trace covers the visible upper and outer
band only. The eye-side and skin-side coordinates identify the comparison
points explicitly.

| Rim   | Eye side | Skin side | Whole-cell mean       | Majority cluster      | Darkest on edges      |
| ----- | -------- | --------- | --------------------- | --------------------- | --------------------- |
| 26,21 | 27,22    | 26,19     | 8/46/8 (+55.9/+0.0)   | 8/46/8 (+55.9/+0.0)   | 46/35/8 (-4.1/-55.9)  |
| 27,21 | 28,22    | 27,19     | 35/45/8 (-1.4/-51.8)  | 46/45/8 (-5.5/-55.9)  | 46/35/35 (-4.1/-4.1)  |
| 28,21 | 28,22    | 28,19     | 45/45/8 (+0.0/-50.4)  | 35/45/8 (-1.4/-51.8)  | 35/35/8 (+0.0/-51.8)  |
| 29,21 | 29,22    | 29,19     | 8/45/8 (+50.4/+0.0)   | 8/45/35 (+50.4/+51.8) | 45/45/35 (+0.0/+1.4)  |
| 30,21 | 30,22    | 30,19     | 18/45/8 (+15.3/-35.0) | 8/45/8 (+50.4/+0.0)   | 35/45/35 (-1.4/+0.0)  |
| 31,21 | 31,22    | 31,19     | 45/45/8 (+0.0/-50.4)  | 45/45/8 (+0.0/-50.4)  | 35/48/8 (+9.7/-51.8)  |
| 32,21 | 32,22    | 32,19     | 45/45/8 (+0.0/-50.4)  | 45/48/35 (+11.1/+1.4) | 35/48/8 (+9.7/-51.8)  |
| 33,21 | 33,22    | 33,19     | 45/45/8 (+0.0/-50.4)  | 35/45/35 (-1.4/+0.0)  | 35/48/8 (+9.7/-51.8)  |
| 34,22 | 34,23    | 34,20     | 45/35/35 (+1.4/+1.4)  | 8/35/35 (+51.8/+51.8) | 35/35/35 (+0.0/+0.0)  |
| 35,22 | 35,23    | 36,20     | 45/45/8 (+0.0/-50.4)  | 45/45/8 (+0.0/-50.4)  | 45/35/8 (+1.4/-50.4)  |
| 36,23 | 35,23    | 37,22     | 35/45/35 (-1.4/+0.0)  | 35/45/8 (-1.4/-51.8)  | 35/35/35 (+0.0/+0.0)  |
| 37,23 | 36,24    | 38,22     | 35/35/8 (+0.0/-51.8)  | 35/35/8 (+0.0/-51.8)  | 35/35/8 (+0.0/-51.8)  |
| 37,24 | 36,24    | 38,24     | 35/35/27 (+0.0/-51.9) | 35/35/8 (+0.0/-51.8)  | 35/35/27 (+0.0/-51.9) |

## Faint left temple

The earlier diagnostic measured ink and occupancy. For this experiment, the
edge flag uses a deterministic horizontal or vertical gradient on the
paper-composited RGB channels. In the 4 × 4 footprint, at least two input
samples must both meet the ink threshold (0.42) and have an opposing-neighbor
channel difference of at least 18 on the 0–255 scale. Only flagged cells
use the lower coverage cutoff (0.125 instead of 0.40). Speck cleanup is the
same in both runs. The comparison fixes the original inks and regular dot
centers. Every previously occupied cell retains its original marker.

| Area inspected                 | Original dots | Lower coverage | Visible effect                                                                     |
| ------------------------------ | ------------: | -------------: | ---------------------------------------------------------------------------------- |
| Situation Room temple          |             9 |             10 | One pale pink Maui 8 dot beside the near temple. The far temple stays blank.       |
| Astronaut face without glasses |            52 |             72 | Additional pastel dots form a patch along the bare nose and cheek.                 |
| Quest pale fabric              |           130 |            170 | Some creases become visible, along with a blue-gray patch inside the light fabric. |

The far temple has zero ink-qualified samples, so lowering a positive
coverage cutoff cannot recover it. The gain of one near-temple cell does
not establish a continuous frame. [Three matched crops](shape-mask-temple-coverage.png)
and [temple measurements](shape-mask-temple-coverage.json).

## Palette check

The mask branch passes no importance weights to the palette selector. With
1,839 occupied cells its deterministic stride is two. Six of the 13 traced
cells enter the palette objective with weight 1 each. The other seven have
no direct weight. A diagnostic rerun including all 13 with weight 8 selected
the same nine inks and reproduced every baseline assignment.

For each arm we also added each of the 51 other enabled markers individually,
keeping all nine original inks. None won a traced rim or reference cell.
The closest unsuccessful addition, Maui 20 (chart L* 30.04), changed zero
page assignments in the full matching check. The available chart palette
limits which tones the samples can express. Selecting one more existing
ink did not resolve the collisions in this test. Physical ink lightness
remains unmeasured.

## Reproduction and checks

First generate the regular, adaptive and close-crop fields with the three
commands in the [Shape mask guide](../SHAPE_MASK.md#matched-photo-proofs).
Run the following from the checkout with the local dev server running. The
figure renderer uses the existing Pillow research environment.

```sh
node scripts/research/compare-rim-sampling.mjs /tmp/mask-close /tmp/rim-proof
node scripts/research/temple-coverage.mjs /tmp/mask-regular /tmp/mask-adaptive /tmp/mask-close /tmp/temple-proof
python3 scripts/research/render-temple-coverage.py /tmp/temple-proof /tmp/temple-proof/comparison.png
```

The application source is unchanged from the diagnostic checkpoint. The
production build, 65 unit tests and 33 Chromium tests passed. All 21 paired
archived regular proof field files compared byte for byte. This experiment
introduces no saved-project fields. Subject-aware dither, pale-detail
tuning and print pages remain pending review.
