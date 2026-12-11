export type AspectRatioKey = "1:1" | "4:5" | "9:16" | "16:9" | "4:1";

export interface AspectRatioPreset {
  key: AspectRatioKey;
  label: string;
  platformHint: string;
  width: number;
  height: number;
}

export type LayerType = "text" | "rect" | "circle" | "path" | "raw-group" | "video" | "image";

export type TextAlign = "right" | "center" | "left";

export type WatermarkCorner = "bottom-left" | "bottom-right" | "top-left" | "top-right";

export type LayerAnimationType =
  | "none"
  | "fade-in"
  | "slide-up"
  | "slide-right"
  | "scale-pop"
  | "float"
  | "pulse";

export interface LayerAnimation {
  type: LayerAnimationType;
  delay: number;
  duration: number;
}

export interface GradientFill {
  enabled: boolean;
  startColor: string;
  endColor: string;
  angle: number;
}

export interface SvgLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  fill: string;
  gradient?: GradientFill;
  stroke: string;
  strokeWidth: number;
  borderRadius?: number;
  // Text-specific properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: TextAlign;
  // Path-specific properties
  pathData?: string;
  viewBoxSize?: { w: number; h: number };
  // Raw sanitized SVG <g> inner markup (for imported or AI-generated layered SVGs)
  rawMarkup?: string;
  // Extracted primary color override for raw-group layers
  tintColor?: string;
  // Image-specific properties (imported photo from phone/device)
  imageSrc?: string;
  imageFit?: "cover" | "contain";
  // Video-specific properties (imported from phone/device)
  videoSrc?: string;
  videoFit?: "cover" | "contain";
  videoMuted?: boolean;
  videoDuration?: number;
  videoTrimStart?: number;
  videoSpeed?: number;
  // Optional motion animation for video templates
  animation?: LayerAnimation;
}

export interface SvgDocument {
  id: string;
  title: string;
  aspectRatio: AspectRatioKey;
  width: number;
  height: number;
  backgroundColor: string;
  backgroundGradient?: GradientFill;
  layers: SvgLayer[];
  updatedAt: number;
  isVideoTemplate?: boolean;
  durationSec?: number;
  playbackSpeed?: number;
  watermarkCorner?: WatermarkCorner;
}

export interface ColorPalettePreset {
  id: string;
  name: string;
  background: string;
  surface: string;
  primary: string;
  accent: string;
  textPrimary: string;
  textMuted: string;
  swatches: string[];
}

export interface FontOption {
  value: string;
  label: string;
  sample: string;
}
