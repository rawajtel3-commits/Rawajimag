import React from "react";
import { Download, Film, LayoutTemplate, Sparkles, Upload } from "lucide-react";

interface TopBarProps {
  onOpenTemplates: () => void;
  onOpenVideoTemplates: () => void;
  onOpenAiModal: () => void;
  onImportSvgClick: () => void;
  onOpenExport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenTemplates,
  onOpenVideoTemplates,
  onOpenAiModal,
  onImportSvgClick,
  onOpenExport,
}) => {
  return (
    <header className="h-12 sm:h-14 bg-white border-b border-slate-200 px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-5 lg:gap-8 shrink-0 z-30">
      {/* Zone 1: Single-line brand wordmark */}
      <a
        href="#top"
        onClick={(e) => e.preventDefault()}
        className="text-sm sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        style={{ fontFamily: "'Cairo', sans-serif" }}
      >
        رواج استوديو
      </a>

      {/* Zone 2: Concise single-line workspace links */}
      <nav className="flex items-center gap-2 sm:gap-5 lg:gap-7 text-[11px] sm:text-sm font-medium text-slate-600 min-w-0">
        <button
          type="button"
          onClick={onOpenTemplates}
          className="inline-flex items-center gap-1 sm:gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1.5 border-b-2 border-transparent hover:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 rounded-sm"
        >
          <LayoutTemplate className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
          <span>القوالب</span>
        </button>

        <button
          type="button"
          onClick={onOpenVideoTemplates}
          className="inline-flex items-center gap-1 sm:gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1.5 border-b-2 border-transparent hover:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 rounded-sm"
        >
          <Film className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-700" />
          <span className="hidden sm:inline">قوالب فيديو</span>
          <span className="sm:hidden">فيديو</span>
        </button>

        <button
          type="button"
          onClick={onImportSvgClick}
          className="inline-flex items-center gap-1 sm:gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1.5 border-b-2 border-transparent hover:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 rounded-sm"
        >
          <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500" />
          <span className="hidden sm:inline">استيراد SVG</span>
          <span className="sm:hidden">استيراد</span>
        </button>

        <button
          type="button"
          onClick={onOpenAiModal}
          className="inline-flex items-center gap-1 sm:gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 py-1.5 border-b-2 border-transparent hover:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 rounded-sm"
        >
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-700" />
          <span className="hidden sm:inline">توليد ذكي</span>
          <span className="sm:hidden">ذكاء</span>
        </button>
      </nav>

      {/* Zone 3: 1 primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-brand-700 hover:bg-brand-800 active:bg-brand-900 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span className="hidden sm:inline">تصدير التصميم</span>
          <span className="sm:hidden">تصدير</span>
        </button>
      </div>
    </header>
  );
};
