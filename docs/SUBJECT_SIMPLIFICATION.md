# Subject silhouette

Choose **Conversion priority → Subject Silhouette** for simpler detected face tones
and a quieter setting that remains visible. Judge the finished page by the clarity
of the observed subject outline, how easily the scene reads, and whether broad
details such as measured glasses rims survive at print size. Strategies and its
PDF compare Color Accuracy, Feature Preservation and Subject Silhouette at the
same crop, resolution, color budget and physical marker sizes.

## Per-face treatment

In **Style & detail → Subject Silhouette → Face treatments**, the source crop
shows a numbered box for each visible detection. **Softened** uses the existing
Texture removal setting. **Original** keeps sampled facial tones through that
blur step. Both choices still go through ink matching and physical dot placement.
The current and proposed colored pages let you judge the effect before applying.
Closing discards the preview. Applying clears manual dot recoloring, and Undo
restores the previous artwork and edits.

Choices are attached to measured regions in the original photo. A face can
leave the crop and reappear with its choice intact. A changed detection must
match unambiguously before a saved choice is used. Photos with no detected face
have no treatment to assign. Projects saved before this feature use Softened.

The research composite contains two copies of the same public astronaut photo,
rotated sideways. At each budget, both faces started Softened, then each took
a turn as the only Original face. The matched close-ups are rotated upright for
inspection. Original retains dark eye and brow accents in the final dots.
The smile is much less clear. Softened gives a quieter skin area bounded by the
hair and collar. This fixture tests control of individual faces; broader
real group portraits and physical prints remain open.

[12-color detail](research/per-face-12-detail.png) ·
[60-color detail](research/per-face-60-detail.png) ·
[Whole-page stages](research/per-face-12-stages.png) ·
[Printable mixed example](research/per-face-12-upper-original.pdf)

Replay the six matched outputs with the production worker and local Vite server:

```sh
trial=$(mktemp -d /tmp/picturetodots-per-face.XXXXXX)
node scripts/recognition-research.mjs --per-face --only sideways-pair --page 8x10 --budget 12 --budget 60 --fields --output "$trial"
python3 scripts/research/render-per-face.py "$trial" "$trial"
```

The detail renderer uses Pillow. The [run summary](research/per-face-summary.json)
records the matched inputs and outputs.

## Retain the setting

The first release whitened estimated pale backgrounds. The user rejected that
cutout effect. The revised treatment blends connected neutral regions toward their
own measured average instead. In reference adaptive spacing, **Background tone
smoothing** controls this color blend and **Background dot reduction** controls
coverage after dots are placed. At zero reduction all placed background dots
remain. At 100 the thinnest setting still retains some scene context when
eligible dots exist. On regular grids and in Line Art, **Background
simplification** controls tone smoothing. **Texture removal** controls face
blur separately.
[Matched public proof at 0, 55 and 100](research/background-dot-reduction.png).

The estimate grows from top/side borders, respects protected importance marks and
stops at measured color/gradient boundaries. Bottom-only seeds are excluded because
cropped clothing often touches that edge. It is not semantic segmentation: colored
clutter may remain, and pale subject areas can be mistaken for background.

**Leave white paper uncolored** now applies only to near-white pixels (all adjusted
RGB channels above 244), not gray walls or clothing. **Border background → Remove**
is the separate, explicit cutout choice. **Simplify** does not merge ink into paper.
Neutral matching uses a softer chroma penalty than the first release; the enabled
physical palette still determines every printed ink. Missing pale neutral markers
can still produce darker or tinted approximations.

## Faces and sideways photos

Detected face regions are blurred before ink matching, softening eyes, nose,
brows and other small tonal features. Broad connected dark measurements are
retained, which can preserve dark glasses rims and bridges. This is a contrast
and size heuristic, not semantic eyewear detection: thin/light frames can fade,
and broad connected shadows or brows can remain. The face boundary is feathered
to avoid a hard rectangular fill. **Texture removal** controls blur strength;
zero disables face blur. Source pixels and facial shapes are not invented.

Placement and palette weighting use the retained detail evidence. A positive
importance stroke keeps the sampled source tones and measured placement evidence
in its painted area through face blur. The latest stroke governs overlaps.
A **Simplify** stroke lowers measured priority and clears local protection. It
can suppress facial placement evidence while broad dark tones can still
survive blur. It does not explicitly select colorful or interior areas for
tone smoothing or dot reduction. Physical mark support and spacing determine whether a dot fits.
The [synthetic thin-edge proof](research/manual-keep-tones.png) shows sampled
tones before ink matching and dot placement. For more literal facial detail,
the separate Portrait Simplification priority remains available. See
[Recognition Research](RECOGNITION_RESEARCH.md) for matched tone trials and the
[contour fill trial](CONTOUR_RESEARCH.md) for the placement comparison.

Local detection retries rotated working views when the first detected eye-line is
sideways, or no face is found. It selects a view only if it detects more faces,
maps the landmarks back to original source coordinates and leaves the original
image, accepted crop and output orientation unchanged. Optional retry failures
retain successful initial inference. Saved analysis remains unchanged until the
user requests detection again through **Suggest a subject-focused crop**; the
suggested crop need not be accepted to keep the existing framing.

## Saved artwork

Older Subject Silhouette artwork offers **Review updated subject → Use updated
subject**. Any saved subject can also use **Strategies → Use updated subject**
to apply the current preview, including the face-blur revision. Applying resets
manual dot colors. Undo restores the prior artwork and edits.

The dot reduction control requires current reference-adaptive Subject Silhouette
artwork. Older artwork without a background field retains its saved packing
until the user applies the updated preview. Saved settings with no separate
reduction value start at the previous combined setting. Reduction preserves
foreground marks and retains at least one measured background mark when candidates
exist. Changing reduction alone keeps manual recoloring when the updated artwork
has the same placement data. If the placement data changes, the studio clears
those edits and displays a notice. See the [feature roadmap](ROADMAP.md) for
further subject and background detail controls.

## Historical private review and remaining limits

Before the blur-first revision, private reviews used source panels extracted
from the user's screenshots: the costume pair (300 × 345) and sideways outdoor
pair (300 × 346). Matched proofs used 5 × 7 in, 60 columns, 12 colors and 2–3.2 mm
dots. Removing the gray-paper expansion restored clothing and background regions.
Keeping all background marks made the wall compete with the people, so lower
background coverage was selected instead. Rotated inference increased the outdoor
photo's detected face count from one to two, and measured feature placement added
structure around both faces and the sunglasses.

Those proofs showed better retained structure at screenshot resolution. Both
people were still difficult to read at small scale. Hair, roof shadows and
glasses could merge, and white clothing remained weak. The temporary private
proofs did not survive the restart. Current blur-first proof coverage is limited
to public fixtures and synthetic eyewear. Physical marker and paper review,
Safari/Firefox and user visual acceptance remain pending.

## End-to-end brush proofs

At 8 × 10 in with a 12-color budget, a targeted Preserve stroke makes the
synthetic thin rims and bridge visible in packed dots and printable symbols.
A synthetic white jacket still shares the pale background's main ink even at
the full palette budget. Two painted Simplify treatments smoothed local tones
but made a synthetic colorful patch more prominent, so the production brush
continues to adjust priority only. See the stage images and reproduction
commands in [Importance Brush Research](IMPORTANCE_BRUSH_RESEARCH.md).

Unit tests cover retained background tones, strict whites, explicit removal,
physical/legacy geometry, optional-field validation and round trips. Browser tests
cover rotated landmark coordinates, local-only inference, saved-subject review,
Undo/Redo, comparison PDF and original upload bytes. See [TESTING](TESTING.md) and
[HANDOFF](HANDOFF.md) for final checks.
