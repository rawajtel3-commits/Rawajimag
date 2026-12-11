import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Plus,
  Shapes,
  Square,
  Trash2,
  Type,
  Unlock,
  MousePointerClick,
  Video,
} from "lucide-react";
import { LayerType, SvgLayer } from "../types/editor";

interface LayersPanelProps {
  layers: SvgLayer[];
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onMoveLayer: (id: string, direction: "up" | "down") => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onAddLayer: (kind: "text" | "rect" | "circle" | "cta" | "badge-icon") => void;
  onImportImageClick?: () => void;
  onImportVideoClick?: () => void;
}

function getLayerIcon(type: LayerType) {
  switch (type) {
    case "text":
      return <Type className="w-3.5 h-3.5" />;
    case "rect":
      return <Square className="w-3.5 h-3.5" />;
    case "circle":
      return <Circle className="w-3.5 h-3.5" />;
    case "video":
      return <Video className="w-3.5 h-3.5" />;
    case "image":
      return <ImageIcon className="w-3.5 h-3.5" />;
    default:
      return <Shapes className="w-3.5 h-3.5" />;
  }
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  selectedLayerId,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onMoveLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onRenameLayer,
  onAddLayer,
  onImportImageClick,
  onImportVideoClick,
}) => {
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  // Display top-most layer first (reverse of SVG DOM paint order)
  const reversedLayers = [...layers].reverse();

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Add New Layer Quick Toolbar */}
      <div className="p-3 border-b border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-bold text-slate-800">إضافة طبقة جديدة</h2>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onAddLayer("text")}
            title="إضافة طبقة نص"
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-slate-200 hover:border-brand-600 hover:bg-brand-50/60 text-slate-700 hover:text-brand-800 transition-colors"
          >
            <Type className="w-4 h-4" />
            <span className="text-[11px] font-medium whitespace-nowrap">نص</span>
          </button>

          <button
            type="button"
            onClick={() => onAddLayer("rect")}
            title="إضافة مستطيل أو بطاقة"
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-slate-200 hover:border-brand-600 hover:bg-brand-50/60 text-slate-700 hover:text-brand-800 transition-colors"
          >
            <Square className="w-4 h-4" />
            <span className="text-[11px] font-medium whitespace-nowrap">مستطيل</span>
          </button>

          <button
            type="button"
            onClick={() => onAddLayer("circle")}
            title="إضافة دائرة أو شكل بيضاوي"
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-slate-200 hover:border-brand-600 hover:bg-brand-50/60 text-slate-700 hover:text-brand-800 transition-colors"
          >
            <Circle className="w-4 h-4" />
            <span className="text-[11px] font-medium whitespace-nowrap">دائرة</span>
          </button>

          <button
            type="button"
            onClick={() => onAddLayer("cta")}
            title="إضافة زر إجراء جاهز"
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-slate-200 hover:border-brand-600 hover:bg-brand-50/60 text-slate-700 hover:text-brand-800 transition-colors"
          >
            <MousePointerClick className="w-4 h-4" />
            <span className="text-[11px] font-medium whitespace-nowrap">زر</span>
          </button>

          <button
            type="button"
            onClick={() => onAddLayer("badge-icon")}
            title="إضافة عنصر رسومي فيكتور"
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-slate-200 hover:border-brand-600 hover:bg-brand-50/60 text-slate-700 hover:text-brand-800 transition-colors"
          >
            <Shapes className="w-4 h-4" />
            <span className="text-[11px] font-medium whitespace-nowrap">شعار</span>
          </button>

          {onImportImageClick && (
            <button
              type="button"
              onClick={onImportImageClick}
              title="إضافة صورة من الهاتف أو الجهاز"
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-brand-200 bg-brand-50/50 hover:border-brand-600 hover:bg-brand-100/70 text-brand-800 transition-colors"
            >
              <ImageIcon className="w-4 h-4" />
              <span className="text-[11px] font-semibold whitespace-nowrap">صورة</span>
            </button>
          )}

          {onImportVideoClick && (
            <button
              type="button"
              onClick={onImportVideoClick}
              title="استيراد فيديو من الهاتف أو الجهاز"
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border border-brand-200 bg-brand-50/50 hover:border-brand-600 hover:bg-brand-100/70 text-brand-800 transition-colors"
            >
              <Video className="w-4 h-4" />
              <span className="text-[11px] font-semibold whitespace-nowrap">فيديو</span>
            </button>
          )}
        </div>
      </div>

      {/* Layer Stack Header */}
      <div className="px-3 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
        <span className="text-xs font-bold text-slate-800">
          ترتيب الطبقات <span className="text-slate-400 font-normal tabular-nums">({layers.length})</span>
        </span>
        <span className="text-[11px] text-slate-500">الأعلى يظهر أولاً</span>
      </div>

      {/* Layer List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {/* Permanent Protected Watermark Indicator (cannot be hidden or deleted) */}
        <div
          className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-brand-50/70 border border-brand-200/70 text-brand-900 select-none"
          title="توقيع رواج التقني الشفاف المحمي لا يمكن إخفاؤه أو حذفه"
        >
          <Lock className="w-3.5 h-3.5 text-brand-700 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold truncate">توقيع رواج التقني (محمي)</p>
            <p className="text-[10px] text-brand-700/80">ثابت في جميع التصاميم · غير قابل للحذف</p>
          </div>
        </div>

        {reversedLayers.length === 0 ? (
          <div className="text-center py-10 px-4">
            <p className="text-xs text-slate-500 mb-3">لا توجد طبقات في مساحة العمل حالياً.</p>
            <button
              type="button"
              onClick={() => onAddLayer("text")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-brand-700 rounded-lg hover:bg-brand-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>أضف أول طبقة</span>
            </button>
          </div>
        ) : (
          reversedLayers.map((layer, revIdx) => {
            const actualIndex = layers.length - 1 - revIdx;
            const isSelected = layer.id === selectedLayerId;
            const isTop = actualIndex === layers.length - 1;
            const isBottom = actualIndex === 0;

            return (
              <div
                key={layer.id}
                onClick={() => onSelectLayer(layer.id)}
                className={`group rounded-lg border px-2.5 py-2 transition-colors ${
                  isSelected
                    ? "bg-brand-50/80 border-brand-600/70 text-slate-900"
                    : "bg-white border-slate-200/80 hover:border-slate-300 text-slate-700"
                } ${!layer.visible ? "opacity-55" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`p-1 rounded ${
                        isSelected ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {getLayerIcon(layer.type)}
                    </span>

                    {editingNameId === layer.id ? (
                      <input
                        autoFocus
                        value={draftName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => {
                          if (draftName.trim()) {
                            onRenameLayer(layer.id, draftName.trim());
                          }
                          setEditingNameId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            if (draftName.trim()) {
                              onRenameLayer(layer.id, draftName.trim());
                            }
                            setEditingNameId(null);
                          } else if (e.key === "Escape") {
                            setEditingNameId(null);
                          }
                        }}
                        className="w-full text-xs font-medium bg-white border border-brand-600 rounded px-1.5 py-0.5 focus:outline-none"
                      />
                    ) : (
                      <div
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingNameId(layer.id);
                          setDraftName(layer.name);
                        }}
                        className="min-w-0 flex-1"
                        title="انقر مرتين لإعادة التسمية"
                      >
                        <p className="text-xs font-semibold truncate">{layer.name}</p>
                        {layer.type === "text" && layer.text && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {layer.text.replace(/\n/g, " ")}
                          </p>
                        )}
                        {layer.type === "video" && (
                          <p className="text-[11px] text-slate-500 truncate tabular-nums">
                            {layer.videoDuration
                              ? `فيديو · ${layer.videoDuration.toFixed(1)}ث`
                              : "طبقة فيديو"}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quick Visibility & Lock */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(layer.id);
                      }}
                      title={layer.visible ? "إخفاء الطبقة" : "إظهار الطبقة"}
                      className="p-1.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 transition-colors"
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLock(layer.id);
                      }}
                      title={layer.locked ? "إلغاء القفل" : "قفل الطبقة"}
                      className="p-1.5 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 transition-colors"
                    >
                      {layer.locked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Reorder / Duplicate / Delete Controls */}
                <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isTop}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, "up");
                      }}
                      title="رفع للأمام"
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 text-slate-700"
                    >
                      <ArrowUp className="w-3 h-3" />
                      <span>رفع</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBottom}
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveLayer(layer.id, "down");
                      }}
                      title="خفض للخلف"
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-medium rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 text-slate-700"
                    >
                      <ArrowDown className="w-3 h-3" />
                      <span>خفض</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicateLayer(layer.id);
                      }}
                      title="تكرار الطبقة"
                      className="p-1 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-900"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLayer(layer.id);
                      }}
                      title="حذف الطبقة"
                      className="p-1 rounded hover:bg-red-50 text-slate-500 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Background virtual layer indicator at bottom */}
        <button
          type="button"
          onClick={() => onSelectLayer(null)}
          className={`w-full text-right rounded-lg border px-2.5 py-2 transition-colors flex items-center justify-between ${
            selectedLayerId === null
              ? "bg-brand-50/80 border-brand-600/70 text-slate-900"
              : "bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300"
          }`}
        >
          <span className="text-xs font-semibold">خلفية اللوحة الأساسية</span>
          <span className="text-[11px] text-slate-400">الأسفل</span>
        </button>
      </div>
    </div>
  );
};
