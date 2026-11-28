# Adaptive letter layout

## Current behavior

New projects use **Letter placement → Reference · spaced symbols** with reference spacing (v3),
2–3.2 mm dots and a 60-color budget. Regular and staggered placement are also
available. Layout, grid resolution, conversion priority and physical dot limits
are independent choices. Difficulty presets can change the color and
simplification budgets. See [marker identity and matching](PALETTE.md).

Adaptive marks use deterministic continuous coordinates on the accepted crop's
measured detail field. Larger candidates go first in low-detail areas. Smaller
marks follow measured boundaries and high-importance detail. Candidate density
and size respect the configured diameter range, footprint spacing and page-safe
bounds. Print blockers report impossible geometry, and coverage advisories flag
unrepresented regions of the high-resolution field. Grid resolution still
bounds sampled detail, and several marks may reference the same raster cell.

The worker adds `Artwork.dotField` alongside regular artwork assignments. This
bounded high-resolution field stores assignments in the same selected marker
palette and may include measured importance, portrait evidence and estimated
background coverage. Legacy backups may omit it. Import validates it when
present, and storage failures must stay visible.

`dotMarks` derives shared physical positions for preview, PDF, SVG, PNG,
Strategies and notebook exports from unedited artwork. A continuous mark has a
stable ID and a source-cell/color reference. Repainting one mark leaves its
coordinates and neighboring marks alone. Size changes can change which
candidates fit, and hidden edits return with the matching layout. Saved formats
preserve the layout version and mark/region edits.

## Compatibility

| Saved layout                            | Placement and edit contract                                                                                                                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Regular or missing layout               | Grid placement. Optional stagger offsets alternating rows. Marks use source-cell IDs.                                                                    |
| Adaptive v1 or missing adaptive version | One jittered mark per sampled cell at most. Existing coordinates and source-cell edits are preserved.                                                    |
| Adaptive v2                             | Continuous placement with independently editable marks. Stable IDs and saved coordinates are preserved.                                                  |
| Adaptive v3 (reference spacing)         | Continuous coarse-to-fine placement with more whitespace and shared symbol footprints. Upgrading explicitly preserves the selected physical size limits. |

V1 and v2 were earlier adaptive revisions. **Use reference-style spacing**
explicitly upgrades either to v3. Preserve the old placement rules and ID interpretation
for saved files. V3 symbol keys pair each physical marker with one permanent
character. Legacy multi-character keys still denote one color per mark.
The private `IMG_3926.HEIC` close-up informed the whitespace and varied sizes.
Public fixture photos and generated fields cover behavior in tests.

## Optional detail rules

New portrait evidence can reserve small marks at supported measured ridges
and use 0.45 mm whitespace between two supported detail marks. Ordinary
reference dots and saved portrait V1/V2 evidence keep their own spacing rules.
See [portrait detail experiments](PORTRAIT_DETAIL_EXPERIMENTS.md).

Subject Silhouette v3 can thin placed background marks using
`dotField.backgroundQuietV1`. This happens after physical packing and keeps
foreground positions and sizes. Projects that lack the field retain their old
packing until the user applies updated artwork. See [Subject
Silhouette](SUBJECT_SIMPLIFICATION.md).

Determinism, spacing, legacy geometry, edit round trips and current browser
coverage are documented in [TESTING](TESTING.md). Rendered print proofs validate
geometry on the reviewed files. Actual minimum-size glyph readability and ink
spread remain physical checks.
