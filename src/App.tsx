import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Grid3x3,
  ImagePlus,
  Layers,
  Pause,
  Play,
  Redo2,
  Repeat,
  RotateCcw,
  SkipBack,
  SlidersHorizontal,
  Undo2,
  Video,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AiGeneratorModal } from "./components/AiGeneratorModal";
import { CanvasStage } from "./components/CanvasStage";
import { ExportModal } from "./components/ExportModal";
import { InspectorPanel } from "./components/InspectorPanel";
import { LayersPanel } from "./components/LayersPanel";
import { TemplatesModal } from "./components/TemplatesModal";
import { TopBar } from "./components/TopBar";
import { ASPECT_RATIOS } from "./data/palettes";
import { RAWAJ_TEMPLATES } from "./data/templates";
import { AspectRatioKey, ColorPalettePreset, SvgDocument, SvgLayer } from "./types/editor";
import { processPhoneImageFile } from "./utils/imageImport";
import { parseSvgToLayers } from "./utils/svgSerializer";
import { registerVideoBlob } from "./utils/videoBlobCache";
import { loadWatermarkImage } from "./utils/watermark";

const STORAGE_KEY = "rawaj_svg_studio_doc_v2";

function loadInitialDocument(): SvgDocument {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as SvgDocument;
      if (parsed && Array.isArray(parsed.layers) && parsed.width > 0 && parsed.height > 0) {
        // Drop stale session-only blob: video layers after page reload
        const cleanedLayers = parsed.layers.filter(
          (l) => !(l.type === "video" && l.videoSrc?.startsWith("blob:"))
        );
        return { ...parsed, layers: cleanedLayers };
      }
    }
  } catch {
    // Fallback to default template
  }
  return structuredClone(RAWAJ_TEMPLATES[0]);
}

export default function App() {
  const [doc, setDoc] = useState<SvgDocument>(() => loadInitialDocument());
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => loadInitialDocument().layers[3]?.id ?? null
  );
  const [history, setHistory] = useState<SvgDocument[]>([]);
  const [future, setFuture] = useState<SvgDocument[]>([]);

  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(0.5);
  const [showGrid, setShowGrid] = useState(false);

  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templatesKind, setTemplatesKind] = useState<"static" | "video">("static");
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMode, setAiModalMode] = useState<"svg" | "copy">("svg");
  const [exportOpen, setExportOpen] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [playheadSec, setPlayheadSec] = useState<number>(() => doc.durationSec ?? 5);

  const [mobileDrawer, setMobileDrawer] = useState<"layers" | "inspector">("inspector");
  const [mobileSheetMode, setMobileSheetMode] = useState<"compact" | "expanded" | "collapsed">("compact");
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const replaceVideoLayerIdRef = useRef<string | null>(null);
  const replaceImageLayerIdRef = useRef<string | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Preload protected transparent watermark logo once on startup
  useEffect(() => {
    loadWatermarkImage().catch(() => {});
  }, []);

  // Auto-save active project locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Ignore storage quota errors
    }
  }, [doc]);

  const pushSnapshot = useCallback((snapshot: SvgDocument) => {
    setHistory((prev) => [...prev.slice(-29), structuredClone(snapshot)]);
    setFuture([]);
  }, []);

  const commitCurrentSnapshot = useCallback(() => {
    pushSnapshot(docRef.current);
  }, [pushSnapshot]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [structuredClone(docRef.current), ...f.slice(0, 29)]);
      setDoc(previous);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistory((h) => [...h.slice(-29), structuredClone(docRef.current)]);
      setDoc(next);
      return prev.slice(1);
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        if (isEditingText) return;
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        if (isEditingText) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && !isEditingText && selectedLayerId) {
        e.preventDefault();
        pushSnapshot(docRef.current);
        setDoc((prev) => ({
          ...prev,
          layers: prev.layers.filter((l) => l.id !== selectedLayerId),
          updatedAt: Date.now(),
        }));
        setSelectedLayerId(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo, selectedLayerId, pushSnapshot]);

  const handleUpdateDocument = useCallback(
    (patch: Partial<SvgDocument>, commit = false) => {
      if (commit) {
        pushSnapshot(docRef.current);
      }
      setDoc((prev) => ({ ...prev, ...patch, updatedAt: Date.now() }));
    },
    [pushSnapshot]
  );

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<SvgLayer>, commit = false) => {
      if (commit) {
        pushSnapshot(docRef.current);
      }
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((layer) =>
          layer.id === id ? { ...layer, ...patch } : layer
        ),
        updatedAt: Date.now(),
      }));
    },
    [pushSnapshot]
  );

  const handleToggleVisibility = useCallback(
    (id: string) => {
      pushSnapshot(docRef.current);
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === id ? { ...l, visible: !l.visible } : l
        ),
        updatedAt: Date.now(),
      }));
    },
    [pushSnapshot]
  );

  const handleToggleLock = useCallback(
    (id: string) => {
      pushSnapshot(docRef.current);
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === id ? { ...l, locked: !l.locked } : l
        ),
        updatedAt: Date.now(),
      }));
    },
    [pushSnapshot]
  );

  const handleMoveLayer = useCallback(
    (id: string, direction: "up" | "down") => {
      pushSnapshot(docRef.current);
      setDoc((prev) => {
        const idx = prev.layers.findIndex((l) => l.id === id);
        if (idx === -1) return prev;
        const targetIdx = direction === "up" ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= prev.layers.length) return prev;
        const copy = [...prev.layers];
        const [item] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, item);
        return { ...prev, layers: copy, updatedAt: Date.now() };
      });
    },
    [pushSnapshot]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      pushSnapshot(docRef.current);
      const source = docRef.current.layers.find((l) => l.id === id);
      if (!source) return;
      const cloned: SvgLayer = {
        ...structuredClone(source),
        id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${source.name} (نسخة)`,
        x: source.x + 28,
        y: source.y + 28,
        locked: false,
      };
      setDoc((prev) => ({
        ...prev,
        layers: [...prev.layers, cloned],
        updatedAt: Date.now(),
      }));
      setSelectedLayerId(cloned.id);
    },
    [pushSnapshot]
  );

  const handleDeleteLayer = useCallback(
    (id: string) => {
      pushSnapshot(docRef.current);
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.filter((l) => l.id !== id),
        updatedAt: Date.now(),
      }));
      setSelectedLayerId((curr) => (curr === id ? null : curr));
    },
    [pushSnapshot]
  );

  const handleRenameLayer = useCallback(
    (id: string, name: string) => {
      pushSnapshot(docRef.current);
      setDoc((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === id ? { ...l, name } : l)),
        updatedAt: Date.now(),
      }));
    },
    [pushSnapshot]
  );

  const handleAddLayer = useCallback(
    (kind: "text" | "rect" | "circle" | "cta" | "badge-icon") => {
      pushSnapshot(docRef.current);
      const w = docRef.current.width;
      const h = docRef.current.height;
      const uid = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (kind === "text") {
        const layer: SvgLayer = {
          id: uid,
          name: "نص جديد",
          type: "text",
          visible: true,
          locked: false,
          x: Math.round(w * 0.15),
          y: Math.round(h * 0.42),
          width: Math.round(w * 0.7),
          height: 80,
          rotation: 0,
          opacity: 1,
          fill: "#551465",
          stroke: "none",
          strokeWidth: 0,
          text: "عنوان إعلاني قابل للتعديل",
          fontFamily: "Cairo",
          fontSize: Math.round(Math.min(w, h) * 0.052),
          fontWeight: 700,
          lineHeight: 1.35,
          letterSpacing: 0,
          textAlign: "center",
        };
        setDoc((prev) => ({ ...prev, layers: [...prev.layers, layer], updatedAt: Date.now() }));
        setSelectedLayerId(layer.id);
        return;
      }

      if (kind === "rect") {
        const layer: SvgLayer = {
          id: uid,
          name: "بطاقة مستطيلة",
          type: "rect",
          visible: true,
          locked: false,
          x: Math.round(w * 0.25),
          y: Math.round(h * 0.35),
          width: Math.round(w * 0.5),
          height: Math.round(h * 0.22),
          rotation: 0,
          opacity: 1,
          fill: "#551465",
          stroke: "none",
          strokeWidth: 0,
          borderRadius: 20,
        };
        setDoc((prev) => ({ ...prev, layers: [...prev.layers, layer], updatedAt: Date.now() }));
        setSelectedLayerId(layer.id);
        return;
      }

      if (kind === "circle") {
        const size = Math.round(Math.min(w, h) * 0.24);
        const layer: SvgLayer = {
          id: uid,
          name: "شكل دائري",
          type: "circle",
          visible: true,
          locked: false,
          x: Math.round((w - size) / 2),
          y: Math.round((h - size) / 2),
          width: size,
          height: size,
          rotation: 0,
          opacity: 0.9,
          fill: "#551465",
          stroke: "none",
          strokeWidth: 0,
        };
        setDoc((prev) => ({ ...prev, layers: [...prev.layers, layer], updatedAt: Date.now() }));
        setSelectedLayerId(layer.id);
        return;
      }

      if (kind === "cta") {
        const btnW = Math.round(Math.min(w * 0.42, 340));
        const btnH = 82;
        const bx = Math.round((w - btnW) / 2);
        const by = Math.round(h * 0.72);
        const bgLayer: SvgLayer = {
          id: `${uid}-bg`,
          name: "خلفية زر الإجراء",
          type: "rect",
          visible: true,
          locked: false,
          x: bx,
          y: by,
          width: btnW,
          height: btnH,
          rotation: 0,
          opacity: 1,
          fill: "#551465",
          stroke: "none",
          strokeWidth: 0,
          borderRadius: 14,
        };
        const txtLayer: SvgLayer = {
          id: `${uid}-txt`,
          name: "نص زر الإجراء",
          type: "text",
          visible: true,
          locked: false,
          x: bx,
          y: by + 22,
          width: btnW,
          height: 44,
          rotation: 0,
          opacity: 1,
          fill: "#FFFFFF",
          stroke: "none",
          strokeWidth: 0,
          text: "اكتشف المزيد",
          fontFamily: "Cairo",
          fontSize: 28,
          fontWeight: 700,
          lineHeight: 1.2,
          letterSpacing: 0,
          textAlign: "center",
        };
        setDoc((prev) => ({
          ...prev,
          layers: [...prev.layers, bgLayer, txtLayer],
          updatedAt: Date.now(),
        }));
        setSelectedLayerId(txtLayer.id);
        return;
      }

      // Vector geometric emblem path
      const iconSize = Math.round(Math.min(w, h) * 0.14);
      const emblemLayer: SvgLayer = {
        id: uid,
        name: "شعار هندسي متجهي",
        type: "path",
        visible: true,
        locked: false,
        x: Math.round((w - iconSize) / 2),
        y: Math.round(h * 0.14),
        width: iconSize,
        height: iconSize,
        rotation: 0,
        opacity: 1,
        fill: "#E2B6F0",
        stroke: "none",
        strokeWidth: 0,
        viewBoxSize: { w: 100, h: 100 },
        pathData:
          "M50 4 L92 28 L92 72 L50 96 L8 72 L8 28 Z M50 22 L76 37 L76 63 L50 78 L24 63 L24 37 Z",
      };
      setDoc((prev) => ({
        ...prev,
        layers: [...prev.layers, emblemLayer],
        updatedAt: Date.now(),
      }));
      setSelectedLayerId(emblemLayer.id);
    },
    [pushSnapshot]
  );

  const handleChangeAspectRatio = useCallback(
    (ratioKey: AspectRatioKey) => {
      const preset = ASPECT_RATIOS.find((r) => r.key === ratioKey);
      if (!preset || preset.key === docRef.current.aspectRatio) return;

      pushSnapshot(docRef.current);
      const oldW = docRef.current.width;
      const oldH = docRef.current.height;
      const sx = preset.width / oldW;
      const sy = preset.height / oldH;
      const uniform = Math.min(sx, sy);

      setDoc((prev) => ({
        ...prev,
        aspectRatio: preset.key,
        width: preset.width,
        height: preset.height,
        layers: prev.layers.map((l) => {
          const nextW = Math.max(
            l.type === "text" ? Math.min(preset.width - 48, 220) : 20,
            Math.round(l.width * (l.type === "circle" ? uniform : sx))
          );
          const nextH = Math.max(20, Math.round(l.height * (l.type === "circle" ? uniform : sy)));
          const scaledX = Math.round(l.x * sx);
          const scaledY = Math.round(l.y * sy);
          const clampedX =
            l.type === "text"
              ? Math.max(20, Math.min(preset.width - nextW - 20, scaledX))
              : scaledX;
          const clampedY =
            l.type === "text"
              ? Math.max(16, Math.min(preset.height - Math.min(nextH, 80), scaledY))
              : scaledY;

          return {
            ...l,
            x: clampedX,
            y: clampedY,
            width: l.type === "text" ? Math.min(nextW, preset.width - 40) : nextW,
            height: nextH,
            fontSize: l.fontSize ? Math.max(16, Math.round(l.fontSize * uniform)) : undefined,
          };
        }),
        updatedAt: Date.now(),
      }));
      showToast(`تم تغيير أبعاد اللوحة إلى ${preset.label}`);
    },
    [pushSnapshot, showToast]
  );

  const handleApplyPalette = useCallback(
    (palette: ColorPalettePreset) => {
      pushSnapshot(docRef.current);
      setDoc((prev) => {
        let textIdx = 0;
        const updatedLayers = prev.layers.map((layer) => {
          if (layer.type === "text") {
            const isSmall = (layer.fontSize ?? 40) < 35;
            const color =
              textIdx === 0
                ? palette.accent
                : isSmall
                ? palette.textMuted
                : palette.textPrimary;
            textIdx++;
            return { ...layer, fill: color };
          }
          if (layer.type === "rect" || layer.type === "circle") {
            if (layer.fill === "none") {
              return { ...layer, stroke: palette.accent };
            }
            const isAccent = layer.width < prev.width * 0.45 && layer.height < prev.height * 0.25;
            return {
              ...layer,
              fill: isAccent ? palette.primary : palette.surface,
              gradient: layer.gradient?.enabled
                ? {
                    ...layer.gradient,
                    startColor: palette.primary,
                    endColor: palette.accent,
                  }
                : layer.gradient,
            };
          }
          if (layer.type === "path") {
            return { ...layer, fill: palette.accent };
          }
          return layer;
        });

        return {
          ...prev,
          backgroundColor: palette.background,
          backgroundGradient: prev.backgroundGradient?.enabled
            ? {
                ...prev.backgroundGradient,
                startColor: palette.background,
                endColor: palette.surface,
              }
            : prev.backgroundGradient,
          layers: updatedLayers,
          updatedAt: Date.now(),
        };
      });
      showToast(`تم تطبيق سمة "${palette.name}"`);
    },
    [pushSnapshot, showToast]
  );

  const handleMountSvgContent = useCallback(
    (svgString: string, titlePrefix: string) => {
      try {
        const parsed = parseSvgToLayers(
          svgString,
          docRef.current.width,
          docRef.current.height
        );
        pushSnapshot(docRef.current);
        setDoc({
          id: `doc-${Date.now()}`,
          title: titlePrefix || "تصميم SVG مستورد",
          aspectRatio: docRef.current.aspectRatio,
          width: parsed.width,
          height: parsed.height,
          backgroundColor: parsed.backgroundColor,
          layers: parsed.layers,
          updatedAt: Date.now(),
        });
        setSelectedLayerId(parsed.layers[0]?.id ?? null);
        showToast(`تم استيراد ${parsed.layers.length} طبقة SVG قابلة للتعديل`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "تعذر قراءة ملف SVG.");
      }
    },
    [pushSnapshot, showToast]
  );

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        handleMountSvgContent(reader.result, file.name.replace(/\.svg$/i, ""));
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const triggerImportVideo = useCallback((replaceLayerId?: string) => {
    replaceVideoLayerIdRef.current = replaceLayerId ?? null;
    videoInputRef.current?.click();
  }, []);

  const triggerImportImage = useCallback((replaceLayerId?: string) => {
    replaceImageLayerIdRef.current = replaceLayerId ?? null;
    imageInputRef.current?.click();
  }, []);

  const handleImportImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const targetReplaceId = replaceImageLayerIdRef.current;
    replaceImageLayerIdRef.current = null;

    // If user picked an SVG file from phone gallery/files, mount it cleanly as SVG when not replacing a photo slot
    if (
      !targetReplaceId &&
      (file.type === "image/svg+xml" || /\.svg$/i.test(file.name))
    ) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          handleMountSvgContent(reader.result, file.name.replace(/\.svg$/i, ""));
        }
      };
      reader.readAsText(file);
      return;
    }

    const isImageFile =
      file.type.startsWith("image/") ||
      /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
    if (!isImageFile) {
      showToast("يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).");
      return;
    }

    const cleanName =
      file.name.replace(/\.[^/.]+$/, "").slice(0, 28) || "صورة من الهاتف";

    try {
      const processed = await processPhoneImageFile(file);
      pushSnapshot(docRef.current);

      if (targetReplaceId) {
        setDoc((prev) => ({
          ...prev,
          layers: prev.layers.map((l) =>
            l.id === targetReplaceId
              ? {
                  ...l,
                  name: cleanName,
                  imageSrc: processed.dataUrl,
                }
              : l
          ),
          updatedAt: Date.now(),
        }));
        showToast("تم استبدال الصورة بنجاح");
        return;
      }

      const currentDoc = docRef.current;
      const studioFrame = currentDoc.layers.find((l) =>
        l.id.includes("studio-stage-frame")
      );

      let layerX = 0;
      let layerY = 0;
      let layerW = currentDoc.width;
      let layerH = currentDoc.height;

      if (studioFrame) {
        layerX = studioFrame.x + 6;
        layerY = studioFrame.y + 6;
        layerW = Math.max(120, studioFrame.width - 12);
        layerH = Math.max(120, studioFrame.height - 12);
      } else {
        const scale = Math.min(
          (currentDoc.width * 0.72) / processed.width,
          (currentDoc.height * 0.72) / processed.height
        );
        layerW = Math.max(80, Math.round(processed.width * scale));
        layerH = Math.max(80, Math.round(processed.height * scale));
        layerX = Math.round((currentDoc.width - layerW) / 2);
        layerY = Math.round((currentDoc.height - layerH) / 2);
      }

      const newImageLayer: SvgLayer = {
        id: `layer-image-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        type: "image",
        visible: true,
        locked: false,
        x: layerX,
        y: layerY,
        width: layerW,
        height: layerH,
        rotation: 0,
        opacity: 1,
        fill: "none",
        stroke: "none",
        strokeWidth: 0,
        borderRadius: studioFrame
          ? Math.max(0, (studioFrame.borderRadius ?? 24) - 4)
          : 12,
        imageSrc: processed.dataUrl,
        imageFit: "contain",
      };

      setDoc((prev) => ({
        ...prev,
        layers: studioFrame
          ? [
              newImageLayer,
              ...prev.layers.map((l) =>
                l.id.includes("studio-stage-hint") ? { ...l, visible: false } : l
              ),
            ]
          : [...prev.layers, newImageLayer],
        updatedAt: Date.now(),
      }));
      setSelectedLayerId(newImageLayer.id);
      showToast("تمت إضافة الصورة من الهاتف إلى التصميم");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "تعذر قراءة ملف الصورة من الهاتف."
      );
    }
  };

  const handleImportVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const isVideoFile =
      file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(file.name);
    if (!isVideoFile) {
      showToast("يرجى اختيار ملف فيديو صالح (MP4 أو MOV أو WebM).");
      return;
    }

    const cleanName =
      file.name.replace(/\.[^/.]+$/, "").slice(0, 28) || "فيديو من الهاتف";
    const targetReplaceId = replaceVideoLayerIdRef.current;
    replaceVideoLayerIdRef.current = null;

    // Copy into an in-memory Blob so Android content:// file grants cannot expire mid-session
    let safeBlob: Blob = file;
    if (file.size <= 120 * 1024 * 1024) {
      try {
        const buffer = await file.arrayBuffer();
        safeBlob = new Blob([buffer], { type: file.type || "video/mp4" });
      } catch {
        safeBlob = file;
      }
    }

    const objectUrl = URL.createObjectURL(safeBlob);
    registerVideoBlob(objectUrl, safeBlob);

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;
    probe.style.cssText =
      "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;";
    document.body.appendChild(probe);

    let settled = false;
    const cleanupProbe = () => {
      probe.onloadedmetadata = null;
      probe.onloadeddata = null;
      probe.onerror = null;
      clearTimeout(fallbackTimer);
      probe.removeAttribute("src");
      probe.load();
      probe.remove();
    };

    const commitVideo = (rawDuration: number) => {
      if (settled) return;
      settled = true;
      const detectedDuration =
        Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 5;
      cleanupProbe();

      pushSnapshot(docRef.current);

      const nextDuration = Math.min(30, Math.max(3, Math.ceil(detectedDuration)));

      if (targetReplaceId) {
        setDoc((prev) => ({
          ...prev,
          isVideoTemplate: true,
          durationSec: nextDuration,
          layers: prev.layers.map((l) =>
            l.id === targetReplaceId
              ? {
                  ...l,
                  name: cleanName,
                  videoSrc: objectUrl,
                  videoDuration: detectedDuration,
                  videoTrimStart: 0,
                }
              : l
          ),
          updatedAt: Date.now(),
        }));
        setPlayheadSec(0);
        setIsPlaying(true);
        showToast(`تم تحديث الفيديو داخل القالب (${nextDuration} ثانية)`);
        return;
      }

      const currentDoc = docRef.current;
      const studioFrame = currentDoc.layers.find((l) => l.id.includes("studio-stage-frame"));
      const newVideoLayer: SvgLayer = {
        id: `layer-video-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        type: "video",
        visible: true,
        locked: false,
        x: studioFrame ? studioFrame.x + 6 : 0,
        y: studioFrame ? studioFrame.y + 6 : 0,
        width: studioFrame ? Math.max(120, studioFrame.width - 12) : currentDoc.width,
        height: studioFrame ? Math.max(120, studioFrame.height - 12) : currentDoc.height,
        rotation: 0,
        opacity: 1,
        fill: "#0F172A",
        stroke: "none",
        strokeWidth: 0,
        borderRadius: studioFrame ? Math.max(0, (studioFrame.borderRadius ?? 24) - 4) : 0,
        videoSrc: objectUrl,
        videoFit: "contain",
        videoMuted: true,
        videoDuration: detectedDuration,
        videoTrimStart: 0,
      };

      setDoc((prev) => ({
        ...prev,
        isVideoTemplate: true,
        durationSec: nextDuration,
        // Mount at bottom of layer stack so SVG text & studio frame stay layered on top,
        // and hide any placeholder studio stage hint text
        layers: [
          newVideoLayer,
          ...prev.layers.map((l) =>
            l.id.includes("studio-stage-hint") ? { ...l, visible: false } : l
          ),
        ],
        updatedAt: Date.now(),
      }));
      setSelectedLayerId(newVideoLayer.id);
      setPlayheadSec(0);
      setIsPlaying(true);
      showToast(`تم عرض الفيديو كاملاً داخل القالب (${nextDuration} ثانية)`);
    };

    const fallbackTimer = setTimeout(() => {
      if (!settled && probe.readyState >= 1) {
        commitVideo(probe.duration);
      }
    }, 3500);

    probe.onloadedmetadata = () => commitVideo(probe.duration);
    probe.onloadeddata = () => commitVideo(probe.duration);

    probe.onerror = () => {
      if (settled) return;
      settled = true;
      cleanupProbe();
      URL.revokeObjectURL(objectUrl);
      showToast("تعذر قراءة ملف الفيديو من الجهاز.");
    };

    probe.src = objectUrl;
    probe.load();
  };

  const handleApplyGeneratedCopy = useCallback(
    (copy: { kicker: string; headline: string; subheadline: string; cta: string }) => {
      pushSnapshot(docRef.current);
      setDoc((prev) => {
        const textLayers = prev.layers.filter((l) => l.type === "text");
        if (textLayers.length === 0) return prev;

        // Map generated fields cleanly by font-size / layer order
        const sortedBySize = [...textLayers].sort(
          (a, b) => (b.fontSize ?? 30) - (a.fontSize ?? 30)
        );
        const headlineId = sortedBySize[0]?.id;
        const subId = sortedBySize[1]?.id;
        const kickerId = sortedBySize[2]?.id;
        const ctaId =
          textLayers.find((l) => l.name.includes("زر") || l.id.includes("cta"))?.id ??
          sortedBySize[3]?.id;

        return {
          ...prev,
          layers: prev.layers.map((l) => {
            if (l.id === headlineId) return { ...l, text: copy.headline };
            if (l.id === subId) return { ...l, text: copy.subheadline };
            if (l.id === kickerId) return { ...l, text: copy.kicker };
            if (l.id === ctaId) return { ...l, text: copy.cta };
            return l;
          }),
          updatedAt: Date.now(),
        };
      });
      showToast("تم تحديث نصوص اللافتة بنجاح");
    },
    [pushSnapshot, showToast]
  );

  const selectedLayer = useMemo(
    () => doc.layers.find((l) => l.id === selectedLayerId) ?? null,
    [doc.layers, selectedLayerId]
  );

  const durationSec = doc.durationSec ?? 5;
  const hasMotion = useMemo(
    () =>
      Boolean(
        doc.isVideoTemplate ||
          doc.layers.some(
            (l) => l.type === "video" || (l.animation && l.animation.type !== "none")
          )
      ),
    [doc.isVideoTemplate, doc.layers]
  );

  // Keep playhead within current document duration
  useEffect(() => {
    setPlayheadSec((prev) => Math.min(prev, durationSec));
  }, [durationSec]);

  // Smooth requestAnimationFrame timeline playback
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      setPlayheadSec((prev) => {
        const next = prev + dt;
        if (next >= durationSec) {
          if (loopPlayback) {
            return next % durationSec;
          }
          setIsPlaying(false);
          return durationSec;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, durationSec, loopPlayback]);

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-slate-100 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept=".svg,image/svg+xml"
        onChange={handleImportFileChange}
        className="hidden"
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,video/mp4,video/quicktime,video/webm"
        onChange={handleImportVideoChange}
        className="hidden"
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImportImageChange}
        className="hidden"
      />

      <TopBar
        onOpenTemplates={() => {
          setTemplatesKind("static");
          setTemplatesOpen(true);
        }}
        onOpenVideoTemplates={() => {
          setTemplatesKind("video");
          setTemplatesOpen(true);
        }}
        onOpenAiModal={() => {
          setAiModalMode("svg");
          setAiModalOpen(true);
        }}
        onImportSvgClick={() => fileInputRef.current?.click()}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Main Responsive Studio Workspace: 3-col on lg+, 2-col on md, stacked + sheet on mobile */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Right Sidebar (RTL Start): Layers Stack & Element Adder (Desktop lg+) */}
        <aside className="hidden lg:block w-[270px] xl:w-[290px] border-l border-slate-200 bg-white shrink-0 overflow-hidden">
          <LayersPanel
            layers={doc.layers}
            selectedLayerId={selectedLayerId}
            onSelectLayer={setSelectedLayerId}
            onToggleVisibility={handleToggleVisibility}
            onToggleLock={handleToggleLock}
            onMoveLayer={handleMoveLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={handleDeleteLayer}
            onRenameLayer={handleRenameLayer}
            onAddLayer={handleAddLayer}
            onImportImageClick={() => triggerImportImage()}
            onImportVideoClick={() => triggerImportVideo()}
          />
        </aside>

        {/* Center Viewport: Canvas Toolbar + Interactive SVG Stage */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
          {/* Compact Workspace Sub-toolbar */}
          <div className="h-11 bg-white border-b border-slate-200 px-3 lg:px-4 flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar">
            {/* Aspect Ratio Selector */}
            <div className="flex items-center gap-1 shrink-0">
              {ASPECT_RATIOS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => handleChangeAspectRatio(preset.key)}
                  title={`${preset.label} (${preset.platformHint})`}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    doc.aspectRatio === preset.key
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* History, Grid & Zoom Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-0.5 border-l border-slate-200 pl-2">
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={handleUndo}
                  title="تراجع (Ctrl+Z)"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={future.length === 0}
                  onClick={handleRedo}
                  title="إعادة (Ctrl+Y)"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => triggerImportImage()}
                title="إضافة صورة من الهاتف أو الجهاز"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 hover:border-brand-300 transition-colors whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-3.5 h-3.5 text-brand-700" />
                <span className="hidden sm:inline">صورة من الهاتف</span>
                <span className="sm:hidden">صورة</span>
              </button>

              <button
                type="button"
                onClick={() => triggerImportVideo()}
                title="استيراد فيديو من الهاتف أو الجهاز"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border border-brand-200 bg-brand-50/70 text-brand-800 hover:bg-brand-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Video className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">فيديو من الهاتف</span>
                <span className="sm:hidden">فيديو</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                title="إظهار شبكة المحاذاة والأمان"
                className={`p-1.5 rounded-md transition-colors ${
                  showGrid
                    ? "bg-brand-50 text-brand-700 border border-brand-200"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Grid3x3 className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-100 rounded-md px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
                  title="تصغير"
                  className="p-1.5 sm:p-1 rounded text-slate-600 hover:bg-white"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  title="إعادة ضبط التكبير"
                  className="px-1 sm:px-1.5 text-[11px] font-mono tabular-nums text-slate-700 hover:text-slate-950"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                  title="تكبير"
                  className="p-1.5 sm:p-1 rounded text-slate-600 hover:bg-white"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  pushSnapshot(docRef.current);
                  const fresh = structuredClone(RAWAJ_TEMPLATES[0]);
                  setIsPlaying(false);
                  setPlayheadSec(fresh.durationSec ?? 5);
                  setDoc(fresh);
                  setSelectedLayerId(fresh.layers[3]?.id ?? null);
                  showToast("تمت استعادة القالب الافتراضي");
                }}
                title="إعادة ضبط المشروع"
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Video Timeline Bar (shown when video template or layer animation is active) */}
          {hasMotion && (
            <div className="h-11 bg-slate-50 border-b border-slate-200 px-3 lg:px-4 flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!isPlaying && playheadSec >= durationSec - 0.05) {
                      setPlayheadSec(0);
                    }
                    setIsPlaying((p) => !p);
                  }}
                  title={isPlaying ? "إيقاف مؤقت" : "تشغيل الفيديو"}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-brand-700 hover:bg-brand-800 text-white transition-colors"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlayheadSec(0);
                    setIsPlaying(true);
                  }}
                  title="إعادة التشغيل من البداية"
                  className="p-1.5 rounded-md text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition-colors"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setLoopPlayback((l) => !l)}
                  title="تكرار تلقائي"
                  className={`p-1.5 rounded-md transition-colors ${
                    loopPlayback
                      ? "bg-brand-100 text-brand-800"
                      : "text-slate-500 hover:bg-slate-200/70"
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="range"
                min={0}
                max={durationSec}
                step={0.05}
                value={playheadSec}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlayheadSec(Number(e.target.value));
                }}
                dir="ltr"
                aria-label="الخط الزمني للفيديو"
                className="flex-1 min-w-[90px] accent-brand-700 cursor-pointer"
              />

              <span className="text-[11px] font-mono tabular-nums text-slate-600 whitespace-nowrap shrink-0">
                {playheadSec.toFixed(1)}s / {durationSec}s
              </span>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="hidden sm:flex items-center gap-0.5 bg-slate-200/70 p-0.5 rounded-md">
                  {[5, 10, 15, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleUpdateDocument({ durationSec: sec }, true)}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded tabular-nums transition-colors whitespace-nowrap ${
                        durationSec === sec
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {sec}ث
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-md px-1.5 py-0.5 text-[11px] text-slate-700 shrink-0">
                  <input
                    type="number"
                    min={2}
                    max={30}
                    step={1}
                    value={durationSec}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      if (!Number.isNaN(parsed)) {
                        handleUpdateDocument(
                          { durationSec: Math.max(2, Math.min(30, Math.round(parsed))) },
                          false
                        );
                      }
                    }}
                    onBlur={commitCurrentSnapshot}
                    aria-label="مدة الفيديو بالثواني (حتى 30 ثانية)"
                    className="w-9 text-center font-mono tabular-nums bg-transparent focus:outline-none"
                  />
                  <span className="text-slate-500">ث</span>
                </label>

                <select
                  value={doc.playbackSpeed ?? 1}
                  onChange={(e) =>
                    handleUpdateDocument({ playbackSpeed: Number(e.target.value) }, true)
                  }
                  dir="ltr"
                  aria-label="سرعة الفيديو"
                  title="سرعة تشغيل وتصدير الفيديو"
                  className="h-7 px-1.5 text-[11px] font-mono font-semibold tabular-nums bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-brand-600 shrink-0 cursor-pointer"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2, 3].map((spd) => (
                    <option key={spd} value={spd}>
                      {spd}x
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <CanvasStage
            doc={doc}
            selectedLayerId={selectedLayerId}
            zoom={zoom}
            fitScale={fitScale}
            showGrid={showGrid}
            motionTimeSec={hasMotion ? playheadSec : undefined}
            playbackSpeed={doc.playbackSpeed ?? 1}
            isPlaying={isPlaying}
            onFitScaleChange={setFitScale}
            onSelectLayer={setSelectedLayerId}
            onUpdateLayer={handleUpdateLayer}
            onCommitSnapshot={commitCurrentSnapshot}
            onDeleteLayer={handleDeleteLayer}
            onDuplicateLayer={handleDuplicateLayer}
          />

          {/* Non-blocking feedback toast */}
          {toastMsg && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 bg-slate-900 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-lg pointer-events-none whitespace-nowrap">
              {toastMsg}
            </div>
          )}
        </main>

        {/* Left Sidebar (RTL End): Layer Properties & Color Studio (Desktop lg+) */}
        <aside className="hidden lg:block w-[300px] xl:w-[320px] border-r border-slate-200 bg-white shrink-0 overflow-hidden">
          <InspectorPanel
            doc={doc}
            selectedLayer={selectedLayer}
            onUpdateDocument={handleUpdateDocument}
            onUpdateLayer={handleUpdateLayer}
            onCommitSnapshot={commitCurrentSnapshot}
            onApplyPalette={handleApplyPalette}
            onOpenAiCopy={() => {
              setAiModalMode("copy");
              setAiModalOpen(true);
            }}
            onReplaceVideo={(layerId) => triggerImportVideo(layerId)}
            onReplaceImage={(layerId) => triggerImportImage(layerId)}
            onDeleteLayer={handleDeleteLayer}
          />
        </aside>

        {/* Tablet (md to <lg) Combined Side Panel & Mobile (<md) Collapsible Bottom Sheet */}
        <div
          className={`lg:hidden border-t md:border-t-0 md:border-r border-slate-200 bg-white flex flex-col md:w-[310px] md:h-full shrink-0 transition-all duration-200 ${
            mobileSheetMode === "collapsed"
              ? "h-11"
              : mobileSheetMode === "expanded"
              ? "h-[60dvh]"
              : "h-[40dvh] min-h-[240px]"
          }`}
        >
          <div className="flex items-center border-b border-slate-200 bg-slate-50 shrink-0">
            <div className="grid grid-cols-2 flex-1">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawer("inspector");
                  if (mobileSheetMode === "collapsed") setMobileSheetMode("compact");
                }}
                className={`h-11 inline-flex items-center justify-center gap-1.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
                  mobileDrawer === "inspector"
                    ? "border-brand-700 text-brand-800 bg-white"
                    : "border-transparent text-slate-600"
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>الخصائص والألوان</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawer("layers");
                  if (mobileSheetMode === "collapsed") setMobileSheetMode("compact");
                }}
                className={`h-11 inline-flex items-center justify-center gap-1.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
                  mobileDrawer === "layers"
                    ? "border-brand-700 text-brand-800 bg-white"
                    : "border-transparent text-slate-600"
                }`}
              >
                <Layers className="w-4 h-4" />
                <span className="tabular-nums">الطبقات ({doc.layers.length})</span>
              </button>
            </div>

            {/* Mobile-only sheet height toggle (hidden on md+ tablet sidebar) */}
            <button
              type="button"
              onClick={() =>
                setMobileSheetMode((m) =>
                  m === "compact" ? "expanded" : m === "expanded" ? "collapsed" : "compact"
                )
              }
              title={
                mobileSheetMode === "collapsed"
                  ? "فتح لوحة التحكم"
                  : mobileSheetMode === "compact"
                  ? "توسيع اللوحة"
                  : "تصغير اللوحة"
              }
              className="md:hidden h-11 px-3 border-r border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0"
            >
              {mobileSheetMode === "collapsed" ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>

          {mobileSheetMode !== "collapsed" && (
            <div className="flex-1 min-h-0 overflow-hidden">
              {mobileDrawer === "inspector" ? (
                <InspectorPanel
                  doc={doc}
                  selectedLayer={selectedLayer}
                  onUpdateDocument={handleUpdateDocument}
                  onUpdateLayer={handleUpdateLayer}
                  onCommitSnapshot={commitCurrentSnapshot}
                  onApplyPalette={handleApplyPalette}
                  onOpenAiCopy={() => {
                    setAiModalMode("copy");
                    setAiModalOpen(true);
                  }}
                  onReplaceVideo={(layerId) => triggerImportVideo(layerId)}
                  onReplaceImage={(layerId) => triggerImportImage(layerId)}
                  onDeleteLayer={handleDeleteLayer}
                />
              ) : (
                <LayersPanel
                  layers={doc.layers}
                  selectedLayerId={selectedLayerId}
                  onSelectLayer={setSelectedLayerId}
                  onToggleVisibility={handleToggleVisibility}
                  onToggleLock={handleToggleLock}
                  onMoveLayer={handleMoveLayer}
                  onDuplicateLayer={handleDuplicateLayer}
                  onDeleteLayer={handleDeleteLayer}
                  onRenameLayer={handleRenameLayer}
                  onAddLayer={handleAddLayer}
                  onImportImageClick={() => triggerImportImage()}
                  onImportVideoClick={() => triggerImportVideo()}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <TemplatesModal
        isOpen={templatesOpen}
        initialKind={templatesKind}
        onClose={() => setTemplatesOpen(false)}
        onSelectTemplate={(tpl) => {
          pushSnapshot(docRef.current);
          setDoc(tpl);
          setSelectedLayerId(tpl.layers[0]?.id ?? null);
          if (tpl.isVideoTemplate) {
            setPlayheadSec(0);
            setIsPlaying(true);
          } else {
            setIsPlaying(false);
            setPlayheadSec(tpl.durationSec ?? 5);
          }
          showToast(`تم تحميل قالب "${tpl.title}"`);
        }}
      />

      <AiGeneratorModal
        isOpen={aiModalOpen}
        initialMode={aiModalMode}
        currentRatio={doc.aspectRatio}
        onClose={() => setAiModalOpen(false)}
        onMountLayeredSvg={(svgString, title) => handleMountSvgContent(svgString, title)}
        onApplyGeneratedCopy={handleApplyGeneratedCopy}
      />

      <ExportModal
        isOpen={exportOpen}
        doc={doc}
        onClose={() => setExportOpen(false)}
        onUpdateDuration={(sec) =>
          handleUpdateDocument(
            { durationSec: Math.max(2, Math.min(30, Math.round(sec))) },
            true
          )
        }
        onUpdateSpeed={(speed) =>
          handleUpdateDocument(
            { playbackSpeed: Math.max(0.25, Math.min(3, speed)) },
            true
          )
        }
      />
    </div>
  );
}
