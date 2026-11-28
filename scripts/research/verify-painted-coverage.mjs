import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const [proofPath, negativePath] = process.argv.slice(2);
assert(
  proofPath && negativePath,
  "Pass the painted and unpainted proof directories",
);
const read = async (path, name) =>
  JSON.parse(await readFile(join(path, `${name}.json`), "utf8"));
const summary = await read(proofPath, "summary");
assert.deepEqual(summary.external, []);
for (const { id, budget, results } of summary.cases) {
  const name = `${id}-${budget}`;
  const current = await read(proofPath, `${name}-correction`);
  const candidate = await read(proofPath, `${name}-painted-coverage`);
  const { paintedSimplify: mask, ...field } = candidate.art.dotField;
  assert.equal(mask.length, current.inputWidth * current.inputHeight);
  assert(mask.every((value) => value === 0 || value === 1));
  candidate.art.dotField = field;
  const { marks: currentMarks, ...currentFields } = current;
  const { marks: candidateMarks, ...candidateFields } = candidate;
  assert.deepEqual(
    candidateFields,
    currentFields,
    `${name} preparation changed`,
  );
  assert.deepEqual(
    results.correction.strokes,
    results["painted-coverage"].strokes,
  );
  const { geometry, width, height, inputWidth, inputHeight } = current;
  const painted = (mark) => {
    const x = Math.floor(
      ((mark.x - geometry.left) / (width * geometry.pitch)) * inputWidth,
    );
    const y = Math.floor(
      ((mark.y - geometry.top) / (height * geometry.pitch)) * inputHeight,
    );
    return mask[y * inputWidth + x] === 1;
  };
  const retained = new Set(candidateMarks.map(({ id }) => id));
  assert.deepEqual(
    candidateMarks,
    currentMarks.filter(({ id }) => retained.has(id)),
  );
  const removed = currentMarks.filter(({ id }) => !retained.has(id));
  assert(
    removed.length > 0 && removed.every(painted),
    `${name} removal escaped the mask`,
  );
  const local = currentMarks.filter(painted);
  const area = (marks) =>
    marks.reduce((sum, { diameter }) => sum + (Math.PI * diameter ** 2) / 4, 0);
  console.log(
    `${name}: ${removed.length}/${local.length} painted marks removed; ${((100 * area(removed)) / area(local)).toFixed(1)}% less local fill area`,
  );
}
const negative = await read(negativePath, "summary");
assert.deepEqual(negative.external, []);
for (const { id, budget } of negative.cases) {
  const name = `${id}-${budget}`;
  assert.deepEqual(
    await read(negativePath, `${name}-baseline`),
    await read(negativePath, `${name}-painted-coverage`),
    `${name} unpainted control changed`,
  );
  console.log(`${name}: unpainted control identical`);
}
