# Product direction

## Visual goal

Make a photo recognizable as an approachable dot-by-letter coloring page. At a
glance, the person or object should read from coherent boundaries and a few useful
shapes; each mark must remain physically colorable. The target is an intentional
simplification, not maximum photographic detail or maximum dot count.

The user's firefighter example succeeded in communicating the person through the
outline and major features. The couple and sideways-photo results showed that
scattered colored dots alone can lose the subject. The private winter Lifelines
page suggests connected same-color chains and coherent broad fills. It is visual
inspiration, not a specification to copy or proof of its interior dimensions.

## What to preserve and simplify

| Preserve                                          | Simplify                                     | Check in the final dot proof                                |
| ------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------- |
| Subject silhouette, head/hair/clothing boundaries | Incidental texture and small tonal variation | Can the subject be recognized without the source beside it? |
| Measured glasses and distinctive accessories      | Eyes, nose and eyebrows when too small/noisy | Do glasses read as a shape without fabricated detail?       |
| Main scene shapes and useful setting              | Competing background clutter                 | Is the setting present without competing with the subject?  |
| White clothing and meaningful pale shapes         | Tiny bright flecks                           | Is the garment separate from paper and background?          |
| Actual enabled ink identities and printable marks | Excessive coloring workload                  | Do colors, glyphs and gaps work at actual print size?       |

Simple faces may be soft tonal areas or measured flat tones; a single-color face
is an option to evaluate, not a universal requirement. The rejected median rectangle
must not return unchanged. Do not mistake low priority for automatic deletion or
model-inferred landmarks for the user's explicit Keep intent.

## Product choices

- Start from a useful automatic result, then offer small reversible corrections.
  Build on the current importance brush rather than duplicating it.
- Keep background tone smoothing, dot reduction and face treatment conceptually
  separate. Existing names and limitations should explain what actually changes.
- Let the user choose a larger page. Never silently change grid, marker limits,
  palette budget or framing to make a comparison look better.
- The physical palette constrains the result. Calibration already exists; physical
  validation and easier capture are future improvements, not a missing foundation.
- Preserve static, local-only operation and original bytes. Saved artwork and manual
  edits must not be silently regenerated or attached to a different mark identity.

## Director and Sol feedback loop

1. State the visible failure and one hypothesis. Read prior decisions and rejected
   trials before adding a threshold, exception or new model.
2. Delegate implementation/experiment to Sol, and evaluation/review to a different
   Sol agent where useful. Give each agent file ownership and the same acceptance
   criteria; keep dependent changes coordinated.
3. Hold source/crop, palette, sampling, page size and physical bounds fixed within
   each comparison. Change one method at a time. Label synthetic fixtures clearly.
4. Inspect stages: original crop → prepared tones → ink assignments → final marks.
   This locates whether blur, quantization or packing caused the failure.
5. Root reviews thumbnail, enlarged detail and actual-size export. Evaluate coherent
   shapes, retained scene context and coloring effort. Metrics diagnose; they do not
   certify likeness. Test portraits plus a nonportrait control and negative cases.
6. Accept the smallest useful change, ask for a revision, or reject it with evidence.
   Keep physical safety, deterministic IDs, source preservation, backups, undo and
   worker/cache behavior covered. Do not weaken constraints merely to increase count.
7. Record settings, fixtures, proof paths, results, remaining limits and why the
   candidate was accepted/rejected. Keep public reproducible artifacts; private
   references stay local. Update HANDOFF concisely and the focused research document.

This is a working method, not a demand to build every possible feature or run every
experiment in one session. Prefer a completed, reviewable improvement over several
unfinished controls. New hypotheses can reopen earlier ideas when the reason and
new evidence are explicit.

## Success and uncertainty

A promising digital proof is an intermediate result. Synthetic glasses do not
validate varied real frames. A sampled-tone correction does not establish packed-dot
improvement. Printed symbol readability, ink spread, paper color and lighting still
need physical checks. The user ultimately judges whether the abstraction feels right.
