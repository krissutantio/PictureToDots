import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { format } from "prettier";

const [proofDirectory, artifactDirectory, name] = process.argv.slice(2);
assert(
  proofDirectory && artifactDirectory && name,
  "Pass the proof directory, artifact directory, and output name",
);
const summary = JSON.parse(
  await readFile(join(proofDirectory, "summary.json"), "utf8"),
);
assert(summary.maskLayout, "Expected a Shape mask proof run");
assert.deepEqual(summary.external, []);
await mkdir(artifactDirectory, { recursive: true });
const booklet = await PDFDocument.create({ updateMetadata: false });
booklet.setTitle(`Shape mask matched proofs — ${name}`);
for (const { id, budget, results } of summary.cases) {
  const stem = `${id}-${budget}`;
  await copyFile(
    join(proofDirectory, `${stem}-dots.png`),
    join(artifactDirectory, `shape-mask-${name}-${stem}.png`),
  );
  for (const [arm, { workerMs, packingMs, ...measurements }] of Object.entries(
    results,
  )) {
    results[arm] = measurements;
    const paper = await PDFDocument.load(
      await readFile(join(proofDirectory, `${stem}-${arm}.pdf`)),
    );
    assert.deepEqual(
      paper.getPages().map((page) => page.getSize()),
      [
        {
          width: summary.settings.width * 72,
          height: summary.settings.height * 72,
        },
      ],
    );
    const [page] = await booklet.copyPages(paper, [0]);
    booklet.addPage(page);
  }
}
delete summary.baseline;
await writeFile(
  join(artifactDirectory, `shape-mask-${name}.pdf`),
  await booklet.save(),
);
await writeFile(
  join(artifactDirectory, `shape-mask-${name}.json`),
  await format(JSON.stringify(summary), { parser: "json" }),
);
