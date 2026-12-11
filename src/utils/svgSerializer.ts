import DOMPurify from "dompurify";
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { SvgDocument, SvgLayer, TextAlign } from "../types/editor";
import { computeLayerMotionAtTime } from "./animationMath";
import { getCachedVideoBlob } from "./videoBlobCache";
import {
  drawWatermarkOnCanvas,
  getCachedWatermarkDataUrl,
  getWatermarkRect,
  loadWatermarkImage,
  WATERMARK_CROP,
  WATERMARK_LOGO_URL,
} from "./watermark";

export function sanitizeSvgMarkup(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ["use", "defs", "linearGradient", "radialGradient", "stop", "clipPath", "pattern", "tspan", "image"],
    ADD_ATTR: [
      "viewBox",
      "preserveAspectRatio",
      "xmlns",
      "href",
      "xlink:href",
      "clip-path",
      "fill",
      "stroke",
      "stroke-width",
      "stroke-linecap",
      "stroke-linejoin",
      "stroke-dasharray",
      "opacity",
      "transform",
      "font-family",
      "font-size",
      "font-weight",
      "text-anchor",
      "direction",
      "letter-spacing",
      "rx",
      "ry",
      "x",
      "y",
      "cx",
      "cy",
      "r",
      "width",
      "height",
      "d",
      "x1",
      "y1",
      "x2",
      "y2",
      "offset",
      "stop-color",
      "stop-opacity",
      "gradientUnits",
      "gradientTransform",
      "data-layer-name",
    ],
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function hasArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export function getTextDirection(text: string): "rtl" | "ltr" {
  return hasArabicText(text) ? "rtl" : "ltr";
}

export function getTextAnchor(
  align: TextAlign = "right",
  direction: "rtl" | "ltr" = "rtl"
): "start" | "middle" | "end" {
  if (align === "center") return "middle";
  if (direction === "rtl") {
    // In SVG with direction="rtl", "start" aligns the right edge to x and flows leftward.
    return align === "right" ? "start" : "end";
  }
  return align === "right" ? "end" : "start";
}

export function getTextAnchorX(layer: SvgLayer): number {
  const align = layer.textAlign ?? "right";
  if (align === "center") return layer.x + layer.width / 2;
  if (align === "right") return layer.x + layer.width;
  return layer.x;
}

let measureCanvasCtx: CanvasRenderingContext2D | null = null;

function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!measureCanvasCtx) {
    const canvas = document.createElement("canvas");
    measureCanvasCtx = canvas.getContext("2d");
  }
  return measureCanvasCtx;
}

export function wrapTextLines(layer: SvgLayer): string[] {
  const rawText = layer.text ?? "";
  const paragraphs = rawText.split("\n");
  const maxWidth = Math.max(120, layer.width) * 0.97;
  const ctx = getMeasureCtx();

  if (!ctx) {
    return paragraphs;
  }

  const fontWeight = layer.fontWeight ?? 700;
  const fontSize = layer.fontSize ?? 42;
  const fontFamily = layer.fontFamily ?? "Cairo";
  ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;

  const result: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push(" ");
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = words[0];

    for (let i = 1; i < words.length; i++) {
      const candidate = `${currentLine} ${words[i]}`;
      const width = ctx.measureText(candidate).width;
      if (width <= maxWidth) {
        currentLine = candidate;
      } else {
        result.push(currentLine);
        currentLine = words[i];
      }
    }
    result.push(currentLine);
  }

  return result;
}

function buildGradientDef(id: string, startColor: string, endColor: string, angle: number): string {
  const rad = ((angle - 90) * Math.PI) / 180;
  const x1 = (50 - Math.cos(rad) * 50).toFixed(1);
  const y1 = (50 - Math.sin(rad) * 50).toFixed(1);
  const x2 = (50 + Math.cos(rad) * 50).toFixed(1);
  const y2 = (50 + Math.sin(rad) * 50).toFixed(1);
  return `<linearGradient id="${id}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">
    <stop offset="0%" stop-color="${escapeXml(startColor)}" />
    <stop offset="100%" stop-color="${escapeXml(endColor)}" />
  </linearGradient>`;
}

function serializeLayersSubset(
  doc: SvgDocument,
  layersSubset: SvgLayer[],
  includeBackground: boolean,
  atTimeSec?: number,
  includeWatermark = false
): string {
  const defs: string[] = [];

  if (includeBackground && doc.backgroundGradient?.enabled) {
    defs.push(
      buildGradientDef(
        "bg-gradient",
        doc.backgroundGradient.startColor,
        doc.backgroundGradient.endColor,
        doc.backgroundGradient.angle
      )
    );
  }

  for (const layer of layersSubset) {
    if (layer.gradient?.enabled) {
      defs.push(
        buildGradientDef(
          `grad-${layer.id}`,
          layer.gradient.startColor,
          layer.gradient.endColor,
          layer.gradient.angle
        )
      );
    }
    if (layer.type === "image" && (layer.borderRadius ?? 0) > 0) {
      const clipR = Math.min(layer.borderRadius ?? 0, layer.width / 2, layer.height / 2);
      defs.push(
        `<clipPath id="img-clip-${escapeXml(layer.id)}"><rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${clipR}" /></clipPath>`
      );
    }
  }

  const bgFill = doc.backgroundGradient?.enabled ? "url(#bg-gradient)" : doc.backgroundColor;

  const layersMarkup = layersSubset
    .filter((layer) => layer.visible)
    .map((layer) => {
      const cx = layer.x + layer.width / 2;
      const cy = layer.y + layer.height / 2;
      const motion = computeLayerMotionAtTime(layer, atTimeSec);
      const effectiveOpacity = Number((layer.opacity * motion.opacityMul).toFixed(3));
      const motionTranslate =
        motion.dx !== 0 || motion.dy !== 0
          ? `translate(${motion.dx.toFixed(1)} ${motion.dy.toFixed(1)})`
          : "";
      const motionScale =
        motion.scale !== 1
          ? `translate(${cx} ${cy}) scale(${motion.scale.toFixed(4)}) translate(${-cx} ${-cy})`
          : "";
      const rotateTransform = layer.rotation ? `rotate(${layer.rotation} ${cx} ${cy})` : "";
      const outerTransform = [motionTranslate, motionScale, rotateTransform]
        .filter(Boolean)
        .join(" ");

      const fillVal = layer.gradient?.enabled ? `url(#grad-${layer.id})` : layer.fill;
      const strokeAttr =
        layer.strokeWidth > 0 && layer.stroke !== "none"
          ? `stroke="${escapeXml(layer.stroke)}" stroke-width="${layer.strokeWidth}"`
          : "";

      if (layer.type === "video") {
        // Video frames are composited directly on Canvas during WebM/MP4 export; represent cleanly in SVG fallback
        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" data-layer-type="video" opacity="${effectiveOpacity}"${outerTransform ? ` transform="${outerTransform}"` : ""}>
  <rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${layer.borderRadius ?? 0}" fill="#0F172A" ${strokeAttr} />
</g>`;
      }

      if (layer.type === "image" && layer.imageSrc) {
        const preserve =
          (layer.imageFit ?? "contain") === "cover" ? "xMidYMid slice" : "xMidYMid meet";
        const clipR = Math.min(layer.borderRadius ?? 0, layer.width / 2, layer.height / 2);
        const clipAttr =
          clipR > 0 ? ` clip-path="url(#img-clip-${escapeXml(layer.id)})"` : "";
        const borderRect = strokeAttr
          ? `\n  <rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${clipR}" fill="none" ${strokeAttr} />`
          : "";
        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" data-layer-type="image" opacity="${effectiveOpacity}"${outerTransform ? ` transform="${outerTransform}"` : ""}>
  <image href="${escapeXml(layer.imageSrc)}" x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" preserveAspectRatio="${preserve}"${clipAttr} />${borderRect}
</g>`;
      }

      if (layer.type === "rect") {
        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" opacity="${effectiveOpacity}"${outerTransform ? ` transform="${outerTransform}"` : ""}>
  <rect x="${layer.x}" y="${layer.y}" width="${layer.width}" height="${layer.height}" rx="${layer.borderRadius ?? 0}" fill="${escapeXml(fillVal)}" ${strokeAttr} />
</g>`;
      }

      if (layer.type === "circle") {
        const rx = layer.width / 2;
        const ry = layer.height / 2;
        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" opacity="${effectiveOpacity}"${outerTransform ? ` transform="${outerTransform}"` : ""}>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${escapeXml(fillVal)}" ${strokeAttr} />
</g>`;
      }

      if (layer.type === "path") {
        const vbW = layer.viewBoxSize?.w ?? 100;
        const vbH = layer.viewBoxSize?.h ?? 100;
        const sx = layer.width / vbW;
        const sy = layer.height / vbH;
        const transformParts = [
          outerTransform,
          `translate(${layer.x} ${layer.y})`,
          `scale(${sx.toFixed(4)} ${sy.toFixed(4)})`,
        ]
          .filter(Boolean)
          .join(" ");
        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" opacity="${effectiveOpacity}" transform="${transformParts}">
  <path d="${escapeXml(layer.pathData ?? "")}" fill="${escapeXml(fillVal)}" ${strokeAttr} />
</g>`;
      }

      if (layer.type === "text") {
        const lines = wrapTextLines(layer);
        const fontSize = layer.fontSize ?? 42;
        const lineHeight = layer.lineHeight ?? 1.35;
        const direction = getTextDirection(layer.text ?? "");
        const anchor = getTextAnchor(layer.textAlign, direction);
        const anchorX = getTextAnchorX(layer);
        const tspans = lines
          .map((line, idx) => {
            const dy = idx === 0 ? "0" : `${(fontSize * lineHeight).toFixed(1)}`;
            return `<tspan x="${anchorX}" dy="${dy}">${escapeXml(line || " ")}</tspan>`;
          })
          .join("");

        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" opacity="${effectiveOpacity}"${outerTransform ? ` transform="${outerTransform}"` : ""}>
  <text x="${anchorX}" y="${layer.y + fontSize}" text-anchor="${anchor}" direction="${direction}" font-family="${escapeXml(layer.fontFamily ?? "Cairo")}, sans-serif" font-size="${fontSize}" font-weight="${layer.fontWeight ?? 700}" letter-spacing="${layer.letterSpacing ?? 0}" fill="${escapeXml(fillVal)}" ${strokeAttr}>${tspans}</text>
</g>`;
      }

      if (layer.type === "raw-group") {
        const transformParts = [
          outerTransform,
          layer.x !== 0 || layer.y !== 0 ? `translate(${layer.x} ${layer.y})` : "",
        ]
          .filter(Boolean)
          .join(" ");
        return `<g id="${escapeXml(layer.id)}" data-layer-name="${escapeXml(layer.name)}" opacity="${effectiveOpacity}"${transformParts ? ` transform="${transformParts}"` : ""}${layer.tintColor ? ` fill="${escapeXml(layer.tintColor)}"` : ""}>
  ${layer.rawMarkup ?? ""}
</g>`;
      }

      return "";
    })
    .filter(Boolean)
    .join("\n");

  const backgroundBlock = includeBackground
    ? `\n  <g id="layer-background" data-layer-name="الخلفية">\n    <rect x="0" y="0" width="${doc.width}" height="${doc.height}" fill="${escapeXml(bgFill)}" />\n  </g>`
    : "";

  let watermarkBlock = "";
  if (includeWatermark) {
    const wm = getWatermarkRect(doc);
    const cachedDataUrl = getCachedWatermarkDataUrl();
    const innerImg = cachedDataUrl
      ? `<image href="${cachedDataUrl}" x="${wm.x}" y="${wm.y}" width="${wm.width}" height="${wm.height}" preserveAspectRatio="xMidYMid meet" />`
      : `<svg x="${wm.x}" y="${wm.y}" width="${wm.width}" height="${wm.height}" viewBox="${WATERMARK_CROP.sx} ${WATERMARK_CROP.sy} ${WATERMARK_CROP.sw} ${WATERMARK_CROP.sh}" preserveAspectRatio="xMidYMid meet"><image href="${WATERMARK_LOGO_URL}" x="0" y="0" width="${WATERMARK_CROP.fullW}" height="${WATERMARK_CROP.fullH}" /></svg>`;
    watermarkBlock = `\n  <g id="rawaj-protected-watermark" data-locked="true" data-protected="true" opacity="${wm.opacity}" pointer-events="none">\n    ${innerImg}\n  </g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${doc.width} ${doc.height}" width="${doc.width}" height="${doc.height}">
  <defs>
    ${defs.join("\n    ")}
  </defs>${backgroundBlock}
  ${layersMarkup}${watermarkBlock}
</svg>`;
}

export function serializeDocumentToSvg(doc: SvgDocument, atTimeSec?: number): string {
  return serializeLayersSubset(doc, doc.layers, true, atTimeSec, true);
}

export function parseSvgToLayers(
  rawSvgInput: string,
  fallbackWidth = 1080,
  fallbackHeight = 1080
): {
  width: number;
  height: number;
  backgroundColor: string;
  layers: SvgLayer[];
  sanitizedSvg: string;
} {
  const sanitizedSvg = sanitizeSvgMarkup(rawSvgInput);
  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(sanitizedSvg, "image/svg+xml");
  const svgEl = parsedDoc.querySelector("svg");

  if (!svgEl) {
    throw new Error("ملف SVG غير صالح أو فارغ.");
  }

  let width = fallbackWidth;
  let height = fallbackHeight;
  const vb = svgEl.getAttribute("viewBox");
  if (vb) {
    const parts = vb
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  } else {
    const attrW = parseFloat(svgEl.getAttribute("width") || "");
    const attrH = parseFloat(svgEl.getAttribute("height") || "");
    if (attrW > 0 && attrH > 0) {
      width = attrW;
      height = attrH;
    }
  }

  let backgroundColor = "#FFFFFF";
  const layers: SvgLayer[] = [];
  const children = Array.from(svgEl.children);

  children.forEach((child, index) => {
    const tag = child.tagName.toLowerCase();
    if (tag === "defs" || tag === "style" || tag === "title" || tag === "desc") {
      return;
    }

    const id = child.getAttribute("id") || `imported-layer-${Date.now()}-${index}`;
    if (id === "rawaj-protected-watermark" || child.getAttribute("data-protected") === "true") {
      return;
    }
    const layerName =
      child.getAttribute("data-layer-name") ||
      child.getAttribute("aria-label") ||
      child.getAttribute("id") ||
      `طبقة ${layers.length + 1}`;
    const opacityAttr = parseFloat(child.getAttribute("opacity") || "1");
    const opacity = Number.isFinite(opacityAttr) ? Math.min(1, Math.max(0, opacityAttr)) : 1;

    // Detect full-canvas background rect
    if (
      tag === "rect" &&
      index === 0 &&
      Number(child.getAttribute("width")) >= width * 0.95 &&
      Number(child.getAttribute("height")) >= height * 0.95
    ) {
      const bg = child.getAttribute("fill");
      if (bg && !bg.startsWith("url(")) {
        backgroundColor = bg;
        return;
      }
    }

    if (tag === "text") {
      const textContent = Array.from(child.querySelectorAll("tspan"))
        .map((t) => t.textContent || "")
        .join("\n") || child.textContent || "نص قابل للتعديل";
      const fontSize = parseFloat(child.getAttribute("font-size") || "40") || 40;
      const x = parseFloat(child.getAttribute("x") || "80") || 80;
      const y = parseFloat(child.getAttribute("y") || "120") || 120;
      const anchor = child.getAttribute("text-anchor") || "start";
      const dir = child.getAttribute("direction") || (hasArabicText(textContent) ? "rtl" : "ltr");
      const textAlign: TextAlign =
        anchor === "middle"
          ? "center"
          : dir === "rtl"
          ? anchor === "start"
            ? "right"
            : "left"
          : anchor === "end"
          ? "right"
          : "left";

      layers.push({
        id,
        name: layerName,
        type: "text",
        visible: child.getAttribute("display") !== "none",
        locked: false,
        x: textAlign === "right" ? Math.max(40, x - 480) : textAlign === "center" ? Math.max(40, x - 240) : x,
        y: Math.max(0, y - fontSize),
        width: 480,
        height: fontSize * 1.6,
        rotation: 0,
        opacity,
        fill: child.getAttribute("fill") || "#0F172A",
        stroke: child.getAttribute("stroke") || "none",
        strokeWidth: parseFloat(child.getAttribute("stroke-width") || "0") || 0,
        text: textContent.trim(),
        fontFamily: (child.getAttribute("font-family") || "Cairo").split(",")[0].replace(/['"]/g, ""),
        fontSize,
        fontWeight: parseInt(child.getAttribute("font-weight") || "700", 10) || 700,
        lineHeight: 1.35,
        letterSpacing: parseFloat(child.getAttribute("letter-spacing") || "0") || 0,
        textAlign,
      });
      return;
    }

    if (tag === "rect") {
      const rx = parseFloat(child.getAttribute("x") || "0") || 0;
      const ry = parseFloat(child.getAttribute("y") || "0") || 0;
      const rw = parseFloat(child.getAttribute("width") || "200") || 200;
      const rh = parseFloat(child.getAttribute("height") || "120") || 120;
      layers.push({
        id,
        name: layerName,
        type: "rect",
        visible: child.getAttribute("display") !== "none",
        locked: false,
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        rotation: 0,
        opacity,
        fill: child.getAttribute("fill") || "#551465",
        stroke: child.getAttribute("stroke") || "none",
        strokeWidth: parseFloat(child.getAttribute("stroke-width") || "0") || 0,
        borderRadius: parseFloat(child.getAttribute("rx") || "0") || 0,
      });
      return;
    }

    if (tag === "circle" || tag === "ellipse") {
      const cx = parseFloat(child.getAttribute("cx") || "120") || 120;
      const cy = parseFloat(child.getAttribute("cy") || "120") || 120;
      const rx = parseFloat(child.getAttribute("rx") || child.getAttribute("r") || "60") || 60;
      const ry = parseFloat(child.getAttribute("ry") || child.getAttribute("r") || "60") || 60;
      layers.push({
        id,
        name: layerName,
        type: "circle",
        visible: child.getAttribute("display") !== "none",
        locked: false,
        x: cx - rx,
        y: cy - ry,
        width: rx * 2,
        height: ry * 2,
        rotation: 0,
        opacity,
        fill: child.getAttribute("fill") || "#551465",
        stroke: child.getAttribute("stroke") || "none",
        strokeWidth: parseFloat(child.getAttribute("stroke-width") || "0") || 0,
      });
      return;
    }

    if (tag === "image") {
      const imgHref =
        child.getAttribute("href") ||
        child.getAttribute("xlink:href") ||
        "";
      if (imgHref) {
        const ix = parseFloat(child.getAttribute("x") || "0") || 0;
        const iy = parseFloat(child.getAttribute("y") || "0") || 0;
        const iw = parseFloat(child.getAttribute("width") || String(width * 0.7)) || width * 0.7;
        const ih = parseFloat(child.getAttribute("height") || String(height * 0.7)) || height * 0.7;
        const par = child.getAttribute("preserveAspectRatio") || "";
        layers.push({
          id,
          name: layerName,
          type: "image",
          visible: child.getAttribute("display") !== "none",
          locked: false,
          x: ix,
          y: iy,
          width: iw,
          height: ih,
          rotation: 0,
          opacity,
          fill: "none",
          stroke: "none",
          strokeWidth: 0,
          imageSrc: imgHref,
          imageFit: par.includes("slice") ? "cover" : "contain",
        });
        return;
      }
    }

    // Group <g> or complex vector shapes: check if <g> contains a single dominant <text> or <image> or keep as raw-group
    if (tag === "g") {
      const imageNode = child.querySelector("image");
      if (
        imageNode &&
        (child.getAttribute("data-layer-type") === "image" || child.children.length <= 2) &&
        !child.querySelector("text")
      ) {
        const imgHref =
          imageNode.getAttribute("href") ||
          imageNode.getAttribute("xlink:href") ||
          "";
        if (imgHref) {
          const ix = parseFloat(imageNode.getAttribute("x") || "0") || 0;
          const iy = parseFloat(imageNode.getAttribute("y") || "0") || 0;
          const iw =
            parseFloat(imageNode.getAttribute("width") || String(width * 0.7)) || width * 0.7;
          const ih =
            parseFloat(imageNode.getAttribute("height") || String(height * 0.7)) || height * 0.7;
          const par = imageNode.getAttribute("preserveAspectRatio") || "";
          const borderRectNode = child.querySelector("rect");
          layers.push({
            id,
            name: layerName,
            type: "image",
            visible: child.getAttribute("display") !== "none",
            locked: false,
            x: ix,
            y: iy,
            width: iw,
            height: ih,
            rotation: 0,
            opacity,
            fill: "none",
            stroke: borderRectNode?.getAttribute("stroke") || "none",
            strokeWidth: parseFloat(borderRectNode?.getAttribute("stroke-width") || "0") || 0,
            borderRadius: parseFloat(borderRectNode?.getAttribute("rx") || "0") || 0,
            imageSrc: imgHref,
            imageFit: par.includes("slice") ? "cover" : "contain",
          });
          return;
        }
      }

      const textNode = child.querySelector("text");
      const hasOnlyText = textNode && child.children.length === 1;
      if (hasOnlyText && textNode) {
        const textContent =
          Array.from(textNode.querySelectorAll("tspan"))
            .map((t) => t.textContent || "")
            .join("\n") ||
          textNode.textContent ||
          "نص";
        const fontSize = parseFloat(textNode.getAttribute("font-size") || "38") || 38;
        const x = parseFloat(textNode.getAttribute("x") || "80") || 80;
        const y = parseFloat(textNode.getAttribute("y") || "120") || 120;
        const anchor = textNode.getAttribute("text-anchor") || "start";
        const dir =
          textNode.getAttribute("direction") || (hasArabicText(textContent) ? "rtl" : "ltr");
        const textAlign: TextAlign =
          anchor === "middle"
            ? "center"
            : dir === "rtl"
            ? anchor === "start"
              ? "right"
              : "left"
            : anchor === "end"
            ? "right"
            : "left";

        layers.push({
          id,
          name: layerName,
          type: "text",
          visible: child.getAttribute("display") !== "none",
          locked: false,
          x: textAlign === "right" ? Math.max(40, x - 480) : textAlign === "center" ? Math.max(40, x - 240) : x,
          y: Math.max(0, y - fontSize),
          width: 480,
          height: fontSize * 1.6,
          rotation: 0,
          opacity,
          fill: textNode.getAttribute("fill") || "#0F172A",
          stroke: textNode.getAttribute("stroke") || "none",
          strokeWidth: parseFloat(textNode.getAttribute("stroke-width") || "0") || 0,
          text: textContent.trim(),
          fontFamily: (textNode.getAttribute("font-family") || "Cairo").split(",")[0].replace(/['"]/g, ""),
          fontSize,
          fontWeight: parseInt(textNode.getAttribute("font-weight") || "700", 10) || 700,
          lineHeight: 1.35,
          letterSpacing: 0,
          textAlign,
        });
        return;
      }

      // Mount sanitized inner markup of <g> so user can toggle, reorder, move, and restyle it!
      layers.push({
        id,
        name: layerName,
        type: "raw-group",
        visible: child.getAttribute("display") !== "none",
        locked: false,
        x: 0,
        y: 0,
        width: width,
        height: height,
        rotation: 0,
        opacity,
        fill: child.getAttribute("fill") || "#551465",
        stroke: child.getAttribute("stroke") || "none",
        strokeWidth: 0,
        rawMarkup: child.innerHTML,
      });
      return;
    }

    // Any other SVG primitive (<path>, <polygon>, <line>, etc.) wrapped as raw-group
    layers.push({
      id,
      name: layerName,
      type: "raw-group",
      visible: child.getAttribute("display") !== "none",
      locked: false,
      x: 0,
      y: 0,
      width,
      height,
      rotation: 0,
      opacity,
      fill: child.getAttribute("fill") || "#551465",
      stroke: child.getAttribute("stroke") || "none",
      strokeWidth: 0,
      rawMarkup: child.outerHTML,
    });
  });

  return { width, height, backgroundColor, layers, sanitizedSvg };
}

export function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportSvgToPng(
  svgString: string,
  width: number,
  height: number,
  scale: number,
  filename: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("تعذر تهيئة محرك تصدير الصور."));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("فشل إنشاء ملف PNG."));
          return;
        }
        const pngUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = pngUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(pngUrl);
        resolve();
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("تعذر تحويل SVG إلى صورة PNG."));
    };
    img.src = url;
  });
}

function loadSvgImage(svgString: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("تعذر رسم إطار الفيديو."));
    };
    img.src = url;
  });
}

interface LoadedVideoHandle {
  video: HTMLVideoElement;
  dispose: () => void;
}

function loadVideoElement(src: string): Promise<LoadedVideoHandle> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.style.cssText =
      "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;";
    document.body.appendChild(video);

    let settled = false;
    let kickTimer: ReturnType<typeof setTimeout> | undefined;
    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;

    const dispose = () => {
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {
        // Ignore cleanup errors
      }
      video.remove();
    };

    const cleanupListeners = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("canplay", onReady);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("error", onError);
      if (kickTimer) clearTimeout(kickTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
    };

    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      try {
        video.pause();
      } catch {
        // Ignore
      }
      resolve({ video, dispose });
    };

    const onMetadata = () => {
      if (settled) return;
      if (video.readyState >= 2) {
        onReady();
        return;
      }
      // Mobile browsers sometimes hold off decoding frame 0 until a muted play() kick
      kickTimer = setTimeout(() => {
        if (settled) return;
        video
          .play()
          .then(() => {
            video.pause();
            if (video.readyState >= 2 || video.videoWidth > 0) {
              onReady();
            }
          })
          .catch(() => {
            if (video.videoWidth > 0 && video.readyState >= 1) {
              onReady();
            }
          });
      }, 200);
    };

    const onError = () => {
      if (settled) return;
      settled = true;
      cleanupListeners();
      dispose();
      reject(new Error("تعذر قراءة ملف الفيديو المستورد."));
    };

    timeoutTimer = setTimeout(() => {
      if (settled) return;
      if (video.readyState >= 1 && video.videoWidth > 0) {
        onReady();
      } else {
        onError();
      }
    }, 9000);

    video.addEventListener("loadeddata", onReady);
    video.addEventListener("canplay", onReady);
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("error", onError);
    video.src = src;
    video.load();
  });
}

function seekVideoToTime(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  const wrapped = targetSec >= dur ? targetSec % dur : Math.max(0, targetSec);
  const clamped = Math.min(Math.max(0, wrapped), Math.max(0, dur - 0.02));

  if (Math.abs(video.currentTime - clamped) < 0.025 && video.readyState >= 2) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", finish);
      clearTimeout(timer);
      requestAnimationFrame(() => resolve());
    };
    const timer = setTimeout(finish, 320);
    video.addEventListener("seeked", finish);
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
}

function drawRoundedClipPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawVideoLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  layer: SvgLayer,
  atTimeSec: number,
  outScale: number
) {
  const vw = video.videoWidth || layer.width;
  const vh = video.videoHeight || layer.height;
  if (vw <= 0 || vh <= 0) return;

  const motion = computeLayerMotionAtTime(layer, atTimeSec);
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;

  ctx.save();
  ctx.scale(outScale, outScale);
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * motion.opacityMul));

  if (motion.dx !== 0 || motion.dy !== 0) {
    ctx.translate(motion.dx, motion.dy);
  }
  if (motion.scale !== 1) {
    ctx.translate(cx, cy);
    ctx.scale(motion.scale, motion.scale);
    ctx.translate(-cx, -cy);
  }
  if (layer.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  drawRoundedClipPath(ctx, layer.x, layer.y, layer.width, layer.height, layer.borderRadius ?? 0);
  ctx.clip();

  const fit = layer.videoFit ?? "cover";
  const ratio =
    fit === "contain"
      ? Math.min(layer.width / vw, layer.height / vh)
      : Math.max(layer.width / vw, layer.height / vh);
  const dw = vw * ratio;
  const dh = vh * ratio;
  const dx = layer.x + (layer.width - dw) / 2;
  const dy = layer.y + (layer.height - dh) / 2;

  if (video.readyState >= 2) {
    ctx.drawImage(video, dx, dy, dw, dh);
  }
  ctx.restore();
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function prepareVideoLayers(doc: SvgDocument) {
  const visibleLayers = doc.layers.filter((l) => l.visible);
  const videoLayers = visibleLayers.filter((l) => l.type === "video" && l.videoSrc);
  const videoMap = new Map<string, HTMLVideoElement>();
  const cleanups: Array<() => void> = [];

  const cleanup = () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  try {
    for (const vl of videoLayers) {
      if (!vl.videoSrc) continue;

      // 1. Prefer reusing the live already-decoded DOM video element from the stage
      // (avoids Android hardware decoder exhaustion & second blob: read failures)
      const domEl = document.querySelector(
        `video[data-video-layer-id="${vl.id}"]`
      ) as HTMLVideoElement | null;

      if (domEl && !domEl.error && (domEl.readyState >= 1 || domEl.videoWidth > 0)) {
        const wasPlaying = !domEl.paused;
        const prevTime = domEl.currentTime;
        try {
          domEl.pause();
          if (domEl.readyState < 2) {
            await domEl.play().catch(() => {});
            domEl.pause();
          }
        } catch {
          // Proceed with current state
        }
        videoMap.set(vl.id, domEl);
        cleanups.push(() => {
          try {
            domEl.currentTime = prevTime;
            if (wasPlaying) {
              domEl.play().catch(() => {});
            }
          } catch {
            // Ignore restore errors
          }
        });
        continue;
      }

      // 2. Load via offscreen DOM video element, falling back to cached Blob URL if needed
      try {
        const handle = await loadVideoElement(vl.videoSrc);
        videoMap.set(vl.id, handle.video);
        cleanups.push(handle.dispose);
      } catch (firstErr) {
        const cachedBlob = getCachedVideoBlob(vl.videoSrc);
        if (!cachedBlob) {
          throw firstErr;
        }
        const retryUrl = URL.createObjectURL(cachedBlob);
        try {
          const handle = await loadVideoElement(retryUrl);
          videoMap.set(vl.id, handle.video);
          cleanups.push(() => {
            handle.dispose();
            URL.revokeObjectURL(retryUrl);
          });
        } catch (retryErr) {
          URL.revokeObjectURL(retryUrl);
          throw retryErr;
        }
      }
    }

    return { visibleLayers, videoLayers, videoMap, cleanup };
  } catch (err) {
    cleanup();
    throw err;
  }
}

async function renderDocumentFrameToCanvas(
  doc: SvgDocument,
  ctx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  outScale: number,
  visibleLayers: SvgLayer[],
  videoLayers: SvgLayer[],
  videoMap: Map<string, HTMLVideoElement>,
  t: number,
  watermarkImg: HTMLImageElement | null
) {
  ctx.clearRect(0, 0, outW, outH);

  const docSpeed = Math.max(0.25, Math.min(3, doc.playbackSpeed ?? 1));
  const motionT = t * docSpeed;

  if (videoMap.size === 0) {
    const svgFrame = serializeLayersSubset(doc, visibleLayers, true, motionT, false);
    const img = await loadSvgImage(svgFrame);
    ctx.drawImage(img, 0, 0, outW, outH);
    if (watermarkImg) {
      drawWatermarkOnCanvas(ctx, watermarkImg, doc, outScale);
    }
    return;
  }

  for (const vl of videoLayers) {
    const vEl = videoMap.get(vl.id);
    if (vEl) {
      const layerSpeed = Math.max(0.25, Math.min(3, vl.videoSpeed ?? 1));
      await seekVideoToTime(vEl, motionT * layerSpeed + (vl.videoTrimStart ?? 0));
    }
  }

  let batch: SvgLayer[] = [];
  let bgDrawn = false;

  for (const layer of visibleLayers) {
    if (layer.type === "video" && videoMap.has(layer.id)) {
      if (!bgDrawn || batch.length > 0) {
        const svgBatch = serializeLayersSubset(doc, batch, !bgDrawn, motionT, false);
        const img = await loadSvgImage(svgBatch);
        ctx.drawImage(img, 0, 0, outW, outH);
        bgDrawn = true;
        batch = [];
      }
      const vEl = videoMap.get(layer.id)!;
      drawVideoLayerOnCanvas(ctx, vEl, layer, motionT, outScale);
    } else {
      batch.push(layer);
    }
  }

  if (!bgDrawn || batch.length > 0) {
    const svgBatch = serializeLayersSubset(doc, batch, !bgDrawn, motionT, false);
    const img = await loadSvgImage(svgBatch);
    ctx.drawImage(img, 0, 0, outW, outH);
  }

  if (watermarkImg) {
    drawWatermarkOnCanvas(ctx, watermarkImg, doc, outScale);
  }
}

async function recordCanvasWithMediaRecorder(
  doc: SvgDocument,
  mimeCandidates: string[],
  unsupportedMsg: string,
  onProgress: (pct: number) => void,
  filename: string
): Promise<void> {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined") {
    throw new Error("المتصفح الحالي لا يدعم تصدير الفيديو المباشر.");
  }

  const maxDim = 960;
  const scale = Math.min(maxDim / Math.max(doc.width, doc.height), 1);
  const outW = Math.max(2, Math.round((doc.width * scale) / 2) * 2);
  const outH = Math.max(2, Math.round((doc.height * scale) / 2) * 2);
  const outScale = outW / doc.width;

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("تعذر تهيئة محرك تصدير الفيديو.");
  }

  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  if (!mimeType) {
    throw new Error(unsupportedMsg);
  }

  const { visibleLayers, videoLayers, videoMap, cleanup } = await prepareVideoLayers(doc);
  const watermarkImg = await loadWatermarkImage().catch(() => null);
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  const duration = Math.max(2, Math.min(30, doc.durationSec ?? 5));
  const fps = 24;
  const totalFrames = Math.round(duration * fps);
  const frameIntervalMs = Math.round(1000 / fps);

  recorder.start();

  try {
    for (let i = 0; i <= totalFrames; i++) {
      const t = (i / totalFrames) * duration;
      await renderDocumentFrameToCanvas(
        doc,
        ctx,
        outW,
        outH,
        outScale,
        visibleLayers,
        videoLayers,
        videoMap,
        t,
        watermarkImg
      );
      onProgress(Math.round((i / totalFrames) * 100));
      await new Promise((r) => setTimeout(r, frameIntervalMs));
    }
  } finally {
    recorder.stop();
    cleanup();
  }

  const videoBlob = await stopped;
  downloadBlob(videoBlob, filename);
}

export async function exportAnimatedVideoWebm(
  doc: SvgDocument,
  onProgress: (pct: number) => void,
  filename: string
): Promise<void> {
  return recordCanvasWithMediaRecorder(
    doc,
    ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"],
    "صيغة WebM غير مدعومة في هذا المتصفح.",
    onProgress,
    filename
  );
}

export async function exportAnimatedVideoMp4(
  doc: SvgDocument,
  onProgress: (pct: number) => void,
  filename: string
): Promise<void> {
  if (typeof HTMLCanvasElement === "undefined") {
    throw new Error("المتصفح الحالي لا يدعم تصدير الفيديو المباشر.");
  }

  const maxDim = 960;
  const scale = Math.min(maxDim / Math.max(doc.width, doc.height), 1);
  const outW = Math.max(2, Math.round((doc.width * scale) / 2) * 2);
  const outH = Math.max(2, Math.round((doc.height * scale) / 2) * 2);
  const outScale = outW / doc.width;
  const fps = 24;

  // Prefer hardware-accelerated WebCodecs + mp4-muxer for frame-accurate H.264 MP4
  if (typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined") {
    const codecCandidates = [
      "avc1.4d002a",
      "avc1.42002a",
      "avc1.64002a",
      "avc1.4d001f",
      "avc1.42001f",
      "avc1.42E01E",
    ];

    let supportedConfig: VideoEncoderConfig | null = null;
    for (const codec of codecCandidates) {
      try {
        const candidate: VideoEncoderConfig = {
          codec,
          width: outW,
          height: outH,
          bitrate: 3_500_000,
          framerate: fps,
        };
        const check = await VideoEncoder.isConfigSupported(candidate);
        if (check.supported) {
          supportedConfig = check.config ?? candidate;
          break;
        }
      } catch {
        // Try next profile
      }
    }

    if (supportedConfig) {
      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("تعذر تهيئة محرك تصدير MP4.");
      }

      const { visibleLayers, videoLayers, videoMap, cleanup } = await prepareVideoLayers(doc);
      const watermarkImg = await loadWatermarkImage().catch(() => null);
      const duration = Math.max(2, Math.min(30, doc.durationSec ?? 5));
      const totalFrames = Math.round(duration * fps);

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: "avc",
          width: outW,
          height: outH,
          frameRate: fps,
        },
        fastStart: "in-memory",
      });

      let encoderErr: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          encoderErr = err instanceof Error ? err : new Error(String(err));
        },
      });
      encoder.configure(supportedConfig);

      try {
        for (let i = 0; i < totalFrames; i++) {
          if (encoderErr) throw encoderErr;
          const t = (i / totalFrames) * duration;
          await renderDocumentFrameToCanvas(
            doc,
            ctx,
            outW,
            outH,
            outScale,
            visibleLayers,
            videoLayers,
            videoMap,
            t,
            watermarkImg
          );

          while (encoder.encodeQueueSize > 6) {
            await new Promise((r) => setTimeout(r, 12));
          }

          const timestampUs = Math.round((i * 1_000_000) / fps);
          const durationUs = Math.round(1_000_000 / fps);
          const frame = new VideoFrame(canvas, {
            timestamp: timestampUs,
            duration: durationUs,
          });
          encoder.encode(frame, { keyFrame: i % fps === 0 });
          frame.close();

          onProgress(Math.round(((i + 1) / totalFrames) * 100));
        }

        await encoder.flush();
        if (encoderErr) throw encoderErr;
        muxer.finalize();

        const mp4Blob = new Blob([target.buffer], { type: "video/mp4" });
        downloadBlob(mp4Blob, filename);
        return;
      } finally {
        cleanup();
        if (encoder.state !== "closed") {
          encoder.close();
        }
      }
    }
  }

  // Fallback to native MediaRecorder MP4 (e.g. Safari)
  return recordCanvasWithMediaRecorder(
    doc,
    ["video/mp4;codecs=avc1", "video/mp4;codecs=h264", "video/mp4"],
    "متصفحك الحالي لا يدعم ترميز MP4 مباشرة؛ يمكنك التصدير بصيغة WebM من الخيار المجاور.",
    onProgress,
    filename
  );
}
