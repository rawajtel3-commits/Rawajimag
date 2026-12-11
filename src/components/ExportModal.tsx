import React, { useEffect, useState } from "react";
import { Check, Copy, Download, FileCode2, Film, Image as ImageIcon, X } from "lucide-react";
import { SvgDocument } from "../types/editor";
import {
  downloadTextFile,
  exportAnimatedVideoMp4,
  exportAnimatedVideoWebm,
  exportSvgToPng,
  serializeDocumentToSvg,
} from "../utils/svgSerializer";
import { loadWatermarkImage } from "../utils/watermark";

interface ExportModalProps {
  isOpen: boolean;
  doc: SvgDocument;
  onClose: () => void;
  onUpdateDuration?: (sec: number) => void;
  onUpdateSpeed?: (speed: number) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  doc,
  onClose,
  onUpdateDuration,
  onUpdateSpeed,
}) => {
  const [pngScale, setPngScale] = useState<1 | 2>(2);
  const [videoFormat, setVideoFormat] = useState<"mp4" | "webm">("mp4");
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [copiedSvg, setCopiedSvg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadWatermarkImage().catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const safeSlug = doc.title.trim().replace(/\s+/g, "-") || "rawaj-banner";
  const durationSec = Math.max(2, Math.min(30, doc.durationSec ?? 5));
  const playbackSpeed = Math.max(0.25, Math.min(3, doc.playbackSpeed ?? 1));
  const hasAnimatedLayers = Boolean(
    doc.isVideoTemplate ||
      doc.layers.some(
        (l) => l.type === "video" || (l.animation && l.animation.type !== "none")
      )
  );

  const handleDownloadSvg = async () => {
    await loadWatermarkImage().catch(() => {});
    const svgString = serializeDocumentToSvg(doc);
    downloadTextFile(svgString, `${safeSlug}.svg`, "image/svg+xml;charset=utf-8");
  };

  const handleCopySvg = async () => {
    try {
      await loadWatermarkImage().catch(() => {});
      const svgString = serializeDocumentToSvg(doc);
      await navigator.clipboard.writeText(svgString);
      setCopiedSvg(true);
      setTimeout(() => setCopiedSvg(false), 2000);
    } catch {
      setErrorMsg("تعذر نسخ كود SVG إلى الحافظة.");
    }
  };

  const handleDownloadPng = async () => {
    setExportingPng(true);
    setErrorMsg(null);
    try {
      await loadWatermarkImage().catch(() => {});
      const svgString = serializeDocumentToSvg(doc);
      await exportSvgToPng(svgString, doc.width, doc.height, pngScale, `${safeSlug}.png`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير صورة PNG.");
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadVideo = async () => {
    setExportingVideo(true);
    setVideoProgress(0);
    setErrorMsg(null);
    try {
      if (videoFormat === "mp4") {
        await exportAnimatedVideoMp4(doc, setVideoProgress, `${safeSlug}.mp4`);
      } else {
        await exportAnimatedVideoWebm(doc, setVideoProgress, `${safeSlug}.webm`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير الفيديو.");
    } finally {
      setExportingVideo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">تصدير التصميم</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {doc.width} × {doc.height} بكسل · {doc.layers.filter((l) => l.visible).length} طبقات ظاهرة
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Animated Video Export (MP4 / WebM) */}
          <div className="p-4 rounded-xl border border-brand-200 bg-brand-50/40 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-brand-700 text-white shrink-0">
                  <Film className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">تصدير فيديو (MP4 / WebM)</h3>
                  <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                    {hasAnimatedLayers
                      ? `متوافق مع الهاتف ومنصات التواصل · المدة ${durationSec} ثوانٍ.`
                      : `يمكنك إضافة حركات أو فيديو ثم التنزيل بصيغة MP4 (${durationSec}ث).`}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">صيغة الفيديو</span>
              <div className="flex items-center gap-1 p-1 bg-white border border-brand-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setVideoFormat("mp4")}
                  className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                    videoFormat === "mp4"
                      ? "bg-brand-700 text-white font-bold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  MP4
                </button>
                <button
                  type="button"
                  onClick={() => setVideoFormat("webm")}
                  className={`px-2.5 py-1 text-xs font-mono rounded transition-colors ${
                    videoFormat === "webm"
                      ? "bg-brand-700 text-white font-bold"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  WebM
                </button>
              </div>
            </div>

            {onUpdateDuration && (
              <div className="space-y-2 pt-1 border-t border-brand-200/60">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    مدة التصدير (حتى 30 ثانية)
                  </span>
                  <div className="flex items-center gap-1">
                    {[5, 15, 30].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={exportingVideo}
                        onClick={() => onUpdateDuration(sec)}
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded tabular-nums border transition-colors whitespace-nowrap ${
                          durationSec === sec
                            ? "bg-brand-700 text-white border-brand-700"
                            : "bg-white text-slate-700 border-brand-200/80 hover:bg-brand-50"
                        }`}
                      >
                        {sec}ث
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={2}
                    max={30}
                    step={1}
                    disabled={exportingVideo}
                    value={durationSec}
                    onChange={(e) => onUpdateDuration(Number(e.target.value))}
                    aria-label="مدة تصدير الفيديو بالثواني"
                    className="flex-1 accent-brand-700 cursor-pointer"
                  />
                  <label className="inline-flex items-center gap-1 bg-white border border-brand-200/80 rounded-lg px-2 py-1 text-xs text-slate-800 shrink-0">
                    <input
                      type="number"
                      min={2}
                      max={30}
                      step={1}
                      disabled={exportingVideo}
                      value={durationSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) {
                          onUpdateDuration(Math.max(2, Math.min(30, Math.round(val))));
                        }
                      }}
                      className="w-9 text-center font-mono tabular-nums bg-transparent focus:outline-none"
                    />
                    <span className="text-[11px] text-slate-500">ث</span>
                  </label>
                </div>
              </div>
            )}

            {onUpdateSpeed && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-brand-200/60">
                <span className="text-xs font-medium text-slate-700">سرعة الفيديو</span>
                <div className="flex items-center gap-1">
                  {[0.5, 1, 1.5, 2].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      disabled={exportingVideo}
                      onClick={() => onUpdateSpeed(spd)}
                      dir="ltr"
                      className={`px-2 py-0.5 text-[11px] font-semibold font-mono rounded tabular-nums border transition-colors whitespace-nowrap ${
                        Math.abs(playbackSpeed - spd) < 0.01
                          ? "bg-brand-700 text-white border-brand-700"
                          : "bg-white text-slate-700 border-brand-200/80 hover:bg-brand-50"
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {exportingVideo && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-brand-800 tabular-nums">
                  <span>جارٍ ترميز الفيديو بصيغة {videoFormat.toUpperCase()}...</span>
                  <span>{videoProgress}%</span>
                </div>
                <div className="h-2 w-full bg-brand-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-700 transition-all duration-150"
                    style={{ width: `${videoProgress}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={exportingVideo}
              onClick={handleDownloadVideo}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-60 rounded-lg transition-colors tabular-nums"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportingVideo
                  ? `جارٍ التصدير (${videoProgress}%)...`
                  : `تنزيل فيديو ${videoFormat.toUpperCase()} (${durationSec} ثوانٍ)`}
              </span>
            </button>
          </div>

          {/* SVG Vector Export */}
          <div className="p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-brand-50 text-brand-700">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">ملف SVG متجهي بطبقات</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    يحفظ جميع الطبقات والنصوص قابلة للتعديل في أي محرر رسومات.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل SVG</span>
              </button>
              <button
                type="button"
                onClick={handleCopySvg}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                {copiedSvg ? (
                  <>
                    <Check className="w-4 h-4 text-brand-700" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>نسخ الكود</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* PNG Raster Export */}
          <div className="p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900">صورة PNG للنشر المباشر</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    جاهزة للرفع الفوري على منصات التواصل الاجتماعي.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">دقة التصدير</span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPngScale(1)}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded ${
                    pngScale === 1 ? "bg-white text-slate-900 shadow-xs font-bold" : "text-slate-600"
                  }`}
                >
                  1x
                </button>
                <button
                  type="button"
                  onClick={() => setPngScale(2)}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded ${
                    pngScale === 2 ? "bg-white text-slate-900 shadow-xs font-bold" : "text-slate-600"
                  }`}
                >
                  2x HD
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={exportingPng}
              onClick={handleDownloadPng}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportingPng
                  ? "جارٍ التجهيز..."
                  : `تنزيل PNG (${doc.width * pngScale} × ${doc.height * pngScale})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
