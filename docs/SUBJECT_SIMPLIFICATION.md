# Subject silhouette

Choose **Conversion priority → Subject Silhouette** for simpler detected face tones
and a quieter setting that remains visible. Strategies and its PDF compare Color
Accuracy, Feature Preservation and Subject Silhouette at the same crop, resolution,
color budget and physical marker sizes.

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
Negative strokes reduce placement evidence while broad dark tones can still
survive blur. Physical mark support and spacing determine whether a dot fits.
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

## Visual review and remaining limits

Private reviews used source panels extracted from the user's screenshots, not the
original full-resolution photos: the costume pair (300 × 345) and sideways outdoor
pair (300 × 346). Matched proofs used 5 × 7 in, 60 columns, 12 colors and 2–3.2 mm
dots. Removing the gray-paper expansion restored clothing and background regions.
Keeping all background marks made the wall compete with the people, so lower
background coverage was selected instead. Rotated inference increased the outdoor
photo's detected face count from one to two, and measured feature placement added
structure around both faces and the sunglasses.

This is an improvement in retained structure, not verified likeness. Both people
can still be difficult to read at small scale; hair, roof shadows and glasses can
merge, and white clothing remains weak. Face-tone selection is heuristic and can
miss skin under unusual lighting. Physical marker/paper review, Safari/Firefox and
user visual acceptance remain pending. The screenshot comparison files were
transient private artifacts and may not survive an environment restart.

Unit tests cover retained background tones, strict whites, explicit removal,
physical/legacy geometry, optional-field validation and round trips. Browser tests
cover rotated landmark coordinates, local-only inference, saved-subject review,
Undo/Redo, comparison PDF and original upload bytes. See [TESTING](TESTING.md) and
[HANDOFF](HANDOFF.md) for final checks.
