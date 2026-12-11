import React, { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Film,
  Lock,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { BRAND_PALETTES, FONT_OPTIONS, QUICK_SWATCHES } from "../data/palettes";
import {
  ColorPalettePreset,
  LayerAnimationType,
  SvgDocument,
  SvgLayer,
  TextAlign,
  WatermarkCorner,
} from "../types/editor";
import { ANIMATION_OPTIONS } from "../utils/animationMath";

interface InspectorPanelProps {
  doc: SvgDocument;
  selectedLayer: SvgLayer | null;
  onUpdateDocument: (patch: Partial<SvgDocument>, commit?: boolean) => void;
  onUpdateLayer: (id: string, patch: Partial<SvgLayer>, commit?: boolean) => void;
  onCommitSnapshot: () => void;
  onApplyPalette: (palette: ColorPalettePreset) => void;
  onOpenAiCopy: () => void;
  onReplaceVideo?: (layerId: string) => void;
  onReplaceImage?: (layerId: string) => void;
  onDeleteLayer?: (id: string) => void;
}

interface ColorControlProps {
  label: string;
  value: string;
  allowNone?: boolean;
  onChange: (val: string) => void;
  onCommit: () => void;
}

const ColorControl: React.FC<ColorControlProps> = ({
  label,
  value,
  allowNone = false,
  onChange,
  onCommit,
}) => {
  const safeHex = value.startsWith("#") && (value.length === 7 || value.length === 4) ? value : "#551465";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-700">{label}</span>
        {allowNone && (
          <button
            type="button"
            onClick={() => {
              onChange(value === "none" ? "#551465" : "none");
              onCommit();
            }}
            className="text-[11px] font-medium text-brand-700 hover:text-brand-800"
          >
            {value === "none" ? "تفعيل اللون" : "بلا لون"}
          </button>
        )}
      </div>

      {value !== "none" && (
        <>
          <div className="flex items-center gap-2">
            <label className="relative w-9 h-9 rounded-lg border border-slate-200 overflow-hidden shrink-0 cursor-pointer">
              <input
                type="color"
                value={safeHex}
                onChange={(e) => onChange(e.target.value)}
                onBlur={onCommit}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <span
                className="block w-full h-full"
                style={{ backgroundColor: safeHex }}
              />
            </label>
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onCommit}
              dir="ltr"
              className="flex-1 h-9 px-2.5 text-xs font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
            />
          </div>

          <div className="grid grid-cols-6 gap-1.5 pt-0.5">
            {QUICK_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => {
                  onChange(swatch);
                  onCommit();
                }}
                title={swatch}
                className={`h-8 sm:h-6 rounded border transition-transform hover:scale-105 ${
                  value.toUpperCase() === swatch.toUpperCase()
                    ? "border-brand-700 ring-2 ring-brand-600/30"
                    : "border-slate-200"
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  doc,
  selectedLayer,
  onUpdateDocument,
  onUpdateLayer,
  onCommitSnapshot,
  onApplyPalette,
  onOpenAiCopy,
  onReplaceVideo,
  onReplaceImage,
  onDeleteLayer,
}) => {
  const [activeTab, setActiveTab] = useState<"properties" | "palettes">("properties");

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Segmented Inspector Tabs */}
      <div className="p-2.5 border-b border-slate-200">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab("properties")}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === "properties"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>الخصائص</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("palettes")}
            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === "palettes"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>لوحة الألوان</span>
          </button>
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {activeTab === "palettes" ? (
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-bold text-slate-900 mb-1">
                سمات الألوان الجاهزة لحملات رواج
              </h3>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                اختر لوحة ألوان متناسقة لتحديث خلفية اللوحة والنصوص والعناصر تلقائياً.
              </p>
            </div>

            <div className="space-y-2.5">
              {BRAND_PALETTES.map((palette) => (
                <button
                  key={palette.id}
                  type="button"
                  onClick={() => onApplyPalette(palette)}
                  className="w-full text-right p-3 rounded-lg border border-slate-200 hover:border-brand-600 hover:bg-brand-50/30 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{palette.name}</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {palette.swatches.map((color, idx) => (
                      <span
                        key={`${palette.id}-${idx}`}
                        className="h-5 rounded border border-slate-200/80"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : !selectedLayer ? (
          /* Document Background Properties */
          <div className="space-y-5">
            <div className="pb-3 border-b border-slate-100">
              <h3 className="text-xs font-bold text-slate-900">خلفية اللوحة الأساسية</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                اضغط على أي عنصر في اللوحة لتعديل خصائصه أو غيّر خلفية التصميم من هنا.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700 block">عنوان المشروع</label>
              <input
                type="text"
                value={doc.title}
                onChange={(e) => onUpdateDocument({ title: e.target.value }, false)}
                onBlur={onCommitSnapshot}
                className="w-full h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium text-slate-700">تدرج لوني للخلفية</span>
              <button
                type="button"
                onClick={() => {
                  const enabled = !doc.backgroundGradient?.enabled;
                  onUpdateDocument(
                    {
                      backgroundGradient: {
                        enabled,
                        startColor: doc.backgroundGradient?.startColor || doc.backgroundColor,
                        endColor: doc.backgroundGradient?.endColor || "#12263A",
                        angle: doc.backgroundGradient?.angle ?? 135,
                      },
                    },
                    true
                  );
                }}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                  doc.backgroundGradient?.enabled
                    ? "bg-brand-700 text-white border-brand-700"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {doc.backgroundGradient?.enabled ? "مفعّل" : "تفعيل"}
              </button>
            </div>

            {doc.backgroundGradient?.enabled ? (
              <div className="space-y-4 pt-1">
                <ColorControl
                  label="لون البداية"
                  value={doc.backgroundGradient.startColor}
                  onChange={(val) =>
                    onUpdateDocument(
                      {
                        backgroundGradient: {
                          ...doc.backgroundGradient!,
                          startColor: val,
                        },
                      },
                      false
                    )
                  }
                  onCommit={onCommitSnapshot}
                />
                <ColorControl
                  label="لون النهاية"
                  value={doc.backgroundGradient.endColor}
                  onChange={(val) =>
                    onUpdateDocument(
                      {
                        backgroundGradient: {
                          ...doc.backgroundGradient!,
                          endColor: val,
                        },
                      },
                      false
                    )
                  }
                  onCommit={onCommitSnapshot}
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">زاوية التدرج</span>
                    <span className="font-mono tabular-nums text-slate-500">
                      {doc.backgroundGradient.angle}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={doc.backgroundGradient.angle}
                    onChange={(e) =>
                      onUpdateDocument(
                        {
                          backgroundGradient: {
                            ...doc.backgroundGradient!,
                            angle: Number(e.target.value),
                          },
                        },
                        false
                      )
                    }
                    onMouseUp={onCommitSnapshot}
                    onTouchEnd={onCommitSnapshot}
                    className="w-full accent-brand-700"
                  />
                </div>
              </div>
            ) : (
              <ColorControl
                label="لون الخلفية"
                value={doc.backgroundColor}
                onChange={(val) => onUpdateDocument({ backgroundColor: val }, false)}
                onCommit={onCommitSnapshot}
              />
            )}

            {(doc.isVideoTemplate ||
              doc.layers.some(
                (l) => l.type === "video" || (l.animation && l.animation.type !== "none")
              )) && (
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">مدة الفيديو (حتى 30 ثانية)</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {doc.durationSec ?? 5}ث
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={2}
                    max={30}
                    step={1}
                    value={Math.max(2, Math.min(30, doc.durationSec ?? 5))}
                    onChange={(e) =>
                      onUpdateDocument({ durationSec: Number(e.target.value) }, false)
                    }
                    onMouseUp={onCommitSnapshot}
                    onTouchEnd={onCommitSnapshot}
                    className="flex-1 accent-brand-700"
                  />
                  <input
                    type="number"
                    min={2}
                    max={30}
                    step={1}
                    value={Math.max(2, Math.min(30, doc.durationSec ?? 5))}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) {
                        onUpdateDocument(
                          { durationSec: Math.max(2, Math.min(30, Math.round(val))) },
                          false
                        );
                      }
                    }}
                    onBlur={onCommitSnapshot}
                    className="w-14 h-8 px-2 text-center text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[5, 10, 15, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateDocument({ durationSec: sec }, true)}
                      className={`py-1 text-[11px] font-semibold rounded border tabular-nums transition-colors ${
                        (doc.durationSec ?? 5) === sec
                          ? "bg-brand-700 text-white border-brand-700"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {sec}ث
                    </button>
                  ))}
                </div>

                {/* Global Video / Animation Speed */}
                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">سرعة الفيديو والحركة</span>
                    <span className="font-mono tabular-nums text-slate-600" dir="ltr">
                      {(doc.playbackSpeed ?? 1).toFixed(2).replace(/\.00$/, "")}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.25}
                    value={Math.max(0.25, Math.min(3, doc.playbackSpeed ?? 1))}
                    onChange={(e) =>
                      onUpdateDocument({ playbackSpeed: Number(e.target.value) }, false)
                    }
                    onMouseUp={onCommitSnapshot}
                    onTouchEnd={onCommitSnapshot}
                    className="w-full accent-brand-700"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {[0.5, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => onUpdateDocument({ playbackSpeed: spd }, true)}
                        dir="ltr"
                        className={`py-1 text-[11px] font-semibold font-mono rounded border tabular-nums transition-colors ${
                          Math.abs((doc.playbackSpeed ?? 1) - spd) < 0.01
                            ? "bg-brand-700 text-white border-brand-700"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Protected Non-Removable Brand Signature Position */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-brand-700" />
                  <span>موضع التوقيع المحمي</span>
                </span>
                <span className="text-[10px] font-semibold text-brand-700">ثابت لا يُحذف</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: "bottom-left", label: "أسفل اليسار" },
                    { key: "bottom-right", label: "أسفل اليمين" },
                    { key: "top-left", label: "أعلى اليسار" },
                    { key: "top-right", label: "أعلى اليمين" },
                  ] as { key: WatermarkCorner; label: string }[]
                ).map((pos) => (
                  <button
                    key={pos.key}
                    type="button"
                    onClick={() => onUpdateDocument({ watermarkCorner: pos.key }, true)}
                    className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border transition-colors ${
                      (doc.watermarkCorner ?? "bottom-left") === pos.key
                        ? "bg-brand-700 text-white border-brand-700"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onOpenAiCopy}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-brand-800 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>اقتراح نصوص إعلانية بالذكاء</span>
              </button>
            </div>
          </div>
        ) : (
          /* Selected Layer Inspector */
          <div className="space-y-5">
            <div className="pb-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-slate-900 truncate">{selectedLayer.name}</h3>
                <span className="text-[11px] text-slate-500">
                  {selectedLayer.type === "text"
                    ? "طبقة نص قابلة للتحرير"
                    : selectedLayer.type === "video"
                    ? "طبقة فيديو مستوردة"
                    : selectedLayer.type === "image"
                    ? "صورة مستوردة من الهاتف"
                    : selectedLayer.type === "rect"
                    ? "مستطيل / بطاقة"
                    : selectedLayer.type === "circle"
                    ? "دائرة / شكل بيضاوي"
                    : selectedLayer.type === "raw-group"
                    ? "مجموعة رسومية SVG"
                    : "مسار فيكتور"}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {selectedLayer.locked && (
                  <span className="text-[11px] font-semibold text-amber-700">مقفلة</span>
                )}
                {onDeleteLayer && (
                  <button
                    type="button"
                    onClick={() => onDeleteLayer(selectedLayer.id)}
                    title="حذف هذه الطبقة"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-md transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                )}
              </div>
            </div>

            {/* Text Layer Specific Controls */}
            {selectedLayer.type === "text" && (
              <div className="space-y-4 pb-4 border-b border-slate-100">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">المحتوى النصي</label>
                    <button
                      type="button"
                      onClick={onOpenAiCopy}
                      className="text-[11px] font-medium text-brand-700 hover:text-brand-800 inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>توليد نص</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={selectedLayer.text ?? ""}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { text: e.target.value }, false)
                    }
                    onBlur={onCommitSnapshot}
                    dir="auto"
                    className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600 leading-relaxed"
                  />
                </div>

                {/* Font Family */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 block">نوع الخط</label>
                  <select
                    value={selectedLayer.fontFamily ?? "Cairo"}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { fontFamily: e.target.value }, true)
                    }
                    className="w-full h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                  >
                    {FONT_OPTIONS.map((font) => (
                      <option key={font.value} value={font.value}>
                        {font.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Font Size & Weight */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 block">الحجم (px)</label>
                    <input
                      type="number"
                      min={10}
                      max={220}
                      value={selectedLayer.fontSize ?? 42}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { fontSize: Math.max(10, Number(e.target.value) || 12) },
                          false
                        )
                      }
                      onBlur={onCommitSnapshot}
                      dir="ltr"
                      className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 block">السُمك</label>
                    <select
                      value={selectedLayer.fontWeight ?? 700}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { fontWeight: Number(e.target.value) },
                          true
                        )
                      }
                      className="w-full h-9 px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    >
                      <option value={400}>عادي (400)</option>
                      <option value={500}>متوسط (500)</option>
                      <option value={600}>نصف عريض (600)</option>
                      <option value={700}>عريض (700)</option>
                      <option value={800}>ثقيل (800)</option>
                    </select>
                  </div>
                </div>

                {/* Alignment & Line Height */}
                <div className="grid grid-cols-2 gap-2.5 items-end">
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 block">المحاذاة</span>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(
                        [
                          { val: "right", Icon: AlignRight, title: "يمين" },
                          { val: "center", Icon: AlignCenter, title: "وسط" },
                          { val: "left", Icon: AlignLeft, title: "يسار" },
                        ] as { val: TextAlign; Icon: React.FC<{ className?: string }>; title: string }[]
                      ).map(({ val, Icon, title }) => (
                        <button
                          key={val}
                          type="button"
                          title={title}
                          onClick={() =>
                            onUpdateLayer(selectedLayer.id, { textAlign: val }, true)
                          }
                          className={`flex items-center justify-center py-1 rounded ${
                            (selectedLayer.textAlign ?? "right") === val
                              ? "bg-white text-brand-700 shadow-xs"
                              : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">تباعد الأسطر</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {(selectedLayer.lineHeight ?? 1.35).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.9}
                      max={2.2}
                      step={0.05}
                      value={selectedLayer.lineHeight ?? 1.35}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { lineHeight: Number(e.target.value) },
                          false
                        )
                      }
                      onMouseUp={onCommitSnapshot}
                      onTouchEnd={onCommitSnapshot}
                      className="w-full accent-brand-700"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Fill & Gradient Color Controls */}
            {/* Imported Video Layer Controls */}
            {selectedLayer.type === "video" ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 block">
                    ملاءمة الفيديو داخل القالب
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { videoFit: "contain" }, true)
                      }
                      className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                        (selectedLayer.videoFit ?? "cover") === "contain"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      احتواء كامل
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { videoFit: "cover" }, true)
                      }
                      className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                        (selectedLayer.videoFit ?? "cover") === "cover"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      ملء الإطار
                    </button>
                  </div>
                </div>

                {/* Full Video & 30s Template Duration Controls */}
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">مدة العرض بالقالب</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {doc.durationSec ?? 5}ث / أصل {Math.round(selectedLayer.videoDuration ?? 5)}ث
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const fullSec = Math.min(
                          30,
                          Math.max(2, Math.ceil(selectedLayer.videoDuration ?? 30))
                        );
                        const studioFrame = doc.layers.find((l) =>
                          l.id.includes("studio-stage-frame")
                        );
                        onUpdateLayer(
                          selectedLayer.id,
                          {
                            videoTrimStart: 0,
                            videoFit: "contain",
                            x: studioFrame ? studioFrame.x + 6 : 0,
                            y: studioFrame ? studioFrame.y + 6 : 0,
                            width: studioFrame ? Math.max(120, studioFrame.width - 12) : doc.width,
                            height: studioFrame ? Math.max(120, studioFrame.height - 12) : doc.height,
                          },
                          false
                        );
                        onUpdateDocument({ isVideoTemplate: true, durationSec: fullSec }, true);
                      }}
                      className="py-1.5 px-2 text-[11px] font-semibold rounded-md bg-white border border-slate-200 text-slate-800 hover:border-brand-600 hover:text-brand-800 transition-colors whitespace-nowrap"
                    >
                      عرض الفيديو كاملاً
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateLayer(selectedLayer.id, { videoTrimStart: 0 }, false);
                        onUpdateDocument({ isVideoTemplate: true, durationSec: 30 }, true);
                      }}
                      className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap tabular-nums ${
                        (doc.durationSec ?? 5) === 30
                          ? "bg-brand-700 text-white border-brand-700"
                          : "bg-white border-slate-200 text-slate-800 hover:border-brand-600 hover:text-brand-800"
                      }`}
                    >
                      تثبيت 30 ثانية
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5">
                    {selectedLayer.videoMuted ?? true ? (
                      <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-brand-700" />
                    )}
                    <span>صوت الفيديو</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { videoMuted: !(selectedLayer.videoMuted ?? true) },
                        true
                      )
                    }
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                      !(selectedLayer.videoMuted ?? true)
                        ? "bg-brand-700 text-white border-brand-700"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {selectedLayer.videoMuted ?? true ? "صامت" : "مفعّل"}
                  </button>
                </div>

                {/* Per-Layer Video Speed Control */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">سرعة مقطع الفيديو</span>
                    <span className="font-mono tabular-nums text-slate-600" dir="ltr">
                      {(selectedLayer.videoSpeed ?? 1).toFixed(2).replace(/\.00$/, "")}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.25}
                    value={Math.max(0.25, Math.min(3, selectedLayer.videoSpeed ?? 1))}
                    onChange={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { videoSpeed: Number(e.target.value) },
                        false
                      )
                    }
                    onMouseUp={onCommitSnapshot}
                    onTouchEnd={onCommitSnapshot}
                    className="w-full accent-brand-700"
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {[0.5, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() =>
                          onUpdateLayer(selectedLayer.id, { videoSpeed: spd }, true)
                        }
                        dir="ltr"
                        className={`py-1 text-[11px] font-semibold font-mono rounded border tabular-nums transition-colors ${
                          Math.abs((selectedLayer.videoSpeed ?? 1) - spd) < 0.01
                            ? "bg-brand-700 text-white border-brand-700"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                {(selectedLayer.videoDuration ?? 0) > 1.5 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">نقطة بداية المقطع</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {(selectedLayer.videoTrimStart ?? 0).toFixed(1)}ث
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, Number(((selectedLayer.videoDuration ?? 5) - 1).toFixed(1)))}
                      step={0.2}
                      value={selectedLayer.videoTrimStart ?? 0}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { videoTrimStart: Number(e.target.value) },
                          false
                        )
                      }
                      onMouseUp={onCommitSnapshot}
                      onTouchEnd={onCommitSnapshot}
                      className="w-full accent-brand-700"
                    />
                  </div>
                )}

                {onReplaceVideo && (
                  <button
                    type="button"
                    onClick={() => onReplaceVideo(selectedLayer.id)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-brand-800 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>استبدال الفيديو من الهاتف</span>
                  </button>
                )}
              </div>
            ) : selectedLayer.type === "image" ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 block">
                    ملاءمة الصورة داخل الإطار
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { imageFit: "contain" }, true)
                      }
                      className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                        (selectedLayer.imageFit ?? "contain") === "contain"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      احتواء كامل
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { imageFit: "cover" }, true)
                      }
                      className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors ${
                        (selectedLayer.imageFit ?? "contain") === "cover"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      ملء الإطار
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const studioFrame = doc.layers.find((l) =>
                        l.id.includes("studio-stage-frame")
                      );
                      onUpdateLayer(
                        selectedLayer.id,
                        {
                          imageFit: "contain",
                          x: studioFrame ? studioFrame.x + 6 : 0,
                          y: studioFrame ? studioFrame.y + 6 : 0,
                          width: studioFrame
                            ? Math.max(120, studioFrame.width - 12)
                            : doc.width,
                          height: studioFrame
                            ? Math.max(120, studioFrame.height - 12)
                            : doc.height,
                        },
                        true
                      );
                    }}
                    className="py-1.5 px-2 text-[11px] font-semibold rounded-md bg-slate-50 border border-slate-200 text-slate-800 hover:border-brand-600 hover:text-brand-800 transition-colors whitespace-nowrap"
                  >
                    تمديد لكامل القالب
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const size = Math.min(selectedLayer.width, selectedLayer.height);
                      onUpdateLayer(
                        selectedLayer.id,
                        {
                          width: size,
                          height: size,
                          imageFit: "cover",
                          borderRadius: Math.round(size / 2),
                        },
                        true
                      );
                    }}
                    className="py-1.5 px-2 text-[11px] font-semibold rounded-md bg-slate-50 border border-slate-200 text-slate-800 hover:border-brand-600 hover:text-brand-800 transition-colors whitespace-nowrap"
                  >
                    قص دائري
                  </button>
                </div>

                {onReplaceImage && (
                  <button
                    type="button"
                    onClick={() => onReplaceImage(selectedLayer.id)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold text-brand-800 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>استبدال الصورة من الهاتف</span>
                  </button>
                )}
              </div>
            ) : selectedLayer.type === "raw-group" ? (
              <ColorControl
                label="إعادة تلوين المجموعة (Tint)"
                value={selectedLayer.tintColor || selectedLayer.fill || "none"}
                allowNone
                onChange={(val) =>
                  onUpdateLayer(
                    selectedLayer.id,
                    { tintColor: val === "none" ? undefined : val, fill: val },
                    false
                  )
                }
                onCommit={onCommitSnapshot}
              />
            ) : (
              <div className="space-y-4">
                {(selectedLayer.type === "rect" || selectedLayer.type === "circle") && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">تدرج لوني للعنصر</span>
                    <button
                      type="button"
                      onClick={() => {
                        const enabled = !selectedLayer.gradient?.enabled;
                        onUpdateLayer(
                          selectedLayer.id,
                          {
                            gradient: {
                              enabled,
                              startColor: selectedLayer.gradient?.startColor || selectedLayer.fill,
                              endColor: selectedLayer.gradient?.endColor || "#551465",
                              angle: selectedLayer.gradient?.angle ?? 90,
                            },
                          },
                          true
                        );
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                        selectedLayer.gradient?.enabled
                          ? "bg-brand-700 text-white border-brand-700"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {selectedLayer.gradient?.enabled ? "مفعّل" : "تفعيل"}
                    </button>
                  </div>
                )}

                {selectedLayer.gradient?.enabled ? (
                  <div className="space-y-3">
                    <ColorControl
                      label="لون البداية"
                      value={selectedLayer.gradient.startColor}
                      onChange={(val) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { gradient: { ...selectedLayer.gradient!, startColor: val } },
                          false
                        )
                      }
                      onCommit={onCommitSnapshot}
                    />
                    <ColorControl
                      label="لون النهاية"
                      value={selectedLayer.gradient.endColor}
                      onChange={(val) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { gradient: { ...selectedLayer.gradient!, endColor: val } },
                          false
                        )
                      }
                      onCommit={onCommitSnapshot}
                    />
                  </div>
                ) : (
                  <ColorControl
                    label={selectedLayer.type === "text" ? "لون النص" : "لون التعبئة"}
                    value={selectedLayer.fill}
                    allowNone={selectedLayer.type !== "text"}
                    onChange={(val) =>
                      onUpdateLayer(selectedLayer.id, { fill: val }, false)
                    }
                    onCommit={onCommitSnapshot}
                  />
                )}
              </div>
            )}

            {/* Stroke & Border Radius */}
            {selectedLayer.type !== "raw-group" && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <ColorControl
                  label="لون الحدود (Stroke)"
                  value={selectedLayer.stroke}
                  allowNone
                  onChange={(val) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        stroke: val,
                        strokeWidth:
                          val !== "none" && selectedLayer.strokeWidth === 0
                            ? 2
                            : selectedLayer.strokeWidth,
                      },
                      false
                    )
                  }
                  onCommit={onCommitSnapshot}
                />

                {selectedLayer.stroke !== "none" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">سُمك الحدود</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {selectedLayer.strokeWidth}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={selectedLayer.strokeWidth}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { strokeWidth: Number(e.target.value) },
                          false
                        )
                      }
                      onMouseUp={onCommitSnapshot}
                      onTouchEnd={onCommitSnapshot}
                      className="w-full accent-brand-700"
                    />
                  </div>
                )}

                {(selectedLayer.type === "rect" ||
                  selectedLayer.type === "video" ||
                  selectedLayer.type === "image") && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">تدوير الزوايا</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {selectedLayer.borderRadius ?? 0}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={selectedLayer.type === "image" ? 300 : 160}
                      value={selectedLayer.borderRadius ?? 0}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { borderRadius: Number(e.target.value) },
                          false
                        )
                      }
                      onMouseUp={onCommitSnapshot}
                      onTouchEnd={onCommitSnapshot}
                      className="w-full accent-brand-700"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Opacity, Rotation & Coordinates */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">الشفافية</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {Math.round(selectedLayer.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={selectedLayer.opacity}
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      { opacity: Number(e.target.value) },
                      false
                    )
                  }
                  onMouseUp={onCommitSnapshot}
                  onTouchEnd={onCommitSnapshot}
                  className="w-full accent-brand-700"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">الدوران (درجة)</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      value={selectedLayer.rotation}
                      onChange={(e) => {
                        const val = Math.max(-180, Math.min(180, Number(e.target.value) || 0));
                        onUpdateLayer(selectedLayer.id, { rotation: val }, false);
                      }}
                      onBlur={onCommitSnapshot}
                      dir="ltr"
                      className="w-14 h-7 px-1.5 text-xs font-mono tabular-nums text-center bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-brand-600"
                    />
                    <span className="font-mono text-slate-400">°</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={selectedLayer.rotation}
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      { rotation: Number(e.target.value) },
                      false
                    )
                  }
                  onMouseUp={onCommitSnapshot}
                  onTouchEnd={onCommitSnapshot}
                  className="w-full accent-brand-700"
                />
                <div className="grid grid-cols-5 gap-1">
                  {[-45, -15, 0, 15, 45].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { rotation: deg }, true)
                      }
                      className={`py-1 text-[11px] font-mono tabular-nums rounded border transition-colors ${
                        selectedLayer.rotation === deg
                          ? "bg-brand-700 text-white border-brand-700"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {deg > 0 ? `+${deg}°` : `${deg}°`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">المحور X</label>
                  <input
                    type="number"
                    value={selectedLayer.x}
                    onChange={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { x: Number(e.target.value) || 0 },
                        false
                      )
                    }
                    onBlur={onCommitSnapshot}
                    dir="ltr"
                    className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-brand-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">المحور Y</label>
                  <input
                    type="number"
                    value={selectedLayer.y}
                    onChange={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { y: Number(e.target.value) || 0 },
                        false
                      )
                    }
                    onBlur={onCommitSnapshot}
                    dir="ltr"
                    className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-brand-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">العرض W</label>
                  <input
                    type="number"
                    min={10}
                    value={selectedLayer.width}
                    onChange={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { width: Math.max(10, Number(e.target.value) || 10) },
                        false
                      )
                    }
                    onBlur={onCommitSnapshot}
                    dir="ltr"
                    className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-brand-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 block">الارتفاع H</label>
                  <input
                    type="number"
                    min={10}
                    value={selectedLayer.height}
                    onChange={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { height: Math.max(10, Number(e.target.value) || 10) },
                        false
                      )
                    }
                    onBlur={onCommitSnapshot}
                    dir="ltr"
                    className="w-full h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-brand-600"
                  />
                </div>
              </div>
            </div>

            {/* Layer Video Animation Controls */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-brand-700" />
                  <span>تأثير الحركة (فيديو)</span>
                </span>
              </div>

              <select
                value={selectedLayer.animation?.type ?? "none"}
                onChange={(e) => {
                  const nextType = e.target.value as LayerAnimationType;
                  onUpdateLayer(
                    selectedLayer.id,
                    {
                      animation: {
                        type: nextType,
                        delay: selectedLayer.animation?.delay ?? 0,
                        duration:
                          selectedLayer.animation?.duration ??
                          (nextType === "float" || nextType === "pulse" ? 2.2 : 0.7),
                      },
                    },
                    true
                  );
                }}
                className="w-full h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
              >
                {ANIMATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {selectedLayer.animation && selectedLayer.animation.type !== "none" && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">تأخير البدء</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {selectedLayer.animation.delay.toFixed(1)}ث
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(5, Number(((doc.durationSec ?? 5) - 0.5).toFixed(1)))}
                      step={0.1}
                      value={selectedLayer.animation.delay}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          {
                            animation: {
                              ...selectedLayer.animation!,
                              delay: Number(e.target.value),
                            },
                          },
                          false
                        )
                      }
                      onMouseUp={onCommitSnapshot}
                      onTouchEnd={onCommitSnapshot}
                      className="w-full accent-brand-700"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">مدة الحركة</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {selectedLayer.animation.duration.toFixed(1)}ث
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={3.5}
                      step={0.1}
                      value={selectedLayer.animation.duration}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          {
                            animation: {
                              ...selectedLayer.animation!,
                              duration: Number(e.target.value),
                            },
                          },
                          false
                        )
                      }
                      onMouseUp={onCommitSnapshot}
                      onTouchEnd={onCommitSnapshot}
                      className="w-full accent-brand-700"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
