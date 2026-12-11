import React, { useState } from "react";
import { AlertCircle, Layers, Loader2, Sparkles, X } from "lucide-react";
import { ASPECT_RATIOS } from "../data/palettes";
import { AspectRatioKey } from "../types/editor";

interface AiGeneratorModalProps {
  isOpen: boolean;
  initialMode?: "svg" | "copy";
  currentRatio: AspectRatioKey;
  onClose: () => void;
  onMountLayeredSvg: (svgString: string, promptTitle: string) => void;
  onApplyGeneratedCopy: (copy: {
    kicker: string;
    headline: string;
    subheadline: string;
    cta: string;
  }) => void;
}

export const AiGeneratorModal: React.FC<AiGeneratorModalProps> = ({
  isOpen,
  initialMode = "svg",
  currentRatio,
  onClose,
  onMountLayeredSvg,
  onApplyGeneratedCopy,
}) => {
  const [mode, setMode] = useState<"svg" | "copy">(initialMode);
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatioKey>(currentRatio);
  const [audience, setAudience] = useState("أصحاب المتاجر الإلكترونية ورواد الأعمال");
  const [tone, setTone] = useState("احترافية ومقنعة");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setAspectRatio(currentRatio);
      setErrorMsg(null);
    }
  }, [isOpen, initialMode, currentRatio]);

  if (!isOpen) return null;

  const handleGenerateSvg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/ai/layered-svg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          aspectRatio,
          thinkingLevel: "MEDIUM",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "تعذر توليد طبقات SVG.");
        return;
      }
      if (data.svg) {
        onMountLayeredSvg(data.svg, prompt.trim().slice(0, 32));
        onClose();
      }
    } catch {
      setErrorMsg("تعذر الاتصال بالخادم. يرجى المحاولة مجدداً.");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/ai/campaign-copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: prompt.trim(),
          audience,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "تعذر توليد النصوص الإعلانية.");
        return;
      }
      onApplyGeneratedCopy(data);
      onClose();
    } catch {
      setErrorMsg("تعذر الاتصال بالخادم. يرجى المحاولة مجدداً.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-brand-700" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900">التوليد الذكي للحملات</h2>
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
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode("svg");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === "svg"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>توليد طبقات SVG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("copy");
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                mode === "copy"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>اقتراح نصوص إعلانية</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === "svg" ? (
            <form onSubmit={handleGenerateSvg} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  وصف اللافتة أو الرسم المتجهي المطلوب
                </label>
                <textarea
                  rows={3}
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="مثال: لافتة إعلانية حديثة لمنصة تحليلات تجارة إلكترونية بألوان كحلي وزمردي مع أشكال هندسية وعنوان واضح..."
                  className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600 leading-relaxed"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">نسبة الأبعاد</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatioKey)}
                  className="w-full h-10 sm:h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                >
                  {ASPECT_RATIOS.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label} — {r.platformHint}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                يعتمد توليد طبقات SVG عبر Nano Banana 3 على مفتاح API مدفوع في Settings &gt; Secrets، ويتم تفكيك النتيجة تلقائياً إلى طبقات قابلة للتحكم.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 rounded-lg"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>توليد طبقات SVG</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleGenerateCopy} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  موضوع الحملة أو المنتج
                </label>
                <textarea
                  rows={2}
                  required
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="مثال: خصم 30% على باقات إدارة المتاجر في تطبيق رواج التقني..."
                  className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">الجمهور</label>
                  <input
                    type="text"
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    className="w-full h-10 sm:h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">الأسلوب</label>
                  <input
                    type="text"
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full h-10 sm:h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 rounded-lg"
                >
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>توليد وتطبيق النصوص</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
