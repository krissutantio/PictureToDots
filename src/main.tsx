import { autoShapeFills } from "./shape-auto-fill";
import { portraitPriority } from "./portrait";
import { supportsPreserveWhites } from "./white-settings";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Upload,
  Download,
  Plus,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  RotateCw,
  Undo2,
  Redo2,
  Check,
  ShieldCheck,
  BookOpen,
  Flower2,
  Grid2X2,
  PenLine,
  FolderOpen,
  ChevronRight,
  PanelLeft,
  ZoomIn,
  ZoomOut,
  Save,
} from "lucide-react";
import {
  defaults,
  difficulty,
  letter,
  type Project,
  type Settings,
  type Palette,
  type Notebook,
  type NotebookEntry,
  type Artwork,
} from "./types";
import paletteData from "./palettes.json";
import { sampleImage, normalizeFile } from "./samples";
import {
  saveProject,
  getProjects,
  deleteProject,
  savePreference,
  getPreference,
  getNotebooks,
  saveNotebookEntry,
  activateNotebook,
  deleteNotebookEntry,
  validateProject,
  validateNativePalette,
} from "./storage";
import { artworkSVG, download, editedArt, pngExport } from "./render";
import {
  printWarnings,
  geometry,
  regionsFor,
  simplifyRegions,
} from "./processing";
import {
  artworkPDF,
  keyPDF,
  calibrationPDF,
  protectivePDF,
  notebookZIP,
  guideSteps,
  estimatedCost,
  documentPDF,
} from "./export";
import { CropEditor } from "./CropEditor";
import { BrushComparison } from "./BrushComparison";
import { ImportanceEditor } from "./ImportanceEditor";
import { StrategyComparison } from "./StrategyComparison";
import { PageSizeComparison } from "./PageSizeComparison";
import { AdditionalFaces } from "./AdditionalFaces";
import { FaceTreatmentEditor } from "./FaceTreatmentEditor";
import { ShapeDotsEditor } from "./ShapeDotsEditor";
import { ShapeMaskControls } from "./ShapeMaskControls";
import { convertArtwork } from "./convert";
import { prepareInput, originalData } from "./input";
import { analyzeSource } from "./analysis";
import {
  comparisonPriorities,
  priorities,
  portraitPreset,
  portraitStartingPoint,
} from "./features";
import { rotatePoint } from "./crop";
import type { Box, SubjectKind, ImportanceStroke } from "./subject-types";
import type { Marker } from "./types";
import { dotMarks, dotPlacementWarnings } from "./dots";
import { MarkerGlyph } from "./MarkerGlyph";
import { CalibrationReview } from "./CalibrationReview";
import {
  isSwatchHex,
  sampleCalibration,
  swatchesPerSheet,
  type SwatchSample,
} from "./calibration";
import {
  markerLabel,
  symbolDescription,
  paletteIdentity,
  contrastInk,
  withSymbols,
} from "./symbols";
import legacyDemo from "./legacy-demo-palette.json";
import { StepPanel } from "./StepPanel";
import {
  MobileStudioNav,
  MobileSheetHeader,
  type MobilePanel,
} from "./MobileStudio";
import { Home } from "./Home";
import { MarkerCollection, MarkerSummary } from "./MarkerCollection";
import { MarkerLibrary } from "./MarkerLibrary";
import { inkCounts, editedPalette, colorSource } from "./markerUsage";
import { MarkerReview } from "./MarkerReview";
import { PreviewTabs } from "./PreviewTabs";
import "./style.css";
import "./studio.css";
import "./workflow.css";
import "./mobile-studio.css";
import { AppNavigation } from "./AppNavigation";
import "./touch.css";
const pageSizes = [
  { width: 5, height: 7, label: "5 × 7 in" },
  { width: 8, height: 10, label: "8 × 10 in" },
  { width: 8.5, height: 11, label: "US Letter · 8.5 × 11 in" },
];
const presentationKeys = new Set([
  "dotLayout",
  "dotLayoutVersion",
  "stagger",
  "labels",
  "lineLabels",
  "diameter",
  "minDot",
  "guide",
  "thickness",
  "tip",
  "bleed",
]);
const variantKey = (p: Project, settings = p.settings) => {
  if (settings.mode === "dots" && settings.shapeDots)
    return JSON.stringify([
      p.id,
      p.image,
      "shape-dots",
      settings.width,
      settings.height,
      settings.margin,
      settings.binding,
      settings.rotation,
      settings.crop,
      settings.cropX,
      settings.cropY,
      settings.columns,
      settings.colors,
      settings.minDot,
      settings.diameter,
      settings.brightness,
      settings.contrast,
      settings.saturation,
      settings.smoothing,
      settings.edgePreservation,
      p.framing,
      paletteIdentity(p.palette.markers),
    ]);
  if (settings.mode === "dots" && settings.shapeMask) {
    const { subjectAwareV1, ...mask } = settings.shapeMask;
    const reduction =
      settings.backgroundDotReduction ?? settings.backgroundSimplification;
    return JSON.stringify([
      p.id,
      p.image,
      "shape-mask",
      settings.width,
      settings.height,
      settings.margin,
      settings.binding,
      settings.rotation,
      settings.crop,
      settings.cropX,
      settings.cropY,
      settings.columns,
      settings.colors,
      mask,
      settings.priority === "Subject Silhouette",
      settings.shapeMask.adaptive === 1 &&
        settings.dotLayout === "adaptive" &&
        settings.dotLayoutVersion >= 2,
      p.framing,
      paletteIdentity(p.palette.markers),
      ...(mask.mode === "dither" && subjectAwareV1 === 1 && reduction > 0
        ? [
            subjectAwareV1,
            reduction,
            p.analysis,
            p.importanceStrokes,
            settings.preserveHair,
            settings.facialDetail,
            settings.minFeatureSize,
          ]
        : []),
    ]);
  }
  return JSON.stringify([
    p.id,
    p.image,
    settings.mode === "dots" &&
      settings.dotLayout === "adaptive" &&
      settings.dotLayoutVersion >= 2,
    Object.fromEntries(
      Object.entries(settings).filter(
        ([key]) =>
          !presentationKeys.has(key) &&
          key !== "shapeMask" &&
          key !== "preserveWhites",
      ),
    ),
    paletteIdentity(p.palette.markers),
    p.framing,
    // White overrides target the packed marks. Keep legacy/off cache keys
    // unchanged, but recompute the overrides when physical packing changes.
    ...(settings.preserveWhites && supportsPreserveWhites(settings)
      ? [
          [
            "whiteMarksV1",
            settings.minDot,
            settings.diameter,
            settings.dotLayout,
            settings.dotLayoutVersion,
          ],
        ]
      : []),
    settings.priority === "Color Accuracy" ? undefined : p.analysis,
    settings.priority === "Color Accuracy" ? undefined : p.importanceStrokes,
    ...(settings.mode === "dots" &&
    settings.priority === portraitPriority &&
    p.portraitFaces
      ? [p.portraitFaces]
      : []),
    ...(settings.mode === "dots" &&
    settings.priority === "Subject Silhouette" &&
    p.originalFaceAnchors?.length
      ? [p.originalFaceAnchors]
      : []),
  ]);
};
const initialPalette: Palette = {
  name: paletteData.name,
  verified: false,
  paper: paletteData.paper,
  markers: paletteData.markers,
};
const makeProject = (name = "Wildflower study", kind = "Flowers"): Project => ({
  version: 1,
  id: crypto.randomUUID(),
  title: name,
  image: sampleImage(kind),
  settings: { ...defaults },
  palette: structuredClone(initialPalette),
  edits: {},
  updated: Date.now(),
});
const initialNotebook: Notebook = {
  title: "Little moments in color",
  pages: [],
  numbering: true,
  protective: "removable",
  paperGsm: 140,
  boardMm: 1.8,
  quantity: 1,
  paperCost: 0.2,
  coverCost: 0.5,
  boardCost: 0.75,
  plasticCost: 0.5,
  bindingCost: 1,
  laborCost: 3,
};
const untitledNotebook: Notebook = {
  ...initialNotebook,
  title: "Untitled notebook",
};
function App() {
  const [cropOpen, setCropOpen] = useState(false);
  const [pageComparisonOpen, setPageComparisonOpen] = useState(false);
  const [faceSearch, setFaceSearch] = useState<Project>();
  const [faceTreatmentOpen, setFaceTreatmentOpen] = useState(false);
  const [shapeDotsOpen, setShapeDotsOpen] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState("");
  const [analysisRequest, setAnalysisRequest] = useState(0);
  const lastAnalysisRequest = useRef(0);
  const [comparisons, setComparisons] = useState<Record<string, Artwork>>({});
  const [project, setProject] = useState<Project>(() => makeProject());
  const [tab, setTab] = useState("Home");
  const [activeStep, setActiveStep] = useState(1);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("steps");
  const controlsPanel = useRef<HTMLElement>(null);
  const detailsContent = useRef<HTMLDivElement>(null);
  const detailsPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (
      mobilePanel === "export" ||
      mobilePanel === "edit" ||
      mobilePanel === "colors"
    ) {
      detailsPanel.current?.scrollTo(0, 0);
      detailsContent.current?.scrollTo(0, 0);
    }
  }, [mobilePanel]);
  useEffect(() => {
    controlsPanel.current?.scrollTo(0, 0);
  }, [activeStep, mobilePanel]);
  const [mobileSheetSize, setMobileSheetSize] = useState(56);
  const [notebookLibrary, setNotebookLibrary] = useState<NotebookEntry[]>([]);
  const activeNotebook = notebookLibrary[0];
  const notebook = activeNotebook?.notebook ?? untitledNotebook;
  const [compareBrush, setCompareBrush] = useState(false);
  const [preview, setPreview] = useState("Colored");
  const [busy, setBusy] = useState(false);
  const [conversionAttempt, setConversionAttempt] = useState(0);
  const [failedConversion, setFailedConversion] = useState<string>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Project[]>([]);
  const [panelsHidden, setPanelsHidden] = useState(false);
  useEffect(() => setPanelsHidden(false), [tab, project.id]);
  const [zoom, setZoom] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 600, height: 600 });
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setStageSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [tab, preview]);
  const [paint, setPaint] = useState<number | null>(null);
  const [merge, setMerge] = useState(false);
  const [firstRegion, setFirstRegion] = useState<number | null>(null);
  const [past, setPast] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const readyHistory = useRef(new WeakSet<Project>());
  const [exporting, setExporting] = useState(false);
  const [ready, setReady] = useState(false);
  const [storageAttempt, setStorageAttempt] = useState(0);
  const [storageFailed, setStorageFailed] = useState(false);
  const notebookWrite = useRef(0);
  const [calibrationSheet, setCalibrationSheet] = useState(1);
  const [calibrationBusy, setCalibrationBusy] = useState(false);
  const [calibrationDraft, setCalibrationDraft] = useState<{
    projectId: string;
    palette: Palette;
    sheet: number;
    samples: SwatchSample[];
  }>();
  const calibrationJob = useRef(0);
  const chartSheets = Math.ceil(
    project.palette.markers.length / swatchesPerSheet,
  );
  const chartSheet = Math.max(1, Math.min(calibrationSheet, chartSheets));
  const calibrationContext = useRef({
    projectId: project.id,
    palette: project.palette,
    tab,
  });
  calibrationContext.current = {
    projectId: project.id,
    palette: project.palette,
    tab,
  };
  const isCurrentCalibration = (draft: {
    projectId: string;
    palette: Palette;
  }) =>
    calibrationContext.current.tab === "Marker Sets" &&
    calibrationContext.current.projectId === draft.projectId &&
    calibrationContext.current.palette === draft.palette;
  const upload = useRef<HTMLInputElement>(null),
    importInput = useRef<HTMLInputElement>(null),
    paletteInput = useRef<HTMLInputElement>(null),
    calibrationInput = useRef<HTMLInputElement>(null);
  const processedKey = useRef<string | undefined>(undefined);
  const reductionSource = useRef<Artwork | undefined>(undefined);
  const revision = useRef(0),
    dragging = useRef(false);
  const s = project.settings;
  const maskActive = s.mode === "dots" && !!s.shapeMask;
  const ordinaryDotArt = s.mode === "dots" && !s.shapeDots && !maskActive;
  const matchesPreset = (preset: Partial<Settings>) =>
    Object.entries(preset).every(
      ([key, value]) => s[key as keyof Settings] === value,
    );
  const portraitStartingPointActive = matchesPreset(portraitStartingPoint);
  const featurePortraitPresetActive = matchesPreset(portraitPreset);
  const subjectAwareMask =
    s.mode === "dots" &&
    s.shapeMask?.mode === "dither" &&
    s.shapeMask.subjectAwareV1 === 1;
  const maskReferenceSpacing =
    s.shapeMask?.adaptive === 1 &&
    s.dotLayout === "adaptive" &&
    s.dotLayoutVersion >= 2;
  const processingKey = variantKey(project);
  const showBackgroundDotReduction =
    s.priority === "Subject Silhouette" &&
    s.mode === "dots" &&
    s.dotLayout === "adaptive" &&
    s.dotLayoutVersion === 3 &&
    !!project.art?.dotField?.backgroundQuietV1;
  const backgroundDotReduction =
    s.backgroundDotReduction ?? s.backgroundSimplification;
  const useMaskForeground = subjectAwareMask && backgroundDotReduction > 0;
  const currentArtwork =
    !!project.art && processedKey.current === processingKey;
  const canSaveProject =
    ready &&
    !busy &&
    !exporting &&
    (currentArtwork || (project.cropReview && !project.art));
  const art = currentArtwork ? editedArt(project) : undefined;
  const placedDots =
    currentArtwork && project.art && s.mode === "dots"
      ? dotMarks(
          project.art,
          s,
          geometry(s, project.art.width, project.art.height),
          project,
        )
      : [];
  const [showPalette, setShowPalette] = useState(false);
  const inkForDot = (mark: (typeof placedDots)[number]) =>
    (mark.kind
      ? mark.color
      : (project.edits[mark.id] ?? project.edits[mark.cell] ?? mark.color)) ??
    art?.assignments[mark.cell] ??
    -1;
  const visibleDots = placedDots.filter((mark) => inkForDot(mark) >= 0);
  const usedInks = inkCounts(
    s.mode === "dots"
      ? visibleDots.map(inkForDot)
      : (art?.regions
          .map((region) => region.color)
          .filter((index) => index >= 0) ?? []),
  );
  const fontRange = visibleDots.reduce(
    (range, mark) => [
      Math.min(range[0], mark.font),
      Math.max(range[1], mark.font),
    ],
    [Infinity, 0],
  );
  const guideSize =
    s.mode === "dots"
      ? !s.labels
        ? "Off"
        : visibleDots.length
          ? `${fontRange[0].toFixed(1)}${fontRange[1] - fontRange[0] > 0.05 ? `–${fontRange[1].toFixed(1)}` : ""} pt`
          : "—"
      : s.lineLabels
        ? "5.0 pt"
        : "Off";
  const eyeSeparationCells = art?.diagnostics?.metrics.eyeSeparationCells;
  const warnings = art
    ? [
        ...printWarnings(s, project.art!),
        ...(s.mode === "dots"
          ? dotPlacementWarnings(
              project.art!,
              s,
              geometry(s, art.width, art.height),
            )
          : []),
        ...(art.diagnostics?.metrics.warnings || []),
        ...(s.priority === portraitPriority &&
        s.mode === "dots" &&
        eyeSeparationCells !== undefined &&
        (eyeSeparationCells * geometry(s, art.width, art.height).pitch * 25.4) /
          72 <
          4 * s.minDot
          ? [
              "Eye spacing is small at this print size. Review the proof or try a closer crop or larger page.",
            ]
          : []),
      ]
    : [];
  const settings = (patch: Partial<Settings>, remember = false) => {
    const keys = Object.keys(patch);
    const whitesOnly = keys.length === 1 && keys[0] === "preserveWhites";
    const reductionOnly =
      !maskActive && keys.length === 1 && keys[0] === "backgroundDotReduction";
    const presentationOnly = keys.every((key) => presentationKeys.has(key));
    if (!presentationOnly)
      reductionSource.current = reductionOnly ? project.art : undefined;
    setPaint(null);
    if (
      remember ||
      project.settings.shapeDots ||
      maskActive ||
      "shapeMask" in patch
    ) {
      const snapshot = structuredClone(project);
      rememberReadyArtwork(snapshot);
      setPast((history) => [...history.slice(-29), snapshot]);
    } else setPast([]);
    setFuture([]);
    setProject((p) => {
      const next = {
        ...p.settings,
        ...patch,
        ...(patch.mode === "lines" ? { shapeDots: undefined } : {}),
      };
      const maskChanged =
        next.mode === "dots" &&
        (p.settings.shapeMask || next.shapeMask) &&
        keys.some(
          (key) =>
            key === "shapeMask" ||
            key === "backgroundDotReduction" ||
            key === "dotLayout" ||
            key === "dotLayoutVersion",
        ) &&
        variantKey(p, next) !== variantKey(p);
      const maskUnchanged =
        maskActive &&
        !maskChanged &&
        keys.every(
          (key) => key === "shapeMask" || key === "backgroundDotReduction",
        );
      const resetShape =
        p.settings.shapeDots && variantKey(p, next) !== variantKey(p);
      const variants = { ...p.variants };
      if (reductionOnly || whitesOnly) delete variants[next.mode];
      if (
        patch.mode &&
        !p.settings.shapeDots &&
        p.art &&
        processedKey.current === variantKey(p)
      )
        variants[p.settings.mode] = {
          key: variantKey(p),
          art: p.art,
          edits: p.edits,
        };
      const cached = patch.mode ? variants[next.mode] : undefined;
      return {
        ...p,
        settings: next,
        variants,
        ...(resetShape
          ? { art: undefined, shapeFills: undefined, shapeOutline: undefined }
          : maskChanged
            ? { art: undefined }
            : {}),
        edits:
          !resetShape &&
          !maskChanged &&
          (p.settings.shapeDots ||
            whitesOnly ||
            reductionOnly ||
            presentationOnly ||
            maskUnchanged)
            ? p.edits
            : cached?.key === variantKey(p, next)
              ? cached.edits
              : {},
      };
    });
  };
  function changeShapeMask(mask: Settings["shapeMask"]) {
    if (s.shapeDots) return;
    settings({ shapeMask: mask });
  }
  const report = (e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setNotice("");
  };
  async function action(
    fn: () => Promise<unknown>,
    message = "Download ready",
  ) {
    setExporting(true);
    setError("");
    try {
      await fn();
      setNotice(message);
    } catch (e) {
      report(e);
    } finally {
      setExporting(false);
    }
  }
  useEffect(() => {
    setStorageFailed(false);
    setError("");
    Promise.all([
      getProjects(),
      getPreference("palette"),
      getNotebooks(initialNotebook),
    ])
      .then(([items, p, entries]) => {
        setSaved(items);
        setNotebookLibrary(entries);
        if (p) {
          const untouched =
            [
              "Ohuhu Maui 60 — calibration workspace",
              "Maui 60 workspace — unverified starter colors",
            ].includes(p.name) &&
            p.paper === "Uncoated paper, not yet calibrated" &&
            !p.verified &&
            !p.calibration &&
            [18, 60].includes(p.markers?.length) &&
            p.markers.every(
              (m: Marker, i: number) =>
                m.id === legacyDemo.markers[i].id &&
                m.hex === legacyDemo.markers[i].hex &&
                m.enabled &&
                m.name === legacyDemo.markers[i].name &&
                !m.code,
            );
          setProject((v) => ({
            ...v,
            palette: untouched ? initialPalette : p,
          }));
        }
        setReady(true);
      })
      .catch((error) => {
        setStorageFailed(true);
        report(error);
      });
  }, [storageAttempt]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    const needed =
      project.cropReview ||
      useMaskForeground ||
      (!maskActive &&
        (s.priority !== "Color Accuracy" ||
          analysisRequest > 0 ||
          preview === "Importance" ||
          preview === "Strategies"));
    if (
      !needed ||
      (project.analysis && lastAnalysisRequest.current === analysisRequest)
    )
      return;
    lastAnalysisRequest.current = analysisRequest;
    const controller = new AbortController(),
      id = project.id;
    setAnalysisStatus("Finding the main subject…");
    analyzeSource(project.image, controller.signal, setAnalysisStatus)
      .then((analysis) => {
        if (!controller.signal.aborted)
          setProject((p) =>
            p.id === id
              ? {
                  ...p,
                  analysis,
                  ...(useMaskForeground &&
                  variantKey(p) !== variantKey({ ...p, analysis })
                    ? { art: undefined, edits: {} }
                    : {}),
                }
              : p,
          );
      })
      .catch((e) => {
        if (e.name !== "AbortError") report(e);
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnalysisStatus("");
      });
    return () => {
      controller.abort();
      setAnalysisStatus("");
    };
  }, [
    project.id,
    project.image,
    analysisRequest,
    project.cropReview,
    s.priority,
    maskActive,
    useMaskForeground,
    preview === "Importance" || preview === "Strategies",
  ]);
  useEffect(() => {
    if (project.cropReview || shapeDotsOpen) {
      setBusy(false);
      return;
    }
    const key = processingKey;
    const cached = project.variants?.[s.mode];
    const current = processedKey.current === key && project.art;
    const compareStrategies = !maskActive && preview === "Strategies";
    if (current && !compareStrategies) {
      reductionSource.current = undefined;
      setBusy(false);
      return;
    }
    if (cached?.key === key && !compareStrategies) {
      processedKey.current = key;
      setProject((p) => ({ ...p, art: cached.art, edits: cached.edits }));
      setBusy(false);
      return;
    }
    const controller = new AbortController();
    const reductionBase = reductionSource.current;
    const job = ++revision.current;
    setBusy(true);
    setFailedConversion(undefined);
    setComparisons({});
    setError("");
    const timer = setTimeout(async () => {
      try {
        const input = await prepareInput(project);
        const result = await convertArtwork(
          project,
          input,
          controller.signal,
          compareStrategies,
        );
        if (controller.signal.aborted || job !== revision.current) return;
        if (!current) {
          const nextArt: Artwork =
            cached?.key === key ? cached.art : result.art;
          const reductionCheck =
            project.art &&
            reductionBase === project.art &&
            Object.keys(project.edits).length > 0;
          const geometryData = (art: Artwork) =>
            JSON.stringify(art, (key, value) =>
              key === "backgroundQuietV1" || key === "diagnostics"
                ? undefined
                : value,
            );
          const clearEdits =
            reductionCheck &&
            geometryData(project.art!) !== geometryData(nextArt);
          reductionSource.current = undefined;
          processedKey.current = key;
          setProject((p) => ({
            ...p,
            art: nextArt,
            ...(nextArt.shapeDots && p.art !== nextArt
              ? {
                  shapeFills: autoShapeFills(nextArt, p.settings.colors),
                  shapeOutline: undefined,
                }
              : {}),
            edits:
              clearEdits || (nextArt.shapeDots && p.art !== nextArt)
                ? {}
                : p.edits,
          }));
          if (clearEdits)
            setNotice(
              "Updated dot placement cleared earlier manual recoloring.",
            );
        }
        if (result.comparisons) setComparisons(result.comparisons);
      } catch (e) {
        if (!controller.signal.aborted) {
          setFailedConversion(key);
          report(e);
        }
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    processingKey,
    conversionAttempt,
    project.cropReview,
    shapeDotsOpen,
    preview === "Strategies",
    preview === "Strategies" ? project.analysis : undefined,
    preview === "Strategies" ? project.originalFaceAnchors : undefined,
  ]);
  useEffect(() => {
    if (
      maskActive &&
      (preview === "Strategies" ||
        (preview === "Importance" && !subjectAwareMask))
    )
      setPreview("Colored");
  }, [maskActive, subjectAwareMask, preview]);
  function rememberReadyArtwork(snapshot: Project) {
    if (snapshot.art && processedKey.current === variantKey(snapshot))
      readyHistory.current.add(snapshot);
  }
  function restoreHistory(snapshot: Project) {
    processedKey.current = readyHistory.current.has(snapshot)
      ? variantKey(snapshot)
      : undefined;
    setProject(snapshot);
  }
  function edit(change: (p: Project) => Project) {
    const snapshot = structuredClone(project);
    rememberReadyArtwork(snapshot);
    setPast((v) => [...v.slice(-29), snapshot]);
    setFuture([]);
    setProject(change);
  }
  function undo() {
    if (!past.length) return;
    rememberReadyArtwork(project);
    setFuture((v) => [project, ...v]);
    restoreHistory(past[past.length - 1]);
    setPast((v) => v.slice(0, -1));
  }
  function redo() {
    if (!future.length) return;
    rememberReadyArtwork(project);
    setPast((v) => [...v, project]);
    restoreHistory(future[0]);
    setFuture((v) => v.slice(1));
  }
  function openBrush() {
    setPaint(null);
    setMerge(false);
    setFirstRegion(null);
    setPreview("Importance");
    setMobilePanel("preview");
  }
  const brushActive = maskActive
    ? useMaskForeground
    : !s.shapeDots && s.priority !== "Color Accuracy";
  const strokes = project.importanceStrokes ?? [];
  // Every brush operation adds or removes strokes. Only travel through
  // studio history when the adjacent step is itself a brush operation.
  const brushTransition = (snapshot?: Project) =>
    snapshot?.id === project.id &&
    (snapshot.importanceStrokes?.length ?? 0) !== strokes.length;
  const canUndoBrush = brushTransition(past.at(-1));
  const canRedoBrush = brushTransition(future[0]);
  const canCompareBrush =
    brushActive &&
    !!strokes.length &&
    currentArtwork &&
    !busy &&
    !analysisStatus;
  function changeBrush(next: ImportanceStroke[]) {
    edit((p) => ({
      ...p,
      importanceStrokes: next,
      variants: undefined,
      ...(useMaskForeground ? { art: undefined } : {}),
      ...(brushActive ? { edits: {} } : {}),
    }));
  }
  function applyAdditionalFaces(next: Project) {
    if (
      faceSearch !== project ||
      !canSearchFaces ||
      !next.art ||
      !next.portraitFaces
    )
      return;
    const updated = {
      ...project,
      portraitFaces: next.portraitFaces,
      art: next.art,
      edits: {},
      variants: { ...project.variants, dots: undefined },
    };
    edit(() => updated);
    processedKey.current = variantKey(updated);
    setComparisons({});
    setPaint(null);
    setShowPalette(false);
    setPreview("Colored");
    setFaceSearch(undefined);
    setMobilePanel("preview");
    setNotice(
      "Enhanced portrait applied. Undo restores the previous artwork and coloring.",
    );
  }
  function applyFaceTreatments(anchors: Box[], art: Artwork) {
    if (!canAdjustFaces) return;
    const updated = {
      ...project,
      originalFaceAnchors: anchors.length ? anchors : undefined,
      art,
      edits: {},
      variants: { ...project.variants, dots: undefined },
    };
    edit(() => updated);
    processedKey.current = variantKey(updated);
    setComparisons({});
    setPaint(null);
    setPreview("Colored");
    setFaceTreatmentOpen(false);
    setNotice("Face treatments applied. Undo restores the previous artwork.");
  }
  function generateShapeDots({
    art,
    fills,
    outline,
  }: {
    art: Artwork;
    fills: Record<number, number>;
    outline?: number;
  }) {
    if (!canOpenShapeDots || !art.shapeDots) return;
    const updated = {
      ...project,
      art,
      settings: { ...s, shapeDots: true, shapeMask: undefined },
      shapeFills: fills,
      shapeOutline: outline,
      variants: undefined,
      edits: {},
    };
    edit(() => updated);
    processedKey.current = variantKey(updated);
    setPaint(null);
    setComparisons({});
    setPreview("Colored");
    setShapeDotsOpen(false);
    setNotice(
      "Shape-first dots generated. Undo restores the previous artwork.",
    );
  }
  function returnToPhotoDots() {
    edit((p) => ({
      ...p,
      art: undefined,
      settings: { ...p.settings, shapeDots: undefined },
      shapeFills: undefined,
      shapeOutline: undefined,
      variants: undefined,
      edits: {},
    }));
    setPaint(null);
    setPreview("Colored");
    setShapeDotsOpen(false);
  }
  async function save() {
    if (!canSaveProject)
      throw Error("Wait for the current artwork before saving.");
    await saveProject({ ...project, updated: Date.now() });
    setSaved(await getProjects());
    setNotice("Project saved on this device");
  }
  async function handleUpload(file?: File) {
    if (!file) return;
    try {
      const [image, original] = await Promise.all([
        normalizeFile(file),
        originalData(file),
      ]);
      setProject((p) => ({
        ...p,
        id: crypto.randomUUID(),
        title: file.name.replace(/\.[^.]+$/, ""),
        image,
        originalFile: { name: file.name, type: file.type, data: original },
        framing: undefined,
        analysis: undefined,
        importanceStrokes: [],
        originalFaceAnchors: undefined,
        portraitFaces: undefined,
        shapeFills: undefined,
        shapeOutline: undefined,
        variants: undefined,
        cropReview: true,
        art: undefined,
        edits: {},
        settings: {
          ...p.settings,
          shapeDots: undefined,
          rotation: 0,
          crop: 1,
          cropX: 50,
          cropY: 50,
        },
      }));
      setPast([]);
      setFuture([]);
      setPaint(null);
      setMerge(false);
      setFirstRegion(null);
      setPreview("Colored");
      setZoom(1);
      setShowPalette(false);
      setTab("Create");
      setCropOpen(true);
      setActiveStep(1);
    } catch (e) {
      report(e);
    }
  }
  function loadSample(name: string) {
    setShowPalette(false);
    setProject({
      ...makeProject(name + " study", name),
      palette: project.palette,
    });
    setPast([]);
    setFuture([]);
    setPaint(null);
    setMerge(false);
    setFirstRegion(null);
    setPreview("Colored");
    setZoom(1);
    setActiveStep(2);
    setMobilePanel("preview");
    setTab("Create");
  }
  function newPage() {
    setProject({
      ...makeProject("Untitled page"),
      palette: structuredClone(project.palette),
    });
    setPast([]);
    setFuture([]);
    setPaint(null);
    setActiveStep(1);
    setMobilePanel("steps");
    setTab("Create");
  }
  function missingNotebook(entries: NotebookEntry[]) {
    setNotebookLibrary(entries);
    setTab((current) => (current === "Notebook Builder" ? "Home" : current));
    report(Error("This notebook is no longer in your local library."));
  }
  async function storeNotebook(data: Notebook, id?: string) {
    const write = ++notebookWrite.current;
    const entry = {
      id: id ?? crypto.randomUUID(),
      updated: Date.now(),
      notebook: data,
    };
    setNotebookLibrary((items) => [
      entry,
      ...items.filter((item) => item.id !== entry.id),
    ]);
    try {
      const { entries, changed } = await saveNotebookEntry(
        entry,
        id === undefined,
      );
      if (write === notebookWrite.current) {
        if (!changed) missingNotebook(entries);
        else setNotebookLibrary(entries);
      }
      if (!changed) return false;
      return true;
    } catch (error) {
      if (write === notebookWrite.current) {
        try {
          const entries = await getNotebooks(initialNotebook);
          if (write === notebookWrite.current) setNotebookLibrary(entries);
        } catch {
          if (write === notebookWrite.current) {
            setNotebookLibrary([]);
            setReady(false);
            setStorageFailed(true);
          }
        }
      }
      report(error);
      return false;
    }
  }
  function setNotebook(change: (current: Notebook) => Notebook) {
    return ready
      ? storeNotebook(change(notebook), activeNotebook?.id)
      : Promise.resolve(false);
  }
  async function newNotebook() {
    if (await storeNotebook(untitledNotebook)) setTab("Notebook Builder");
  }
  async function editNotebook(entry: NotebookEntry) {
    try {
      const { entries, changed } = await activateNotebook(entry.id);
      if (changed) {
        setNotebookLibrary(entries);
        setTab("Notebook Builder");
      } else {
        missingNotebook(entries);
      }
    } catch (e) {
      report(e);
    }
  }
  async function removeNotebook(entry: NotebookEntry) {
    setError("");
    try {
      const remaining = await deleteNotebookEntry(entry.id);
      setNotebookLibrary(remaining);
      setNotice("Notebook deleted from this device");
      return true;
    } catch (e) {
      report(e);
      return false;
    }
  }
  function open(p: Project) {
    const restored = {
      ...structuredClone(p),
      settings: {
        ...defaults,
        ...p.settings,
        dotLayout: p.settings.dotLayout || "regular",
        dotLayoutVersion:
          p.settings.dotLayoutVersion ??
          (p.settings.dotLayout === "adaptive" ? 1 : 2),
      },
    };
    if (restored.art)
      restored.variants = {
        ...restored.variants,
        [restored.settings.mode]: {
          key: variantKey(restored),
          art: restored.art,
          edits: restored.edits,
        },
      };
    processedKey.current = restored.art ? variantKey(restored) : undefined;
    setProject(restored);
    setShowPalette(false);
    setActiveStep(2);
    setMobilePanel("preview");
    setPast([]);
    setFuture([]);
    setPaint(null);
    setTab("Create");
  }
  async function importProject(file?: File) {
    if (!file) return;
    try {
      if (file.size > 150e6) throw Error("Project file is too large.");
      const value = JSON.parse(await file.text());
      if (value.notebook) {
        if (
          !Array.isArray(value.notebook.pages) ||
          !value.notebook.pages.every(
            (p: unknown) => validateProject(p) && !!p.art,
          )
        )
          throw Error("Invalid notebook backup.");
        if (!(await storeNotebook({ ...initialNotebook, ...value.notebook })))
          return;
        setTab("Notebook Builder");
      } else {
        if (!validateProject(value))
          throw Error("Invalid project file or unsupported image.");
        open(value);
      }
      setNotice("Backup imported");
    } catch (e) {
      report(e);
    }
  }
  const updatePalette = (p: Palette) => {
    const identity = paletteIdentity(project.palette.markers);
    if (identity !== paletteIdentity(p.markers)) {
      setPaint(null);
      setMerge(false);
      setFirstRegion(null);
      setShowPalette(false);
    }
    if (identity === paletteIdentity(p.markers)) {
      const refresh = (items: Project[]) =>
        items.map((item) => {
          if (paletteIdentity(item.palette.markers) !== identity) return item;
          const refreshed = { ...item, palette: p };
          if (readyHistory.current.has(item))
            readyHistory.current.add(refreshed);
          return refreshed;
        });
      setPast(refresh);
      setFuture(refresh);
    }
    setProject((v) => {
      const colorsChanged =
        paletteIdentity(v.palette.markers) !== paletteIdentity(p.markers);
      return {
        ...v,
        palette: p,
        ...(colorsChanged && v.settings.shapeDots
          ? {
              art: undefined,
              shapeFills: undefined,
              shapeOutline: undefined,
              variants: undefined,
            }
          : {}),
        edits: colorsChanged ? {} : v.edits,
      };
    });
    savePreference("palette", p).catch(report);
  };
  async function importPalette(file?: File) {
    if (!file) return;
    try {
      const p = JSON.parse(await file.text());
      if (validateNativePalette(p)) {
        updatePalette(p);
        setNotice("Palette imported");
        return;
      }
      if (p?.calibration !== undefined)
        throw Error("The palette has invalid calibration or marker data.");
      if (
        typeof p.name !== "string" ||
        !Array.isArray(p.markers) ||
        !p.markers.length ||
        p.markers.length > 100 ||
        !p.markers.every((m: unknown) => {
          const v = m as { hex: string; name: string };
          return v && typeof v.name === "string" && isSwatchHex(v.hex);
        })
      )
        throw Error(
          "Use a palette JSON with a name and 1-100 markers, each with name and #RRGGBB hex.",
        );
      updatePalette({
        name: p.name,
        verified: false,
        paper: p.paper || "Unspecified paper",
        markers: withSymbols(
          p.markers.map((m: object, i: number) => ({
            ...m,
            id: `custom-${i}`,
            enabled: true,
          })),
        ),
      } as Palette);
      setNotice("Palette imported");
    } catch (e) {
      report(e);
    }
  }
  async function calibrate(file?: File) {
    if (!file) return;
    const job = ++calibrationJob.current;
    const draft = {
      projectId: project.id,
      palette: project.palette,
      sheet: chartSheet,
    };
    setCalibrationBusy(true);
    setCalibrationDraft(undefined);
    setError("");
    try {
      const samples = await sampleCalibration(
        file,
        draft.palette.markers,
        draft.sheet,
      );
      if (job === calibrationJob.current && isCurrentCalibration(draft))
        setCalibrationDraft({ ...draft, samples });
    } catch (e) {
      if (job === calibrationJob.current && isCurrentCalibration(draft))
        report(e);
    } finally {
      if (job === calibrationJob.current) setCalibrationBusy(false);
    }
  }
  function clickArtwork(e: React.PointerEvent<HTMLDivElement>) {
    if (preview === "Original" || busy || !currentArtwork || s.shapeDots)
      return;
    // Touch and pen gestures can keep the first dot as their captured target.
    const hit =
      e.type === "pointermove"
        ? document.elementFromPoint(e.clientX, e.clientY)
        : (e.target as Element);
    if (!hit || !e.currentTarget.contains(hit)) return;
    const target = hit.closest("[data-cell],[data-region]");
    if (!target) return;
    const id = Number(
      target.getAttribute(s.mode === "dots" ? "data-cell" : "data-region"),
    );
    if (merge && s.mode === "lines" && project.art) {
      if (firstRegion === null) {
        setFirstRegion(id);
        setNotice("Select an adjacent region to merge");
        return;
      }
      if (firstRegion === id) return;
      const a = project.art,
        one = a.regions.find((r) => r.id === firstRegion)!,
        two = a.regions.find((r) => r.id === id)!;
      const adjacent = new Set(two.cells);
      if (
        !one.cells.some((i) =>
          [
            i - a.width,
            i + a.width,
            ...(i % a.width ? [i - 1] : []),
            ...(i % a.width < a.width - 1 ? [i + 1] : []),
          ].some((j) => adjacent.has(j)),
        )
      ) {
        setError("Select a region sharing a boundary.");
        return;
      }
      edit((p) => {
        const assignments = [...p.art!.assignments];
        for (const r of editedArt(p)!.regions)
          r.cells.forEach((i) => (assignments[i] = r.color));
        two.cells.forEach(
          (i) => (assignments[i] = p.edits[firstRegion] ?? one.color),
        );
        return {
          ...p,
          edits: {},
          art: {
            ...p.art!,
            assignments,
            regions: simplifyRegions(
              regionsFor(assignments, a.width, a.height),
              a.width,
              a.height,
              s.simplification,
            ),
          },
        };
      });
      setFirstRegion(null);
      return;
    }
    if (paint !== null)
      edit((p) => ({ ...p, edits: { ...p.edits, [id]: paint } }));
    else {
      const n =
        s.mode === "dots"
          ? (() => {
              const mark = placedDots.find((m) => m.id === id);
              return mark
                ? (project.edits[id] ??
                    project.edits[mark.cell] ??
                    mark.color ??
                    art!.assignments[mark.cell])
                : -1;
            })()
          : art!.regions[id].color;
      setNotice(
        n < 0
          ? "Uncolored paper"
          : `${markerLabel(art!.palette[n], n)} — marker ${art!.palette[n].code || "code not entered"}, ${art!.palette[n].name}. Select a swatch to paint.`,
      );
    }
  }
  const exportAllowed = !!art && !busy && !exporting;
  const dotBlocked =
    !!art &&
    (geometry(s, art.width, art.height).pitch <= 0 ||
      (s.mode === "dots" && printWarnings(s, project.art!).length > 0));
  function ExportButtons() {
    return (
      <>
        <button
          className="primary full"
          disabled={!exportAllowed || dotBlocked}
          onClick={() =>
            action(async () =>
              download(
                await artworkPDF([project], false),
                `${project.title}-template.pdf`,
              ),
            )
          }
        >
          <Download size={16} /> Download blank template PDF
        </button>
        <button
          className="full"
          disabled={!exportAllowed || dotBlocked}
          onClick={() =>
            action(async () =>
              download(
                await artworkPDF([project], true),
                `${project.title}-reference.pdf`,
              ),
            )
          }
        >
          Download colored reference PDF
        </button>
        <div className="button-row">
          <button
            disabled={!exportAllowed || dotBlocked}
            onClick={() =>
              download(
                artworkSVG(project, preview === "Colored"),
                `${project.title}.svg`,
                "image/svg+xml",
              )
            }
          >
            SVG
          </button>
          <button
            disabled={!exportAllowed || dotBlocked}
            onClick={() =>
              action(() => pngExport(project, preview === "Colored"))
            }
          >
            PNG · 300 dpi
          </button>
        </div>
        <p className="hint">SVG and PNG follow your selected preview.</p>
        <button
          className="text-button"
          disabled={!exportAllowed}
          onClick={() =>
            action(async () =>
              download(await keyPDF([project]), "color-key.pdf"),
            )
          }
        >
          Download color key <ChevronRight size={13} />
        </button>
        {s.mode === "lines" && (
          <button
            className="text-button"
            disabled={!exportAllowed}
            onClick={() =>
              action(async () =>
                download(
                  await artworkPDF([project], false, true),
                  "outlines-only.pdf",
                ),
              )
            }
          >
            Outlines-only PDF <ChevronRight size={13} />
          </button>
        )}
      </>
    );
  }
  const slider = (
    label: string,
    key: keyof Settings,
    min: number,
    max: number,
    step = 1,
    suffix = "",
    value = Number(s[key]),
    onChange = (value: number) => settings({ [key]: value }),
  ) => (
    <label className="range-label">
      {label}
      <span>
        {value}
        {suffix}
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
  const number = (
    label: string,
    key: keyof Settings,
    min: number,
    max: number,
    step = 0.05,
  ) => (
    <label className="field">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(s[key])}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && v >= min && v <= max)
            settings({ [key]: v });
        }}
      />
    </label>
  );
  const compactProof = stageSize.height < 310;
  const fittedWidth = Math.max(
    24,
    Math.min(
      (stageSize.width - 36) / (preview === "Compare" ? 2 : 1),
      ((stageSize.height - (compactProof ? 16 : 55)) * s.width) / s.height,
    ),
  );
  const pageSize = pageSizes.find(
    ({ width, height }) => s.width === width && s.height === height,
  );
  const paperSelector = (
    <label className="field">
      Page size
      <select
        aria-label="Page size"
        value={pageSize?.label ?? "Custom"}
        onChange={(e) => {
          const size = pageSizes.find(
            ({ label }) => label === e.currentTarget.value,
          );
          if (size) settings({ width: size.width, height: size.height }, true);
        }}
      >
        {pageSizes.map(({ label }) => (
          <option key={label}>{label}</option>
        ))}
        <option disabled>Custom</option>
      </select>
    </label>
  );
  const comparisonSize =
    pageSize === pageSizes[1] ? pageSizes[2] : pageSizes[1];
  const currentDotArtReady =
    s.mode === "dots" &&
    !busy &&
    !project.cropReview &&
    !!project.art &&
    processedKey.current === processingKey;
  const showFaceTreatmentControls =
    s.mode === "dots" &&
    !s.shapeDots &&
    !maskActive &&
    s.priority === "Subject Silhouette";
  const showFaceSearch =
    s.mode === "dots" &&
    !s.shapeDots &&
    !maskActive &&
    s.priority === portraitPriority;
  const canSearchFaces =
    showFaceSearch &&
    currentDotArtReady &&
    !!project.analysis &&
    !analysisStatus &&
    s.featureStrength > 0;
  const canAdjustFaces = showFaceTreatmentControls && currentDotArtReady;
  useEffect(() => {
    if (
      faceSearch &&
      (faceSearch !== project || !canSearchFaces || tab !== "Create")
    )
      setFaceSearch(undefined);
  }, [faceSearch, project, canSearchFaces, tab]);
  const canOpenShapeDots = ready && s.mode === "dots" && !project.cropReview;
  const dotVariant = project.variants?.dots;
  const comparisonVariant =
    pageComparisonOpen &&
    dotVariant?.key ===
      variantKey(project, {
        ...s,
        width: comparisonSize.width,
        height: comparisonSize.height,
      })
      ? dotVariant
      : undefined;
  return (
    <div className={`app-shell ${tab === "Create" ? "is-editor" : ""}`}>
      <header className="app-header">
        <a
          className="brand"
          aria-label="Paper & Pigment home"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setTab("Home");
          }}
        >
          <span className="brand-mark">
            <Flower2 size={25} />
          </span>
          <span>
            paper <em>&</em> pigment<small>THE COLORING STUDIO</small>
          </span>
        </a>
        <AppNavigation tab={tab} onSelect={setTab} ready={ready} />
        <span className="local-badge">
          <ShieldCheck size={15} /> Private by design
        </span>
      </header>
      <input
        ref={upload}
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          handleUpload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={importInput}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          importProject(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={paletteInput}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          importPalette(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={calibrationInput}
        hidden
        type="file"
        accept="image/*"
        onChange={(e) => {
          calibrate(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {(notice || error) && (
        <div
          role={error ? "alert" : "status"}
          className={`toast ${error ? "error" : ""}`}
          onClick={() => {
            setNotice("");
            setError("");
          }}
        >
          {error || notice}
          <button aria-label="Dismiss message">×</button>
        </div>
      )}
      {storageFailed && (
        <section className="page-content">
          <p>Local storage could not be loaded.</p>
          <button onClick={() => setStorageAttempt((attempt) => attempt + 1)}>
            Retry local storage
          </button>
        </section>
      )}
      {tab === "Home" && (
        <Home
          notebooks={notebookLibrary}
          ready={ready}
          onNew={newNotebook}
          onEdit={editNotebook}
          onDelete={removeNotebook}
          onPage={newPage}
          onChoosePicture={() => upload.current?.click()}
          onSample={loadSample}
          onProjects={() => setTab("My Projects")}
          recent={saved.slice(0, 3)}
          onResume={(p) => {
            open(p);
            setPreview("Colored");
            setZoom(1);
            if (p.cropReview) setCropOpen(true);
          }}
          onDropPicture={handleUpload}
        />
      )}
      {tab === "Create" ? (
        <>
          <section className="workspace-heading">
            <div>
              <div className="eyebrow">MAKE SOMETHING SLOW & BEAUTIFUL</div>
              <h1>Your coloring studio</h1>
              <p>{notebook.title}</p>
            </div>
            <div className="heading-actions">
              <button
                aria-label="Save project"
                onClick={() => action(save, "Project saved on this device")}
                disabled={!canSaveProject}
              >
                <Save size={16} />{" "}
                <span>
                  Save<span className="action-extra"> project</span>
                </span>
              </button>
              <button
                className="dark"
                aria-label="Add to notebook"
                disabled={!ready || !exportAllowed || dotBlocked}
                onClick={async () => {
                  const added = await setNotebook((n) => ({
                    ...n,
                    pages: [
                      ...n.pages,
                      structuredClone({ ...project, id: crypto.randomUUID() }),
                    ],
                  }));
                  if (added) setNotice("Page added to your notebook");
                }}
              >
                <Plus size={16} />{" "}
                <span>
                  Add<span className="book-label"> to notebook</span>
                </span>
              </button>
            </div>
          </section>
          <main
            className={`workspace mobile-${mobilePanel}${panelsHidden ? " hide-panels" : ""}`}
            style={
              {
                "--mobile-sheet-size": `${mobileSheetSize}%`,
              } as React.CSSProperties
            }
          >
            <aside className="controls" ref={controlsPanel}>
              <MobileSheetHeader
                size={mobileSheetSize}
                onSizeChange={setMobileSheetSize}
                onClose={() => setMobilePanel("preview")}
              />
              <StepPanel
                step={1}
                title="Picture & paper"
                active={activeStep}
                onOpen={setActiveStep}
              >
                <button
                  className="upload-card"
                  onClick={() => upload.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleUpload(e.dataTransfer.files[0]);
                  }}
                >
                  <img src={project.image} alt="Current source" />
                  <div>
                    <strong>Choose a photo</strong>
                    <small>or drop it here · JPG, PNG, WebP</small>
                  </div>
                  <Upload size={16} />
                </button>
                <div className="study-buttons">
                  {["Flowers", "Animal", "Landscape", "Portrait"].map(
                    (name) => (
                      <button
                        key={name}
                        aria-label={"Load " + name.toLowerCase() + " sample"}
                        onClick={() => loadSample(name)}
                      >
                        {name}
                      </button>
                    ),
                  )}
                </div>
                {activeStep === 1 && paperSelector}
                <p className="hint paper-notice">
                  Check your crop after resizing. Undo restores previous
                  coloring.
                </p>
                <button
                  className="text-button"
                  onClick={() =>
                    (() => {
                      setProject((p) => {
                        const next = p.framing
                          ? rotatePoint(
                              { x: p.framing.cx, y: p.framing.cy },
                              90,
                            )
                          : undefined;
                        return {
                          ...p,
                          settings: {
                            ...p.settings,
                            rotation: (p.settings.rotation + 90) % 360,
                          },
                          portraitFaces: undefined,
                          framing: next
                            ? { ...p.framing!, cx: next.x, cy: next.y }
                            : undefined,
                          edits: {},
                          variants: undefined,
                        };
                      });
                    })()
                  }
                >
                  <RotateCw size={13} /> Rotate 90°
                </button>
                <button className="full" onClick={() => setCropOpen(true)}>
                  Crop & reframe
                </button>
                <button
                  className="text-button"
                  onClick={() => {
                    setCropOpen(true);
                    setAnalysisRequest((n) => n + 1);
                  }}
                >
                  Suggest a subject-focused crop
                </button>
                <p className="hint">
                  Drag the frame, resize, or nudge in any direction—even at 1×
                  with paper margins enabled.
                </p>
                {project.analysis && (
                  <p className="subject-summary">
                    {project.analysis.kind} · {project.analysis.method}
                    <small>{project.analysis.message}</small>
                  </p>
                )}
                <button
                  className="primary full"
                  onClick={() => setActiveStep(2)}
                >
                  Continue to style <ChevronRight size={14} />
                </button>
              </StepPanel>
              <StepPanel
                step={2}
                title="Style & detail"
                active={activeStep}
                onOpen={setActiveStep}
              >
                <div className="mode-switch">
                  <button
                    className={s.mode === "dots" ? "selected" : ""}
                    onClick={() => settings({ mode: "dots" })}
                  >
                    <Grid2X2 size={17} /> Dot Art
                  </button>
                  <button
                    className={s.mode === "lines" ? "selected" : ""}
                    onClick={() => settings({ mode: "lines" })}
                  >
                    <PenLine size={17} /> Line Art
                  </button>
                </div>
                <label className="field">
                  Conversion priority
                  <select
                    aria-label="Conversion priority"
                    disabled={!!s.shapeDots || maskActive}
                    value={s.priority}
                    onChange={(e) =>
                      settings({
                        priority: e.target.value as Settings["priority"],
                      })
                    }
                  >
                    {priorities.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <p className="hint">
                  {s.shapeDots
                    ? "Use Shape tools to adjust regions and outlines."
                    : maskActive
                      ? "Shape mask uses the cropped source. Photo conversion priorities are available with the mask off."
                      : s.priority === "Subject Silhouette"
                        ? "Blurs fine facial detail while retaining broad connected dark shapes, such as some glasses frames. Texture removal controls the blur. Keeps quieter background tones; review glasses and face outlines in the proof."
                        : s.priority === portraitPriority
                          ? s.mode !== "dots"
                            ? "Portrait simplification applies to Dot Art. Line Art uses existing feature-aware processing."
                            : s.dotLayout !== "adaptive" ||
                                s.dotLayoutVersion !== 3
                              ? "Portrait tones are simplified. Choose reference-style spacing to reserve dots for facial detail."
                              : "Smooths small tonal changes and reserves dots for observed facial detail. Review the proof at print size."
                          : s.priority === "Balanced"
                            ? "Keep colors close while gently emphasizing edges."
                            : s.priority === "Feature Preservation"
                              ? "Keep fine outlines and details as colors simplify."
                              : s.priority === "Maximum Recognizability"
                                ? "Give the strongest emphasis to edges and important shapes."
                                : "Match the colors in your picture to your enabled markers."}
                </p>
                {!maskActive &&
                  !s.shapeDots &&
                  s.priority !== "Color Accuracy" && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={openBrush}
                    >
                      Preserve or simplify details
                    </button>
                  )}
                {art?.diagnostics?.metrics.cropFaceRecovery && (
                  <p className="hint">
                    Face detail detected in the accepted crop. Check the eyes
                    and mouth in the preview.
                  </p>
                )}
                {supportsPreserveWhites(s) && (
                  <>
                    <label className="check preserve-whites">
                      <input
                        type="checkbox"
                        checked={!!s.preserveWhites}
                        aria-describedby="preserve-whites-hint"
                        onChange={(e) => {
                          settings({ preserveWhites: e.target.checked }, true);
                          if (preview !== "Template") setPreview("Colored");
                        }}
                      />
                      Preserve whites
                    </label>
                    <p id="preserve-whites-hint" className="hint" role="status">
                      {s.preserveWhites && art?.whiteMarksV1?.length === 0
                        ? "No changes for this photo and marker selection."
                        : "Leave more paper white in light clothing and fur. Toggle to compare."}
                    </p>
                  </>
                )}
                {showFaceSearch && (
                  <>
                    <button
                      className="full"
                      disabled={!canSearchFaces}
                      onClick={() => setFaceSearch(project)}
                    >
                      Find additional faces
                    </button>
                    <p className="hint">
                      {s.featureStrength === 0
                        ? "Increase Feature preservation strength to search for faces."
                        : "For group photos. Compare the result before changing your page."}
                    </p>
                  </>
                )}
                {showFaceTreatmentControls && (
                  <button
                    disabled={!canAdjustFaces}
                    onClick={() => setFaceTreatmentOpen(true)}
                  >
                    Face treatments
                  </button>
                )}
                {!maskActive &&
                  s.mode === "dots" &&
                  s.priority === portraitPriority &&
                  (project.art?.dotField?.portraitV1 ||
                    (project.art?.dotField?.portraitV2 &&
                      s.dotLayout === "adaptive" &&
                      s.dotLayoutVersion === 3)) &&
                  !project.art.dotField.portraitV3 && (
                    <button
                      className="text-button"
                      onClick={() => setPreview("Strategies")}
                    >
                      Review updated portrait detail
                    </button>
                  )}
                {!maskActive &&
                  s.priority === "Subject Silhouette" &&
                  s.mode === "dots" &&
                  project.art &&
                  !project.art.dotField?.backgroundQuietV1 && (
                    <button
                      className="full"
                      onClick={() => setPreview("Strategies")}
                    >
                      Review updated subject
                    </button>
                  )}
                {(ordinaryDotArt || s.mode === "lines") && (
                  <div className="portrait-starting-point">
                    {ordinaryDotArt && (
                      <>
                        <button
                          aria-pressed={portraitStartingPointActive}
                          disabled={portraitStartingPointActive}
                          onClick={() => settings(portraitStartingPoint, true)}
                        >
                          Portrait Simplification <span>· 8 × 10 in</span>
                        </button>
                        <p className="hint">
                          Medium · 36 columns. Advanced · up to 12 colors.
                          Review your crop after resizing. Undo restores
                          previous coloring.
                        </p>
                        {portraitStartingPointActive && (
                          <button
                            className="text-button"
                            onClick={() => setCropOpen(true)}
                          >
                            Review portrait crop
                          </button>
                        )}
                      </>
                    )}
                    <button
                      className="text-button"
                      aria-pressed={featurePortraitPresetActive}
                      disabled={featurePortraitPresetActive}
                      onClick={() => settings(portraitPreset, true)}
                    >
                      Feature Preservation portrait preset
                    </button>
                  </div>
                )}
                <label className="field">
                  Difficulty
                  <select
                    aria-label="Difficulty"
                    value={s.difficulty}
                    onChange={(e) =>
                      settings({
                        difficulty: e.target.value,
                        ...difficulty[e.target.value],
                      })
                    }
                  >
                    {Object.keys(difficulty).map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </label>
                {s.mode === "dots" && (
                  <label className="field">
                    Letter placement
                    <select
                      aria-label="Letter placement"
                      value={s.dotLayout || "regular"}
                      onChange={(e) =>
                        settings({
                          dotLayout: e.target.value as Settings["dotLayout"],
                          dotLayoutVersion: 3,
                        })
                      }
                    >
                      <option value="regular">Regular grid</option>
                      <option value="adaptive">
                        Reference · spaced symbols
                      </option>
                    </select>
                    <small>
                      {maskActive && !maskReferenceSpacing
                        ? "Shape mask uses one centered dot per selected grid cell. The placement choice is saved for photo dots."
                        : s.dotLayout === "adaptive"
                          ? "Dot sizes and spacing follow the picture."
                          : "Even spacing with optional staggered rows."}
                    </small>
                    {s.dotLayout === "adaptive" && s.dotLayoutVersion < 3 && (
                      <button
                        className="text-button"
                        onClick={() => settings({ dotLayoutVersion: 3 })}
                      >
                        Use reference-style spacing
                      </button>
                    )}
                  </label>
                )}
                {s.mode === "dots" ? (
                  <>
                    <label className="field">
                      Sampling resolution
                      <select
                        aria-label="Grid resolution"
                        value={
                          [24, 36, 48, 60].includes(s.columns)
                            ? s.columns
                            : "custom"
                        }
                        onChange={(e) => {
                          if (e.target.value === "custom")
                            settings({ columns: 40 });
                          else settings({ columns: Number(e.target.value) });
                        }}
                      >
                        <option value="24">Low · 24 columns</option>
                        <option value="36">Medium · 36 columns</option>
                        <option value="48">High · 48 columns</option>
                        <option value="60">Ultra · 60 columns</option>
                        <option value="custom">Custom</option>
                      </select>
                    </label>
                    {![24, 36, 48, 60].includes(s.columns) &&
                      number("Columns", "columns", 12, 100, 1)}
                    <p className="hint">
                      Difficulty changes colors and smoothing. Resolution sets
                      the grid.
                    </p>
                  </>
                ) : (
                  <>
                    <label className="field">
                      Coloring style
                      <select
                        aria-label="Coloring style"
                        value={s.lineLabels ? "numbered" : "traditional"}
                        onChange={(e) =>
                          settings({
                            lineLabels: e.target.value === "numbered",
                          })
                        }
                      >
                        <option value="numbered">Color by letter</option>
                        <option value="traditional">
                          Traditional · no labels
                        </option>
                      </select>
                    </label>
                    {slider("Output detail", "lineDetail", 48, 160, 8)}
                    {slider(
                      "Small-region cleanup (cells)",
                      "minRegion",
                      3,
                      100,
                    )}
                    {slider("Minimum fill area", "regionMm2", 1, 60, 1, " mm²")}
                    {slider(
                      "Contour simplification",
                      "simplification",
                      0,
                      1,
                      0.05,
                    )}
                    {slider(
                      "Outline thickness",
                      "thickness",
                      0.3,
                      2,
                      0.1,
                      " pt",
                    )}
                  </>
                )}
                {slider("Maximum colors", "colors", 2, 60)}
                <button
                  className="text-button"
                  onClick={() => settings({ colors: 60 })}
                >
                  Use full marker set
                </button>
                {s.mode === "dots" && (
                  <details
                    className="shape-tools"
                    open={!!s.shapeDots || maskActive}
                  >
                    <summary>Shape tools</summary>
                    <button
                      disabled={!canOpenShapeDots || maskActive}
                      onClick={() => setShapeDotsOpen(true)}
                    >
                      {s.shapeDots
                        ? "Edit shape-first dots"
                        : "Shape-first dots"}
                    </button>
                    <ShapeMaskControls
                      mask={s.shapeMask}
                      backgroundDotReduction={backgroundDotReduction}
                      onBackgroundDotReduction={(value) =>
                        settings({ backgroundDotReduction: value })
                      }
                      onEditImportance={openBrush}
                      shapeFirst={!!s.shapeDots}
                      referenceAvailable={
                        s.dotLayout === "adaptive" && s.dotLayoutVersion >= 2
                      }
                      onChange={changeShapeMask}
                    />
                    {maskActive && (
                      <p className="hint">
                        Set Shape mask to Off to use Shape-first dots.
                      </p>
                    )}
                    <p className="hint">
                      {s.shapeDots
                        ? "Open the shape editor to preview or change the colors."
                        : "Shape-first traces the picture and fills its shapes with matching marker colors."}
                    </p>
                    {s.shapeDots && (
                      <p className="hint">
                        Changing the crop, page size, active marker colors,
                        sampling or dot sizes rebuilds the outline and matches
                        the colors again. Undo restores your previous design.
                      </p>
                    )}
                  </details>
                )}
                <button className="full" onClick={() => setActiveStep(3)}>
                  Fine-tune & page settings <ChevronRight size={14} />
                </button>
              </StepPanel>
              <StepPanel
                step={3}
                title="Advanced settings"
                active={activeStep}
                onOpen={setActiveStep}
              >
                <div className="advanced">
                  <div hidden={maskActive}>
                    <h3>Feature-aware simplification</h3>
                    <label className="field">
                      Main subject
                      <select
                        aria-label="Main subject"
                        value={s.subjectKind}
                        onChange={(e) =>
                          settings({
                            subjectKind: e.target.value as SubjectKind,
                          })
                        }
                      >
                        {[
                          "Auto",
                          "Portrait",
                          "Animal",
                          "Flower / plant",
                          "Building",
                          "Landscape",
                          "General object",
                        ].map((k) => (
                          <option key={k}>{k}</option>
                        ))}
                      </select>
                    </label>
                    {slider(
                      "Feature preservation strength",
                      "featureStrength",
                      0,
                      100,
                    )}
                    {slider(
                      showBackgroundDotReduction
                        ? "Background tone smoothing"
                        : "Background simplification",
                      "backgroundSimplification",
                      0,
                      100,
                      1,
                      "",
                      s.backgroundSimplification,
                      (value) =>
                        settings(
                          showBackgroundDotReduction
                            ? {
                                backgroundSimplification: value,
                                backgroundDotReduction,
                              }
                            : { backgroundSimplification: value },
                        ),
                    )}
                    {showBackgroundDotReduction && (
                      <>
                        {slider(
                          "Background dot reduction",
                          "backgroundDotReduction",
                          0,
                          100,
                          1,
                          "",
                          backgroundDotReduction,
                        )}
                        <p className="hint">
                          At 0, keeps every dot placed in the estimated
                          background. Higher values leave more space between
                          these dots and still retain some at 100.
                        </p>
                      </>
                    )}
                    {slider("Edge emphasis", "edgeEmphasis", 0, 100)}
                    {slider(
                      "Local contrast enhancement",
                      "localContrast",
                      0,
                      100,
                    )}
                    {slider("Texture removal", "textureRemoval", 0, 100)}
                    <label className="field">
                      Facial detail priority
                      <select
                        value={s.facialDetail}
                        onChange={(e) =>
                          settings({
                            facialDetail: e.target
                              .value as Settings["facialDetail"],
                          })
                        }
                      >
                        <option>Low</option>
                        <option>Medium</option>
                        <option>High</option>
                      </select>
                    </label>
                    {slider(
                      "Minimum important feature size",
                      "minFeatureSize",
                      0.5,
                      3,
                      0.1,
                      " cells",
                    )}
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={s.preserveHair}
                        onChange={(e) =>
                          settings({ preserveHair: e.target.checked })
                        }
                      />{" "}
                      Preserve observed hair-silhouette edges
                    </label>
                    <p className="hint">
                      These controls affect Balanced and feature-aware
                      conversions. Color Accuracy keeps the original pipeline.
                      Hair and ears are not facial landmarks; only existing edge
                      evidence is protected.
                    </p>
                    <button className="text-button" onClick={openBrush}>
                      Edit importance map
                    </button>

                    {slider("Brightness", "brightness", -60, 60)}
                    {slider("Contrast", "contrast", 0.5, 1.8, 0.1)}
                    {slider("Saturation", "saturation", 0, 2, 0.1)}
                    {slider("Denoising / smoothing", "smoothing", 0, 4)}
                    {slider("Edge preservation", "edgePreservation", 10, 95)}
                    <label className="field">
                      Border background
                      <select
                        aria-label="Border background"
                        value={s.background}
                        onChange={(e) =>
                          settings({
                            background: e.target
                              .value as Settings["background"],
                          })
                        }
                      >
                        <option value="keep">Keep background</option>
                        <option value="simplify">
                          Simplify small border regions
                        </option>
                        <option value="remove">
                          Remove largest border-connected region
                        </option>
                      </select>
                    </label>
                    <p className="hint">
                      Background detection uses border connectivity, not subject
                      recognition. Check subjects that touch the image edge.
                    </p>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={s.white}
                        onChange={(e) => settings({ white: e.target.checked })}
                      />{" "}
                      Leave white paper uncolored
                    </label>
                  </div>
                  {s.mode === "dots" && (
                    <>
                      {slider("Dot diameter", "diameter", 0.8, 5, 0.1, " mm")}
                      {(maskActive
                        ? maskReferenceSpacing
                        : s.dotLayout === "adaptive") && (
                        <p className="hint">
                          Dot diameter is the maximum in adaptive placement.
                          Increase it for a wider size range; your minimum stays
                          fixed.
                        </p>
                      )}
                      {number("Minimum usable dot (mm)", "minDot", 0.5, 5, 0.1)}
                      <label className="check">
                        <input
                          type="checkbox"
                          disabled={maskActive || s.dotLayout === "adaptive"}
                          checked={!maskActive && s.stagger}
                          onChange={(e) =>
                            settings({ stagger: e.target.checked })
                          }
                        />{" "}
                        Staggered grid
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          disabled={maskActive}
                          checked={!maskActive && s.dither}
                          onChange={(e) =>
                            settings({ dither: e.target.checked })
                          }
                        />{" "}
                        Error-diffusion dithering
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={s.labels}
                          onChange={(e) =>
                            settings({ labels: e.target.checked })
                          }
                        />{" "}
                        Print guide letters
                      </label>
                      <label className="field">
                        Guide style
                        <select
                          value={s.guide}
                          onChange={(e) =>
                            settings({
                              guide: e.target.value as Settings["guide"],
                            })
                          }
                        >
                          <option value="letters">
                            Letters only · reference style
                          </option>
                          <option value="circles">
                            Letters inside circles
                          </option>
                        </select>
                      </label>
                    </>
                  )}
                  <label className="field">
                    Marker tip
                    <select
                      value={s.tip}
                      onChange={(e) => settings({ tip: e.target.value })}
                    >
                      <option>Fine tip</option>
                      <option>Brush tip</option>
                    </select>
                  </label>
                  <h3>Physical page</h3>
                  {activeStep !== 1 && paperSelector}
                  {s.mode === "dots" && (
                    <button
                      disabled={!currentDotArtReady}
                      onClick={() => setPageComparisonOpen(true)}
                    >
                      Compare page sizes
                    </button>
                  )}
                  <p className="hint">
                    Edit width and height for a custom size. A larger page can
                    fit more dots. Review the crop after changing page
                    proportions. Page-size changes reset manual artwork edits.
                  </p>
                  <div className="two-col">
                    {number("Width (in)", "width", 3, 12)}
                    {number("Height (in)", "height", 3, 17)}
                    {number("Safe margin (in)", "margin", 0.15, 0.6)}
                    {number("Top binding (in)", "binding", 0.3, 0.9)}
                  </div>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!s.bleed}
                      onChange={(e) =>
                        settings({ bleed: e.target.checked ? 0.125 : 0 })
                      }
                    />{" "}
                    Add 0.125″ bleed / trim marks
                  </label>
                  <button
                    className="text-button"
                    onClick={() =>
                      settings({
                        ...defaults,
                        backgroundDotReduction: undefined,
                      })
                    }
                  >
                    Reset to defaults
                  </button>
                </div>
              </StepPanel>
              <div className="privacy">
                <ShieldCheck size={17} />
                <p>
                  Your photos are processed in your browser and are not uploaded
                  to our servers.
                </p>
              </div>
            </aside>
            <section
              className={
                compactProof ? "preview-area compact-proof" : "preview-area"
              }
            >
              <div className="preview-toolbar">
                <PreviewTabs
                  preview={preview}
                  onChange={(view) =>
                    view === "Importance" ? openBrush() : setPreview(view)
                  }
                  showImportance={
                    !s.shapeDots && (!maskActive || subjectAwareMask)
                  }
                  showStrategies={!s.shapeDots && !maskActive}
                />
                <div className="undo">
                  <button
                    title="Undo edit"
                    aria-label="Undo edit"
                    disabled={!past.length}
                    onClick={undo}
                  >
                    <Undo2 size={15} />
                  </button>
                  <button
                    title="Redo edit"
                    aria-label="Redo edit"
                    disabled={!future.length}
                    onClick={redo}
                  >
                    <Redo2 size={15} />
                  </button>
                </div>
              </div>
              {failedConversion === processingKey && !currentArtwork && (
                <button
                  onClick={() => setConversionAttempt((attempt) => attempt + 1)}
                >
                  Retry artwork conversion
                </button>
              )}
              <div className="preview-meta">
                <span>
                  <i className={busy ? "working" : ""} />
                  {analysisStatus ||
                    (busy ? "Preparing your artwork…" : project.title)}
                </span>
                <span>
                  {s.width} × {s.height} IN
                </span>
              </div>
              {preview === "Importance" ? (
                <>
                  <ImportanceEditor
                    key={project.id}
                    project={project}
                    onChange={changeBrush}
                    canUndo={canUndoBrush || strokes.length > 0}
                    canRedo={canRedoBrush}
                    onUndo={() =>
                      canUndoBrush ? undo() : changeBrush(strokes.slice(0, -1))
                    }
                    onRedo={redo}
                    canCompare={canCompareBrush}
                    onCompare={() => setCompareBrush(true)}
                  />
                  {compareBrush && (
                    <BrushComparison
                      project={project}
                      onClose={() => setCompareBrush(false)}
                    />
                  )}
                </>
              ) : preview === "Strategies" ? (
                <StrategyComparison
                  project={project}
                  comparisons={comparisons}
                  busy={busy}
                  onUpgradeSubject={() => {
                    const updated = comparisons["Subject Silhouette"];
                    if (busy || !updated?.dotField?.backgroundQuietV1) return;
                    processedKey.current = variantKey(project);
                    edit((p) => ({
                      ...p,
                      art: updated,
                      edits: {},
                      variants: { ...p.variants, dots: undefined },
                    }));
                    setPreview("Template");
                    setNotice(
                      "Updated subject applied. Undo restores the previous artwork.",
                    );
                  }}
                  onUpgradePortrait={() => {
                    const updated = comparisons[portraitPriority];
                    if (busy || !updated?.dotField?.portraitV3) return;
                    processedKey.current = variantKey(project);
                    edit((p) => ({
                      ...p,
                      art: updated,
                      edits: {},
                      variants: { ...p.variants, dots: undefined },
                    }));
                    setPreview("Template");
                    setNotice(
                      "Updated portrait applied. Undo restores the previous artwork.",
                    );
                  }}
                  onProof={() =>
                    action(async () =>
                      download(
                        await artworkPDF(
                          comparisonPriorities(s).map((priority) => ({
                            ...project,
                            title: project.title + " - " + priority,
                            settings: { ...s, priority },
                            art: comparisons[priority],
                            edits: {},
                          })),
                          true,
                        ),
                        "strategy-comparison-proof.pdf",
                      ),
                    )
                  }
                />
              ) : (
                <>
                  <div
                    ref={stageRef}
                    className={`canvas-stage ${preview === "Compare" ? "compare" : ""}`}
                  >
                    <div
                      className="paper-wrap"
                      style={{ width: `${Math.round(fittedWidth * zoom)}px` }}
                    >
                      <div className="spiral" aria-hidden="true">
                        {Array.from({ length: 12 }, (_, i) => (
                          <i key={i} />
                        ))}
                      </div>
                      <div
                        className="paper"
                        style={{ aspectRatio: `${s.width}/${s.height}` }}
                      >
                        {preview === "Original" ? (
                          <img
                            className="original"
                            src={project.image}
                            alt="Original photograph"
                            style={{ transform: `rotate(${s.rotation}deg)` }}
                          />
                        ) : (
                          <div
                            className={`artwork ${paint !== null ? "paint" : ""}`}
                            onPointerDown={(e) => {
                              dragging.current = true;
                              clickArtwork(e);
                            }}
                            onPointerUp={() => (dragging.current = false)}
                            onPointerCancel={() => (dragging.current = false)}
                            onPointerLeave={() => (dragging.current = false)}
                            onPointerMove={(e) => {
                              if (
                                dragging.current &&
                                s.mode === "dots" &&
                                paint !== null
                              )
                                clickArtwork(e);
                            }}
                            dangerouslySetInnerHTML={{
                              __html: currentArtwork
                                ? artworkSVG(
                                    project,
                                    preview === "Colored" ||
                                      preview === "Compare",
                                  )
                                : "",
                            }}
                          />
                        )}
                      </div>
                      <div className="paper-caption">
                        {project.title}{" "}
                        <span>
                          •{" "}
                          {preview === "Original"
                            ? "Source photograph"
                            : preview === "Template"
                              ? "Printable template"
                              : "Colored simulation"}
                        </span>
                      </div>
                    </div>
                    {preview === "Compare" && (
                      <div
                        className="paper-wrap"
                        style={{ width: `${Math.round(fittedWidth * zoom)}px` }}
                      >
                        <div
                          className="paper"
                          dangerouslySetInnerHTML={{
                            __html: currentArtwork
                              ? artworkSVG(project, false)
                              : "",
                          }}
                        />
                        <div className="paper-caption">
                          Your printable template
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
              <div className="canvas-bottom">
                {preview === "Importance" ? (
                  <>
                    <button
                      className="brush-return"
                      onClick={() => setPreview("Colored")}
                    >
                      Return to artwork
                    </button>
                    <button
                      className="primary brush-compare-mobile"
                      disabled={!canCompareBrush}
                      onClick={() => setCompareBrush(true)}
                    >
                      Compare artwork
                    </button>
                  </>
                ) : (
                  <>
                    <div className="zoom">
                      <button
                        aria-label="Zoom out"
                        onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                      >
                        <ZoomOut size={15} />
                      </button>
                      <button onClick={() => setZoom(1)}>
                        {Math.round(zoom * 100)}%
                      </button>
                      <button
                        aria-label="Zoom in"
                        onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                      >
                        <ZoomIn size={15} />
                      </button>
                    </div>
                    <span>Scroll to pan when zoomed · print at 100% scale</span>
                  </>
                )}
                <button
                  className="panel-toggle"
                  onClick={() => {
                    if (!panelsHidden) {
                      setPaint(null);
                      setMerge(false);
                      setFirstRegion(null);
                    }
                    setPanelsHidden(!panelsHidden);
                  }}
                >
                  <PanelLeft size={14} />
                  {panelsHidden ? "Show panels" : "Hide panels"}
                </button>
              </div>
            </section>
            <aside className="details" ref={detailsPanel}>
              <MobileSheetHeader
                size={mobileSheetSize}
                onSizeChange={setMobileSheetSize}
                onClose={() => setMobilePanel("preview")}
              />
              <div className="details-content" ref={detailsContent}>
                <section>
                  <label className="field project-title-field">
                    Artwork title
                    <input
                      aria-label="Artwork title"
                      value={project.title}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, title: e.target.value }))
                      }
                    />
                  </label>
                  <div className="section-title">
                    <h2>Markers</h2>
                  </div>
                  <div className="palette-name">{project.palette.name}</div>
                  <dl className="marker-summary">
                    <div>
                      <dt>Available</dt>
                      <dd>{project.palette.markers.length}</dd>
                    </div>
                    <div>
                      <dt>Enabled</dt>
                      <dd>
                        {
                          project.palette.markers.filter((m) => m.enabled)
                            .length
                        }
                      </dd>
                    </div>
                    <div>
                      <dt>Used</dt>
                      <dd>{art ? usedInks.size : "—"}</dd>
                    </div>
                    <div>
                      <dt>Color limit</dt>
                      <dd>{s.colors}</dd>
                    </div>
                  </dl>
                  <p className="unverified">
                    {project.palette.calibration?.captures.length
                      ? "Includes recorded swatches. Check them on your paper."
                      : project.palette.verified
                        ? "User-verified palette."
                        : "Screen colors are approximate. Check inks on paper."}
                  </p>
                  {art &&
                    !s.shapeDots &&
                    usedInks.size < art.palette.length && (
                      <div className="ink-filter">
                        <button
                          aria-pressed={!showPalette}
                          onClick={() => {
                            setShowPalette(false);
                            if (paint !== null && !usedInks.has(paint))
                              setPaint(null);
                          }}
                        >
                          On page
                        </button>
                        <button
                          aria-pressed={showPalette}
                          onClick={() => setShowPalette(true)}
                        >
                          All {art.palette.length} inks
                        </button>
                      </div>
                    )}
                  <div className="legend">
                    {art?.palette.map(
                      (m, i) =>
                        ((showPalette && !s.shapeDots) || usedInks.has(i)) && (
                          <button
                            className={paint === i ? "chosen" : ""}
                            disabled={!!s.shapeDots}
                            key={m.id}
                            aria-label={`${markerLabel(m, i)} marker ${m.code || "code not entered"} ${symbolDescription(m, i)}, ${usedInks.get(i) ?? 0} ${s.mode === "dots" ? "dots" : "regions"}`}
                            title={`${markerLabel(m, i)} · marker ${m.code || "code not entered"} · ${m.name} · ${colorSource(m, project.palette)}`}
                            onClick={() => {
                              setPaint(paint === i ? null : i);
                              setMerge(false);
                            }}
                          >
                            <span
                              className="swatch"
                              style={{
                                background: m.hex,
                                color: contrastInk(m.hex),
                              }}
                            >
                              <b className="swatch-number">{m.code || "?"}</b>
                            </span>
                            <strong>
                              <MarkerGlyph marker={m} index={i} />
                            </strong>
                            <span>
                              {m.name}
                              <small>{m.code || "Custom / unverified"}</small>
                            </span>
                            <small className="ink-count">
                              {usedInks.get(i) ?? 0}
                            </small>
                            {paint === i && <Check size={14} />}
                          </button>
                        ),
                    )}
                  </div>
                  <p className="hint marker-key-hint">
                    Marker code, symbol and{" "}
                    {s.mode === "dots" ? "dot" : "region"} count. Select an ink
                    to recolor.
                  </p>
                  {paint !== null && paint >= 0 && art?.palette[paint] && (
                    <label className="field marker-code-editor">
                      <span className="ink-info">
                        {art.palette[paint].name} ·{" "}
                        {colorSource(art.palette[paint], project.palette)}
                      </span>
                      Marker number for {markerLabel(art.palette[paint], paint)}
                      <input
                        aria-label="Selected marker number"
                        disabled={busy}
                        maxLength={64}
                        placeholder="Enter the number on your marker"
                        value={art.palette[paint].code || ""}
                        onChange={(e) => {
                          const id = art.palette[paint].id;
                          updatePalette({
                            ...project.palette,
                            markers: project.palette.markers.map((m) =>
                              m.id === id ? { ...m, code: e.target.value } : m,
                            ),
                          });
                        }}
                      />
                    </label>
                  )}
                  {project.palette.markers.length <= 60 &&
                    project.palette.markers.some((m) => !m.symbol) && (
                      <button
                        className="text-button"
                        onClick={() =>
                          updatePalette({
                            ...project.palette,
                            markers: withSymbols(project.palette.markers),
                          })
                        }
                      >
                        Use single-character symbols
                      </button>
                    )}
                  <button
                    className="text-button"
                    onClick={() =>
                      updatePalette(structuredClone(initialPalette))
                    }
                  >
                    Load Maui 60 chart palette
                  </button>
                  <button
                    className="text-button"
                    onClick={() => setTab("Marker Sets")}
                  >
                    Edit & calibrate marker set <ChevronRight size={13} />
                  </button>
                </section>
                <section className="optional-details edit-tools">
                  <details open>
                    <summary>Artwork edits</summary>
                    {s.shapeDots ? (
                      <button onClick={() => setShapeDotsOpen(true)}>
                        Change region colors
                      </button>
                    ) : (
                      <>
                        <p className="hint">
                          Select a color, then click{" "}
                          {s.mode === "dots"
                            ? "or drag across dots"
                            : "a region"}{" "}
                          to recolor.{" "}
                          {paint !== null
                            ? "Painting is on."
                            : "Click artwork to inspect its color."}
                        </p>
                        <div className="button-row">
                          <button
                            className={paint === -1 ? "selected" : ""}
                            onClick={() => {
                              setPaint(paint === -1 ? null : -1);
                              setMerge(false);
                            }}
                          >
                            Leave blank
                          </button>
                          <button
                            onClick={() => {
                              setPaint(null);
                              setMerge(false);
                            }}
                          >
                            Inspect
                          </button>
                        </div>
                        {s.mode === "lines" && (
                          <button
                            className={merge ? "selected full" : "full"}
                            onClick={() => {
                              setMerge(!merge);
                              setFirstRegion(null);
                              setPaint(null);
                            }}
                          >
                            {merge
                              ? "Select two adjacent regions"
                              : "Merge regions / remove boundary"}
                          </button>
                        )}
                      </>
                    )}
                  </details>
                </section>
                <section className="optional-details print-tools">
                  <details open>
                    <summary>Print details</summary>
                    <dl>
                      <div>
                        <dt>
                          {s.mode === "dots"
                            ? "Coloring dots"
                            : "Color regions"}
                        </dt>
                        <dd>
                          {art
                            ? (s.mode === "dots"
                                ? visibleDots.length
                                : art.regions.length
                              ).toLocaleString()
                            : "—"}
                        </dd>
                      </div>
                      <div>
                        <dt>Finished size</dt>
                        <dd>
                          {s.width} × {s.height} in
                        </dd>
                      </div>
                      <div>
                        <dt>Binding</dt>
                        <dd>Top spiral</dd>
                      </div>
                      <div>
                        <dt>Guide size</dt>
                        <dd>{art ? guideSize : "—"}</dd>
                      </div>
                    </dl>
                  </details>
                  {warnings.map((w) => (
                    <p className="warning" key={w}>
                      {w}
                    </p>
                  ))}
                </section>
              </div>
              <div className="details-export">
                <ExportButtons />
              </div>
            </aside>
          </main>
          <MobileStudioNav
            panel={mobilePanel}
            step={activeStep}
            onSelect={(panel, step) => {
              setPanelsHidden(false);
              setMobilePanel(panel);
              if (panel !== "edit") {
                setPaint(null);
                setMerge(false);
                setFirstRegion(null);
              }
              if (step !== undefined) setActiveStep(step);
              if (
                (panel === "edit" || panel === "colors") &&
                preview !== "Template" &&
                preview !== "Colored"
              )
                setPreview("Colored");
            }}
          />
        </>
      ) : null}
      {tab === "My Projects" && (
        <main className="page-content">
          <div className="page-title">
            <div className="eyebrow">YOUR PERSONAL COLLECTION</div>
            <h1>A shelf of little possibilities.</h1>
            <p>
              Saved on this device. Export backups before clearing browser
              storage.
            </p>
            <div className="button-row">
              <button
                className="primary"
                disabled={!ready}
                onClick={() => importInput.current?.click()}
              >
                <FolderOpen size={16} /> Import project or notebook
              </button>
              <button
                disabled={!canSaveProject}
                onClick={() => action(save, "Project saved")}
              >
                Save current project
              </button>
            </div>
          </div>
          <div className="project-grid">
            {saved.length ? (
              saved.map((p) => (
                <article className="project-card" key={p.id}>
                  <button className="project-preview" onClick={() => open(p)}>
                    {p.art ? (
                      <div
                        dangerouslySetInnerHTML={{
                          __html: artworkSVG(p, true),
                        }}
                      />
                    ) : (
                      <img src={p.image} alt={p.title} />
                    )}
                  </button>
                  <h2>{p.title}</h2>
                  <p>
                    {p.settings.mode === "dots" ? "Dot Art" : "Line Art"} ·{" "}
                    {p.settings.difficulty} ·{" "}
                    {new Date(p.updated).toLocaleDateString()}
                  </p>
                  <div className="button-row">
                    <button onClick={() => open(p)}>Open</button>
                    <button
                      title="Duplicate project"
                      onClick={() =>
                        action(async () => {
                          await saveProject({
                            ...p,
                            id: crypto.randomUUID(),
                            title: p.title + " copy",
                            updated: Date.now(),
                          });
                          setSaved(await getProjects());
                        }, "Project duplicated")
                      }
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      title="Export project backup"
                      onClick={() =>
                        download(
                          JSON.stringify(p),
                          `${p.title}.json`,
                          "application/json",
                        )
                      }
                    >
                      <Download size={14} />
                    </button>
                    <button
                      title="Delete saved project"
                      onClick={() => {
                        if (confirm(`Delete "${p.title}" from this device?`))
                          action(async () => {
                            await deleteProject(p.id);
                            setSaved(await getProjects());
                          }, "Project deleted");
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty">
                <FolderOpen size={36} />
                <h2>Your collection starts here.</h2>
                <p>
                  Create a page, then save it to keep its photo, settings and
                  edits.
                </p>
                <button onClick={() => setTab("Create")}>
                  Back to the studio
                </button>
              </div>
            )}
          </div>
        </main>
      )}
      {tab === "Marker Sets" && (
        <main className="page-content marker-page">
          <div className="page-title">
            <h1>Marker sets</h1>
            <p>{project.palette.name}</p>
          </div>
          <MarkerSummary palette={project.palette} />
          <div className="marker-jumps">
            {[
              ["marker-collection-title", "Manage markers"],
              ["marker-review-title", "Compare colors"],
              ["set-settings", "Saved sets"],
              ["set-calibration", "Calibrate"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => {
                  const target = document.getElementById(id);
                  if (!target) return;
                  target.tabIndex = -1;
                  target.focus({ preventScroll: true });
                  target.scrollIntoView({ block: "start" });
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="marker-layout">
            <section className="card">
              <h2 id="set-settings">Collection settings</h2>
              <details className="chart-source" open>
                <summary>About the default Maui 60 chart</summary>
                <p>{paletteData.note}</p>
                <a
                  className="link"
                  href={paletteData.purchase}
                  target="_blank"
                  rel="noreferrer"
                >
                  View the product at Target ↗
                </a>
              </details>
              <label className="field">
                Your collection name
                <input
                  value={project.palette.name}
                  onChange={(e) =>
                    updatePalette({ ...project.palette, name: e.target.value })
                  }
                />
              </label>
              <label className="field">
                Paper / calibration profile
                <input
                  value={project.palette.paper}
                  onChange={(e) =>
                    updatePalette({ ...project.palette, paper: e.target.value })
                  }
                />
              </label>
              <div className="button-row">
                <button onClick={() => paletteInput.current?.click()}>
                  Import palette JSON
                </button>
                <button
                  onClick={() =>
                    download(
                      JSON.stringify(project.palette, null, 2),
                      "marker-palette.json",
                      "application/json",
                    )
                  }
                >
                  Export palette
                </button>
              </div>
              <MarkerLibrary
                palette={project.palette}
                onApply={updatePalette}
              />
            </section>
            <section className="card">
              <h2 id="set-calibration">Calibrate on your paper</h2>
              {s.shapeDots && (
                <p className="hint">
                  Changing active marker colors rebuilds this shape-first page
                  and resets its ink choices.
                </p>
              )}
              <ol className="instructions">
                <li>Download the blank calibration chart and print at 100%.</li>
                <li>
                  Fill each box with its matching physical marker. Enter its
                  real identifier below.
                </li>
                <li>
                  Scan flat, evenly lit, and crop precisely to the outer frame.
                  Perspective correction is not automatic.
                </li>
                <li>
                  Choose the chart sheet, upload the cropped scan, then review
                  each sampled swatch.
                </li>
              </ol>
              <button
                onClick={() =>
                  action(async () =>
                    download(
                      await calibrationPDF(project.palette),
                      "marker-swatch-calibration.pdf",
                    ),
                  )
                }
              >
                <Download size={15} /> Blank calibration chart
              </button>
              <label className="field">
                Chart sheet
                <select
                  value={chartSheet}
                  disabled={calibrationBusy}
                  onChange={(e) => setCalibrationSheet(Number(e.target.value))}
                >
                  {Array.from({ length: chartSheets }, (_, i) => (
                    <option key={i} value={i + 1}>
                      Sheet {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="primary"
                disabled={!ready || calibrationBusy}
                onClick={() => calibrationInput.current?.click()}
              >
                <Upload size={15} /> Sample cropped scan
              </button>
              {calibrationBusy && (
                <p role="status">Sampling chart sheet {chartSheet}…</p>
              )}
              <p className="hint">
                Median sampling with white-reference correction. Digital values
                remain approximate; always compare a physical proof.
              </p>
              {!!project.palette.calibration?.captures.length && (
                <details className="calibration-history">
                  <summary>Saved capture conditions</summary>
                  <ul>
                    {project.palette.calibration.captures.map(
                      (capture, index) => (
                        <li key={index}>
                          <strong>
                            Sheet {capture.sheet} · {capture.markerIds.length}{" "}
                            swatches
                          </strong>
                          <span>Paper: {capture.paper || "Unspecified"}</span>
                          <span>
                            Lighting: {capture.lighting || "Unspecified"}
                          </span>
                          <span>
                            Capture conditions:{" "}
                            {capture.conditions || "Unspecified"}
                          </span>
                        </li>
                      ),
                    )}
                  </ul>
                </details>
              )}
            </section>
          </div>
          <MarkerReview palette={project.palette} />
          <MarkerCollection
            palette={project.palette}
            onChange={(next) =>
              updatePalette(editedPalette(project.palette, next))
            }
          />
        </main>
      )}
      {tab === "Notebook Builder" && (
        <main className="page-content">
          <div className="page-title">
            <div className="eyebrow">YOUR ART, BOUND TOGETHER</div>
            <h1>A small book. Made by you.</h1>
            <p>
              Mix dot art and line art. Every page keeps its own settings,
              colors and edits.
            </p>
          </div>
          <button className="primary new-notebook-page" onClick={newPage}>
            <Plus size={16} />
            Create a page for this notebook
          </button>
          <div className="notebook-layout">
            <section>
              <div className="card">
                <label className="field">
                  Notebook title
                  <input
                    value={notebook.title}
                    onChange={(e) =>
                      setNotebook((n) => ({ ...n, title: e.target.value }))
                    }
                  />
                </label>
                <div className="button-row">
                  <button
                    disabled={!exportAllowed || dotBlocked}
                    onClick={() =>
                      setNotebook((n) => ({
                        ...n,
                        pages: [
                          ...n.pages,
                          structuredClone({
                            ...project,
                            id: crypto.randomUUID(),
                          }),
                        ],
                      }))
                    }
                  >
                    <Plus size={15} /> Add current artwork
                  </button>
                  <button onClick={() => importInput.current?.click()}>
                    Import notebook
                  </button>
                </div>
              </div>
              {notebook.pages.map((p, i) => (
                <article className="notebook-page" key={p.id}>
                  <span className="page-index">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div
                    className="mini-paper"
                    dangerouslySetInnerHTML={{ __html: artworkSVG(p, true) }}
                  />
                  <div className="page-info">
                    <input
                      aria-label={`Page ${i + 1} title`}
                      value={p.title}
                      onChange={(e) =>
                        setNotebook((n) => ({
                          ...n,
                          pages: n.pages.map((v, j) =>
                            j === i ? { ...v, title: e.target.value } : v,
                          ),
                        }))
                      }
                    />
                    <p>
                      {p.settings.mode === "dots" ? "Dot Art" : "Line Art"} ·{" "}
                      {p.settings.difficulty} · {p.art?.palette.length} colors
                    </p>
                    <button
                      className="text-button"
                      onClick={() => {
                        open(p);
                        setNotice(
                          "Edit the page, then use Replace notebook page to apply changes.",
                        );
                      }}
                    >
                      Edit this page
                    </button>
                    <button
                      className="text-button"
                      disabled={
                        !exportAllowed || dotBlocked || project.id !== p.id
                      }
                      onClick={() =>
                        setNotebook((n) => ({
                          ...n,
                          pages: n.pages.map((v) =>
                            v.id === p.id ? structuredClone(project) : v,
                          ),
                        }))
                      }
                    >
                      Replace notebook page with current edits
                    </button>
                  </div>
                  <div className="page-actions">
                    <button
                      aria-label={`Move page ${i + 1} up`}
                      disabled={i === 0}
                      onClick={() =>
                        setNotebook((n) => {
                          const pages = [...n.pages];
                          [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]];
                          return { ...n, pages };
                        })
                      }
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      aria-label={`Move page ${i + 1} down`}
                      disabled={i === notebook.pages.length - 1}
                      onClick={() =>
                        setNotebook((n) => {
                          const pages = [...n.pages];
                          [pages[i], pages[i + 1]] = [pages[i + 1], pages[i]];
                          return { ...n, pages };
                        })
                      }
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      aria-label={`Duplicate page ${i + 1}`}
                      onClick={() =>
                        setNotebook((n) => {
                          const pages = [...n.pages];
                          pages.splice(i + 1, 0, {
                            ...structuredClone(p),
                            id: crypto.randomUUID(),
                          });
                          return { ...n, pages };
                        })
                      }
                    >
                      <Copy size={15} />
                    </button>
                    <button
                      aria-label={`Remove page ${i + 1}`}
                      onClick={() =>
                        setNotebook((n) => ({
                          ...n,
                          pages: n.pages.filter((_, j) => i !== j),
                        }))
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </article>
              ))}
              {!notebook.pages.length && (
                <div className="empty">
                  <BookOpen size={38} />
                  <h2>Room for your favorite moments.</h2>
                  <p>Add your current artwork to begin a notebook.</p>
                </div>
              )}
            </section>
            <aside className="card notebook-spec">
              <h2>The finishing details</h2>
              <label className="check">
                <input
                  type="checkbox"
                  checked={notebook.numbering}
                  onChange={(e) =>
                    setNotebook((n) => ({ ...n, numbering: e.target.checked }))
                  }
                />{" "}
                Page numbering
              </label>
              <label className="field">
                Protective sheet
                <select
                  value={notebook.protective}
                  onChange={(e) =>
                    setNotebook((n) => ({
                      ...n,
                      protective: e.target.value as Notebook["protective"],
                    }))
                  }
                >
                  <option value="removable">Removable reusable insert</option>
                  <option value="bound">Bound-in · confirm mechanics</option>
                </select>
              </label>
              {(["paperGsm", "boardMm", "quantity"] as const).map((key) => (
                <label className="field" key={key}>
                  {key === "paperGsm"
                    ? "Uncoated paper (gsm)"
                    : key === "boardMm"
                      ? "Chipboard thickness (mm)"
                      : "Quantity for estimate"}
                  <input
                    type="number"
                    min={key === "boardMm" ? 0.5 : 1}
                    step={key === "boardMm" ? 0.1 : 1}
                    max={key === "quantity" ? 10000 : 500}
                    value={notebook[key]}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (value > 0)
                        setNotebook((n) => ({ ...n, [key]: value }));
                    }}
                  />
                </label>
              ))}
              <p className="hint">
                Prototype specs: 120–160 gsm paper, 1.5–2 mm board, top spiral /
                Wire-O. Verify stock, binding, bleed and insert fit with your
                printer.
              </p>
              <h3>Editable cost assumptions · USD</h3>
              {(
                [
                  "paperCost",
                  "coverCost",
                  "boardCost",
                  "plasticCost",
                  "bindingCost",
                  "laborCost",
                ] as const
              ).map((key, i) => (
                <label className="cost-row" key={key}>
                  {
                    [
                      "Paper / printed sheet",
                      "Cover",
                      "Backing board",
                      "Protective insert",
                      "Binding",
                      "Cutting & assembly",
                    ][i]
                  }
                  <input
                    type="number"
                    min="0"
                    step=".05"
                    value={notebook[key]}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (value >= 0)
                        setNotebook((n) => ({ ...n, [key]: value }));
                    }}
                  />
                </label>
              ))}
              <dl>
                <div>
                  <dt>Estimated unit cost</dt>
                  <dd>${estimatedCost(notebook).toFixed(2)}</dd>
                </div>
                <div>
                  <dt>Estimated total</dt>
                  <dd>
                    ${(estimatedCost(notebook) * notebook.quantity).toFixed(2)}
                  </dd>
                </div>
              </dl>
              <p className="hint">
                Your assumptions, not supplier quotations. Tax, shipping and
                waste are not included.
              </p>
              <button
                className="primary full"
                disabled={!notebook.pages.length || exporting}
                onClick={() =>
                  action(
                    () => notebookZIP(notebook),
                    "Manufacturing package downloaded",
                  )
                }
              >
                <Download size={16} />
                {exporting ? "Preparing files…" : "Download manufacturing ZIP"}
              </button>
              <button
                className="text-button"
                onClick={() =>
                  download(
                    JSON.stringify({ version: 1, notebook }),
                    `${notebook.title}.json`,
                    "application/json",
                  )
                }
              >
                Export notebook backup
              </button>
              <p className="hint">
                9 production files: interior, cover, backing, protective sheet,
                keys, calibration chart, colored preview, guide and bill of
                materials. Export the separate notebook backup to keep an
                editable copy, including original photos. Review notebook and
                page titles before sharing with a supplier; page titles can come
                from photo filenames.
              </p>
            </aside>
          </div>
        </main>
      )}
      {tab === "Manufacturing Guide" && (
        <main className="page-content">
          <div className="page-title">
            <div className="eyebrow">FROM PIXELS TO PAPER</div>
            <h1>Make something you can hold.</h1>
            <p>
              A practical guide to your first spiral-bound coloring notebook.
            </p>
          </div>
          <div className="guide-grid">
            <section className="card">
              <h2>A thoughtfully simple stack</h2>
              <div className="stack-diagram">
                {[
                  "Front cover",
                  "Instruction card",
                  "Single-sided artwork",
                  "Moveable PP / PET insert",
                  "Color key",
                  "Rigid chipboard backing",
                ].map((t, i) => (
                  <div
                    key={t}
                    style={{
                      marginLeft: i * 9,
                      background: [
                        "#eee2cc",
                        "#faf8f0",
                        "#fff",
                        "#d9ebe5",
                        "#f5f0e5",
                        "#b9a488",
                      ][i],
                    }}
                  >
                    <span>{i + 1}</span>
                    {t}
                  </div>
                ))}
              </div>
              <p className="hint">
                Top spiral or Wire-O through the approved binding area. Insert
                the protective sheet directly under the active artwork, then
                move it forward.
              </p>
            </section>
            <section className="card">
              <h2>Give your artwork breathing room</h2>
              <svg
                className="safe-diagram"
                viewBox="0 0 300 240"
                role="img"
                aria-label="Page diagram showing top binding and safe print area"
              >
                <rect
                  x="65"
                  y="10"
                  width="160"
                  height="220"
                  fill="#faf8f0"
                  stroke="#b9bcae"
                />
                <rect x="65" y="10" width="160" height="30" fill="#e3dfd2" />
                <text x="145" y="29" textAnchor="middle" fontSize="9">
                  TOP BINDING · 0.6 in
                </text>
                <rect
                  x="78"
                  y="48"
                  width="134"
                  height="168"
                  fill="none"
                  stroke="#6c8d73"
                  strokeDasharray="4 3"
                />
                <text x="145" y="120" textAnchor="middle" fontSize="11">
                  Safe artwork area
                </text>
                <text x="145" y="137" textAnchor="middle" fontSize="9">
                  0.25 in safe margins
                </text>
                <text x="236" y="130" fontSize="10">
                  7 in
                </text>
                <text x="132" y="239" fontSize="10">
                  5 in
                </text>
              </svg>
              <p className="hint">
                Shown: prototype 5 × 7 inch format. Cover and backing share the
                finished dimensions; confirm any cover overhang and bleed with
                the printer.
              </p>
            </section>
          </div>
          <section className="card guide-steps">
            <h2>Your first notebook, step by step</h2>
            {guideSteps.map((step, i) => (
              <div key={step}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                <p>{step}</p>
              </div>
            ))}
          </section>
          <div className="guide-grid">
            <section className="card">
              <h2>A reusable little safeguard</h2>
              <p>
                Place the reusable protective sheet directly underneath the
                artwork you're coloring. Move the sheet to the next page as you
                progress.
              </p>
              <p>
                Use a smooth removable PP or PET insert, or ask your printer
                about a mechanically suitable bound-in sheet. A printed
                instruction card can accompany blank plastic. Printing directly
                on plastic requires a compatible material and process.
              </p>
              <button
                onClick={() =>
                  action(async () =>
                    download(
                      await protectivePDF(
                        project,
                        notebook.protective === "bound",
                      ),
                      "protective-sheet-template.pdf",
                    ),
                  )
                }
              >
                Download cutting template & instructions
              </button>
            </section>
            <section className="card">
              <h2>Ask a printer for a quote</h2>
              <p>
                Request quantities of 1, 5, 10, 25, 50 and 100. Specify finished
                size, page count, single-sided stock, cover stock, rigid
                backing, insert material, binding, hole pitch, proofing,
                delivery and assembly.
              </p>
              <p>
                Edit dimensions in Create and material assumptions in Notebook
                Builder. The ZIP includes these specifications and a bill of
                materials. RGB exports are not certified CMYK production files.
              </p>
              <button
                onClick={() =>
                  action(async () =>
                    download(
                      await documentPDF("PRINTING SPECIFICATIONS", [
                        `Notebook: ${notebook.title}`,
                        `Quote quantities: 1, 5, 10, 25, 50, 100.`,
                        `Finished size: ${s.width} x ${s.height} inches. ${notebook.pages.length} single-sided pages.`,
                        `Paper: ${notebook.paperGsm} gsm uncoated. Backing: ${notebook.boardMm} mm chipboard.`,
                        `Top spiral / Wire-O. Clearance ${s.binding} in; margin ${s.margin} in; bleed ${s.bleed} in.`,
                        `Protective insert: PP / PET, ${notebook.protective}.`,
                        `Confirm cover stock, hole pitch, binding diameter, material proof, color proof, finishing, shipping and turnaround.`,
                      ]),
                      "printing-specifications.pdf",
                    ),
                  )
                }
              >
                Download current specification sheet
              </button>
            </section>
          </div>
        </main>
      )}
      {calibrationDraft && isCurrentCalibration(calibrationDraft) && (
        <CalibrationReview
          palette={calibrationDraft.palette}
          samples={calibrationDraft.samples}
          sheet={calibrationDraft.sheet}
          onCancel={() => setCalibrationDraft(undefined)}
          onApply={(palette) => {
            if (!isCurrentCalibration(calibrationDraft)) return;
            setCalibrationDraft(undefined);
            updatePalette(palette);
            setNotice(
              `Reviewed swatches from sheet ${calibrationDraft.sheet} applied.`,
            );
          }}
        />
      )}
      {shapeDotsOpen && tab === "Create" && (
        <ShapeDotsEditor
          key={project.id}
          project={project}
          onClose={() => setShapeDotsOpen(false)}
          onGenerate={generateShapeDots}
          onPhotoDots={returnToPhotoDots}
        />
      )}
      {faceSearch === project && canSearchFaces && tab === "Create" && (
        <AdditionalFaces
          project={project}
          onClose={() => setFaceSearch(undefined)}
          onApply={applyAdditionalFaces}
        />
      )}
      {faceTreatmentOpen && tab === "Create" && (
        <FaceTreatmentEditor
          project={project}
          currentReady={canAdjustFaces}
          onClose={() => setFaceTreatmentOpen(false)}
          onApply={applyFaceTreatments}
        />
      )}
      {pageComparisonOpen && tab === "Create" && (
        <PageSizeComparison
          project={project}
          size={comparisonSize}
          currentReady={currentDotArtReady}
          cached={comparisonVariant}
          reuseCachedEdits={preview !== "Strategies"}
          onClose={() => setPageComparisonOpen(false)}
          onApply={() => {
            setPageComparisonOpen(false);
            settings({
              width: comparisonSize.width,
              height: comparisonSize.height,
            });
          }}
        />
      )}
      {(cropOpen || project.cropReview) && (
        <CropEditor
          key={project.id}
          project={project}
          status={analysisStatus}
          onApply={(framing, shapeFirst) => {
            const update = (p: Project) => ({
              ...p,
              framing,
              portraitFaces:
                p.framing &&
                framing.cx === p.framing.cx &&
                framing.cy === p.framing.cy &&
                framing.zoom === p.framing.zoom &&
                framing.allowOutside === p.framing.allowOutside
                  ? p.portraitFaces
                  : undefined,
              cropReview: false,
              ...(p.settings.shapeDots
                ? {
                    art: undefined,
                    shapeFills: undefined,
                    shapeOutline: undefined,
                  }
                : {}),
              edits: {},
              variants: undefined,
            });
            if (s.shapeDots) edit(update);
            else setProject(update);
            setCropOpen(false);
            setActiveStep(2);
            setMobilePanel("steps");
            if (shapeFirst) setShapeDotsOpen(true);
          }}
          onDismiss={() => {
            setProject((p) => ({ ...p, cropReview: false }));
            setCropOpen(false);
            setActiveStep(2);
            setMobilePanel("steps");
          }}
          onRetry={() => setAnalysisRequest((n) => n + 1)}
        />
      )}
      <footer>
        <span>
          <Flower2 size={14} /> A little less scrolling. A little more coloring.
        </span>
        <span>
          Made for real paper & real moments. · No accounts. No uploads.
        </span>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () =>
    navigator.serviceWorker
      .register(new URL("sw.js", document.baseURI).href)
      .catch(() => {}),
  );
}
