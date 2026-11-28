# Next session prompt

This is the brief used for the completed November 23 brush pass. See
[HANDOFF](HANDOFF.md) for current priorities and
[IMPORTANCE_BRUSH_RESEARCH](IMPORTANCE_BRUSH_RESEARCH.md) for the outcome.

---

Continue improving PictureToDots in `/Users/krissutantio/Documents/ChatGPT/PictureToDots`.
Read `AGENTS.md`, `docs/HANDOFF.md`, `docs/PRODUCT_DIRECTION.md` and the first two
proposals in `docs/ROADMAP.md`, then only the focused technical/research documents needed.
Use Sol agents for implementation, independent evaluation and code review; act as
the director who inspects the proof images and approves or rejects each change.

The goal is recognizable subjects through coherent silhouettes and useful measured
features, with simpler eyes/nose/brows and glasses preserved where feasible. Retain
a quieter but meaningful background and distinguish white clothing from paper.
Avoid adding many special-case rules. Larger pages are allowed only as explicit
choices; don't silently change crop, sampling, palette or physical marker limits.

Start with a bounded end-to-end evaluation of the existing Preserve/Simplify brush.
Compare no stroke against targeted Preserve on thin glasses and white clothing;
include a colorful/interior background and a nonportrait control. Use available
local/public fixtures, label synthetic examples, and report if real reference
coverage is unavailable. Keep private photos and derivatives untracked/local.
Inspect accepted crop, prepared tones, ink assignments, final colored dots and
printable symbols at matched settings. A retained-tone proof alone is not success.

Use the evidence to select one small reversible improvement. The next candidate
is local simplification of a painted colorful/interior area that reduces texture
while retaining broad shapes; the current border-neutral background estimate does
not provide that capability. If Preserve loses detail later in the pipeline, fix
that demonstrated bottleneck first. Prototype alternatives outside production,
compare actual proofs, and reject extra rules or dot density without a clear gain.
Do not restart rejected face-median, blanket-spacing or minimum-dot-retry trials
without a new hypothesis. Per-face treatment controls and page-size previews come
later unless this evaluation supplies a concrete reason to prioritize them.

Preserve original bytes, source-coordinate edits, enabled physical inks, minimum
sizes/gaps, deterministic mark IDs and old saved artwork. Verify undo/redo, crop
and rotation, backups, manual recoloring and worker/cache transitions. Use relevant
unit tests, build, affected browser tests, then the full suite before handoff.
The last code baseline is `5331741`: 52 unit tests and 22 Chromium scenarios passed.
Inspect the actual checkout before assuming its state. Do not run the research
harness concurrently with e2e, which clears `test-results/`.

Complete the selected improvement if the evidence supports it; otherwise deliver
the reproducible rejected comparison and the next justified hypothesis. Update the
focused research/behavior docs and concise HANDOFF with exact settings, artifacts,
checks, decisions and remaining limits. Keep a feedback loop between agents and
your visual review. Do not push or deploy unless I explicitly request it.
