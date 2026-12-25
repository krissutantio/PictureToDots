import { portraitPriority } from "./portrait";
import { averageMaskColors, shapeMask } from "./shape-mask";
import { processShapeDots } from "./shape-dots";
import { cropPoint } from "./crop";
import type { Face } from "./subject-types";
import { supportsPreserveWhites } from "./white-settings";
import { preserveWhiteMarks } from "./preserve-whites";
import { freeDotMarks } from "./free-dots";
import { geometry, processPixels } from "./processing";
import {
  featurePrepare,
  featureMetrics,
  comparisonPriorities,
  subjectDitherForeground,
} from "./features";
import type { Settings, Artwork } from "./types";
self.onmessage = ({ data: job }) => {
  try {
    const detailField = (
      art: Artwork,
      settings: Settings,
      data: Uint8ClampedArray,
      importance?: Float32Array,
      portraitEvidence?: Float32Array,
      portraitToneArea?: Uint8Array,
      foreground?: Float32Array,
    ) => {
      if (art.mode !== "dots" || !job.inputWidth) return art;
      const detail = processPixels(
        data,
        job.inputWidth,
        job.inputHeight,
        {
          ...settings,
          mode: "dots",
          smoothing: 0,
          dither: false,
          background: "keep",
          colors: art.palette.length,
        },
        art.palette,
      );
      const reduction = Math.sqrt(
        (settings.backgroundDotReduction ?? settings.backgroundSimplification) /
          100,
      );
      art.dotField = {
        width: job.inputWidth,
        height: job.inputHeight,
        assignments: detail.assignments,
        importance: importance ? Array.from(importance) : undefined,
        backgroundQuietV1: foreground
          ? Array.from(foreground, (v) => (1 - v) * reduction)
          : undefined,
        portraitV3:
          portraitEvidence && portraitToneArea
            ? {
                evidence: Array.from(portraitEvidence),
                toneArea: Array.from(portraitToneArea),
              }
            : undefined,
      };
      if (settings.background !== "keep")
        art.dotField.assignments = detail.assignments.map(
          (v: number, i: number) => {
            const x = i % job.inputWidth,
              y = Math.floor(i / job.inputWidth),
              cell =
                Math.min(
                  art.height - 1,
                  Math.floor((y / job.inputHeight) * art.height),
                ) *
                  art.width +
                Math.min(
                  art.width - 1,
                  Math.floor((x / job.inputWidth) * art.width),
                );
            return art.assignments[cell] < 0 ? -1 : v;
          },
        );
      return art;
    };
    const run = (settings: Settings): Artwork => {
      if (settings.mode === "dots" && settings.shapeMask) {
        if (settings.shapeDots)
          throw Error("Choose either Shape mask or Shape-first dots.");
        const w = job.inputWidth ?? job.width;
        const h = job.inputHeight ?? job.height;
        const source = job.data as Uint8ClampedArray;
        const backgroundDotReduction =
          settings.backgroundDotReduction ?? settings.backgroundSimplification;
        const foreground =
          settings.shapeMask.mode === "dither" &&
          settings.shapeMask.subjectAwareV1 === 1 &&
          backgroundDotReduction > 0 &&
          backgroundDotReduction <= 100
            ? subjectDitherForeground(
                source,
                w,
                h,
                job.width,
                settings,
                job.analysis,
                job.strokes || [],
                job.rect,
              )
            : undefined;
        const occupancy = shapeMask(
          source,
          w,
          h,
          job.width,
          job.height,
          settings.shapeMask,
          foreground ? { foreground, backgroundDotReduction } : undefined,
        );
        const colors = averageMaskColors(source, w, h, job.width, job.height);
        const art = processPixels(
          source,
          job.width,
          job.height,
          settings,
          job.markers,
          undefined,
          { occupancy, colors },
        );
        if (
          settings.shapeMask.adaptive === 1 &&
          settings.dotLayout === "adaptive" &&
          settings.dotLayoutVersion >= 2
        ) {
          const coarseCell = (index: number) => {
            const x = index % w;
            const y = Math.floor(index / w);
            return (
              Math.floor(((y + 0.5) * job.height) / h) * job.width +
              Math.floor(((x + 0.5) * job.width) / w)
            );
          };
          art.dotField = {
            width: w,
            height: h,
            assignments: Array.from(
              { length: w * h },
              (_, i) => art.assignments[coarseCell(i)],
            ),
            shapeMaskV1: Array.from(
              { length: w * h },
              (_, i) => occupancy[coarseCell(i)],
            ),
          };
        }
        return art;
      }
      if (settings.mode === "dots" && settings.shapeDots)
        return processShapeDots(
          job.baselineData || job.data,
          job.width,
          job.height,
          settings,
          job.markers,
        );
      if (settings.priority === "Color Accuracy" || !job.inputWidth)
        return detailField(
          processPixels(
            job.baselineData || job.data,
            job.width,
            job.height,
            settings,
            job.markers,
          ),
          settings,
          job.data,
        );
      // Strategy comparisons share a job, but only the portrait arm may use
      // crop landmarks. Keep the original saliency, subject box and source data.
      const recovered =
        settings.priority === portraitPriority && job.cropFaces?.length;
      const analysis = recovered
        ? { ...job.analysis, faces: job.cropFaces }
        : job.analysis;
      const prepared = featurePrepare(
        job.data,
        job.inputWidth,
        job.inputHeight,
        job.width,
        job.height,
        settings,
        analysis,
        job.strokes || [],
        job.rect,
        job.originalFaceAnchors,
      );
      const art = processPixels(
        prepared.data,
        job.width,
        job.height,
        settings,
        job.markers,
        prepared.features,
      );
      art.diagnostics = {
        importance: Array.from(prepared.features.importance),
        edges: Array.from(prepared.features.edges),
        metrics: featureMetrics(
          art,
          prepared.data,
          prepared.features,
          analysis,
          job.rect,
          settings,
        ),
      };
      if (recovered) art.diagnostics.metrics.cropFaceRecovery = true;
      detailField(
        art,
        settings,
        prepared.detailData,
        prepared.detailImportance,
        prepared.portraitEvidence,
        prepared.portraitToneArea,
        prepared.detailSubjectForeground,
      );
      if (
        settings.preserveWhites &&
        supportsPreserveWhites(settings) &&
        art.dotField
      ) {
        const g = geometry(settings, art.width, art.height);
        const raw = freeDotMarks(art, settings, g);
        const faces = (analysis?.faces ?? []).map(({ box }: Face) => {
          const a = cropPoint(box, job.rect, settings.rotation);
          const b = cropPoint(
            { x: box.x + box.width, y: box.y + box.height },
            job.rect,
            settings.rotation,
          );
          return {
            box: {
              x: Math.min(a.x, b.x),
              y: Math.min(a.y, b.y),
              width: Math.abs(b.x - a.x),
              height: Math.abs(b.y - a.y),
            },
          };
        });
        const kept = preserveWhiteMarks(
          art,
          g,
          raw,
          faces,
          job.data,
          job.markers,
        );
        // Save only placement decisions. Never retain sampled photo pixels.
        const colors = new Map(
          kept.map((m) => [m.id, m.color ?? art.assignments[m.cell]]),
        );
        art.whiteMarksV1 = [];
        if (kept.length)
          for (const m of raw) {
            const color = colors.get(m.id) ?? -1;
            if (color !== (m.color ?? art.assignments[m.cell]))
              art.whiteMarksV1.push([m.id, color]);
          }
      }
      return art;
    };
    const art = run(job.settings);
    let comparisons: Record<string, Artwork> | undefined;
    if (
      job.compare &&
      !job.settings.shapeDots &&
      !(job.settings.mode === "dots" && job.settings.shapeMask)
    ) {
      comparisons = {};
      for (const priority of comparisonPriorities(job.settings))
        comparisons[priority] =
          priority === job.settings.priority
            ? art
            : run({ ...job.settings, priority });
    }
    self.postMessage({ art, comparisons });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
