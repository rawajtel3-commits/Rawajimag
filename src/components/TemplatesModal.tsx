import React, { useEffect, useMemo, useState } from "react";
import { Film, LayoutTemplate, Play, X } from "lucide-react";
import { RAWAJ_TEMPLATES } from "../data/templates";
import { RAWAJ_VIDEO_TEMPLATES } from "../data/videoTemplates";
import { AspectRatioKey, SvgDocument } from "../types/editor";
import { serializeDocumentToSvg } from "../utils/svgSerializer";

interface TemplatesModalProps {
  isOpen: boolean;
  initialKind?: "static" | "video";
  onClose: () => void;
  onSelectTemplate: (template: SvgDocument) => void;
}

const FILTER_TABS: { key: "all" | AspectRatioKey; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "1:1", label: "1:1 مربع" },
  { key: "4:5", label: "4:5 عمودي" },
  { key: "9:16", label: "9:16 قصة" },
  { key: "16:9", label: "16:9 عرضي" },
  { key: "4:1", label: "4:1 شريط" },
];

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  isOpen,
  initialKind = "static",
  onClose,
  onSelectTemplate,
}) => {
  const [kind, setKind] = useState<"static" | "video">(initialKind);
  const [ratioFilter, setRatioFilter] = useState<"all" | AspectRatioKey>("all");

  useEffect(() => {
    if (isOpen) {
      setKind(initialKind);
      setRatioFilter("all");
    }
  }, [isOpen, initialKind]);

  const sourceList = kind === "video" ? RAWAJ_VIDEO_TEMPLATES : RAWAJ_TEMPLATES;

  const filteredTemplates = useMemo(() => {
    if (ratioFilter === "all") return sourceList;
    return sourceList.filter((t) => t.aspectRatio === ratioFilter);
  }, [ratioFilter, sourceList]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {kind === "video" ? "قوالب الفيديو المتحركة" : "قوالب الحملات الجاهزة"}{" "}
              <span className="text-slate-400 font-normal text-xs tabular-nums">
                ({sourceList.length})
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {kind === "video"
                ? "قوالب موشن SVG قابلة لتعديل النصوص والحركات والتصدير كفيديو MP4 وWebM مباشرة."
                : "اختر قالباً متعدد الطبقات وخصص نصوصه وألوانه فوراً لتطبيق رواج التقني."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Kind Switch + Aspect Ratio Filter Bar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="inline-flex p-1 bg-slate-200/75 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setKind("static")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                kind === "static"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>قوالب ثابتة ({RAWAJ_TEMPLATES.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setKind("video")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                kind === "video"
                  ? "bg-brand-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>قوالب فيديو ({RAWAJ_VIDEO_TEMPLATES.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRatioFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  ratioFilter === tab.key
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:border-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => {
            const svgPreview = serializeDocumentToSvg(
              tpl,
              tpl.isVideoTemplate ? 2.2 : undefined
            );
            const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgPreview)}`;

            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onSelectTemplate(structuredClone(tpl));
                  onClose();
                }}
                className="group text-right rounded-xl border border-slate-200 hover:border-brand-600 bg-white overflow-hidden transition-all flex flex-col"
              >
                <div className="relative w-full h-48 bg-slate-100 flex items-center justify-center p-3 overflow-hidden">
                  <img
                    src={dataUri}
                    alt={tpl.title}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain shadow-xs rounded-sm group-hover:scale-[1.02] transition-transform"
                  />
                  {tpl.isVideoTemplate && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center justify-center w-8 h-8 rounded-full bg-slate-900/80 text-white shadow-sm group-hover:bg-brand-700 transition-colors">
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </span>
                  )}
                </div>
                <div className="p-3 border-t border-slate-100 w-full">
                  <p className="text-xs font-bold text-slate-900 truncate">{tpl.title}</p>
                  <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                    {tpl.aspectRatio} ·{" "}
                    {tpl.isVideoTemplate
                      ? `فيديو ${tpl.durationSec ?? 5}ث`
                      : `${tpl.width} × ${tpl.height}`}{" "}
                    · {tpl.layers.length} طبقات
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
