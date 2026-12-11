import { AspectRatioPreset, ColorPalettePreset, FontOption } from "../types/editor";

export const ASPECT_RATIOS: AspectRatioPreset[] = [
  { key: "1:1", label: "1:1 مربع", platformHint: "إنستغرام · إكس", width: 1080, height: 1080 },
  { key: "4:5", label: "4:5 عمودي", platformHint: "بوست إنستغرام", width: 1080, height: 1350 },
  { key: "9:16", label: "9:16 قصة", platformHint: "ستوري · ريلز", width: 1080, height: 1920 },
  { key: "16:9", label: "16:9 عرضي", platformHint: "لينكدإن · يوتيوب", width: 1200, height: 675 },
  { key: "4:1", label: "4:1 شريط", platformHint: "لافتة موقع وتطبيق", width: 1600, height: 400 },
];

export const FONT_OPTIONS: FontOption[] = [
  { value: "Cairo", label: "Cairo — كايرو الهندسي", sample: "رواج التقني" },
  { value: "Tajawal", label: "Tajawal — تجول العصري", sample: "رواج التقني" },
  { value: "IBM Plex Sans Arabic", label: "IBM Plex Arabic — تقني متوازن", sample: "رواج التقني" },
  { value: "Readex Pro", label: "Readex Pro — عناوين عريضة", sample: "رواج التقني" },
  { value: "Plus Jakarta Sans", label: "Plus Jakarta Sans — إنجليزي حديث", sample: "Rawaj Tech" },
  { value: "JetBrains Mono", label: "JetBrains Mono — أرقام وأكواد", sample: "2026.01" },
];

export const BRAND_PALETTES: ColorPalettePreset[] = [
  {
    id: "rawaj-brand",
    name: "رواج التقني — الهوية الأساسية",
    background: "#1B0721",
    surface: "#2F0D3A",
    primary: "#551465",
    accent: "#E2B6F0",
    textPrimary: "#FAF5FF",
    textMuted: "#D8C6E0",
    swatches: ["#1B0721", "#2F0D3A", "#551465", "#E2B6F0", "#FAF5FF", "#D8C6E0"],
  },
  {
    id: "rawaj-editorial",
    name: "تحريري نقي — أبيض ورواج",
    background: "#F8FAFC",
    surface: "#FFFFFF",
    primary: "#551465",
    accent: "#7E22CE",
    textPrimary: "#0F172A",
    textMuted: "#475569",
    swatches: ["#F8FAFC", "#FFFFFF", "#551465", "#7E22CE", "#0F172A", "#475569"],
  },
  {
    id: "rawaj-amber",
    name: "طاقة الإطلاق — فحمي وعنبر",
    background: "#141416",
    surface: "#222226",
    primary: "#F59E0B",
    accent: "#FBBF24",
    textPrimary: "#FAFAFA",
    textMuted: "#A1A1AA",
    swatches: ["#141416", "#222226", "#F59E0B", "#FBBF24", "#FAFAFA", "#A1A1AA"],
  },
  {
    id: "rawaj-lilac",
    name: "نقاء تقني — ليلكي وداكن",
    background: "#FAF4FC",
    surface: "#F3E5F7",
    primary: "#551465",
    accent: "#6B1A7F",
    textPrimary: "#310A3B",
    textMuted: "#551465",
    swatches: ["#FAF4FC", "#F3E5F7", "#551465", "#6B1A7F", "#310A3B", "#FFFFFF"],
  },
  {
    id: "rawaj-crimson",
    name: "عروض وتخفيضات — جريء",
    background: "#1E1B18",
    surface: "#2C2723",
    primary: "#EA580C",
    accent: "#FB923C",
    textPrimary: "#FFF7ED",
    textMuted: "#D6D3D1",
    swatches: ["#1E1B18", "#2C2723", "#EA580C", "#FB923C", "#FFF7ED", "#D6D3D1"],
  },
];

export const QUICK_SWATCHES = [
  "#551465",
  "#6B1A7F",
  "#FAF4FC",
  "#E2B6F0",
  "#0F172A",
  "#1E293B",
  "#FFFFFF",
  "#F8FAFC",
  "#1D4ED8",
  "#D97706",
  "#EA580C",
  "#64748B",
];
