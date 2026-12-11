import React, { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Edit3, Maximize2, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { SvgDocument, SvgLayer } from "../types/editor";
import { computeLayerMotionAtTime } from "../utils/animationMath";
import {
  getTextAnchor,
  getTextAnchorX,
  getTextDirection,
  sanitizeSvgMarkup,
  wrapTextLines,
} from "../utils/svgSerializer";
import { getWatermarkRect, WATERMARK_CROP, WATERMARK_LOGO_URL } from "../utils/watermark";

interface CanvasStageProps {
  doc: SvgDocument;
  selectedLayerId: string | null;
  zoom: number;
  fitScale: number;
  showGrid: boolean;
  motionTimeSec?: number;
  playbackSpeed?: number;
  isPlaying?: boolean;
  onFitScaleChange: (scale: number) => void;
  onSelectLayer: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<SvgLayer>, commitHistory?: boolean) => void;
  onCommitSnapshot: () => void;
  onDeleteLayer?: (id: string) => void;
  onDuplicateLayer?: (id: string) => void;
}

interface DragState {
  layerId: string;
  mode: "move" | "resize" | "rotate";
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  centerX: number;
  centerY: number;
  origRotation: number;
  moved: boolean;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  doc,
  selectedLayerId,
  zoom,
  fitScale,
  showGrid,
  motionTimeSec,
  playbackSpeed = 1,
  isPlaying = false,
  onFitScaleChange,
  onSelectLayer,
  onUpdateLayer,
  onCommitSnapshot,
  onDeleteLayer,
  onDuplicateLayer,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);

  // Sync imported <video> layers with studio timeline playhead, speed & play/pause state
  useEffect(() => {
    const t = motionTimeSec ?? 0;
    const docSpeed = Math.max(0.25, Math.min(3, playbackSpeed));
    doc.layers.forEach((layer) => {
      if (layer.type !== "video" || !layer.visible) return;
      const videoEl = videoRefs.current[layer.id];
      if (!videoEl) return;

      const trimStart = layer.videoTrimStart ?? 0;
      const layerSpeed = Math.max(0.25, Math.min(3, layer.videoSpeed ?? 1));
      const effectiveRate = Math.max(0.25, Math.min(4, docSpeed * layerSpeed));
      const dur =
        Number.isFinite(videoEl.duration) && videoEl.duration > 0
          ? videoEl.duration
          : layer.videoDuration ?? 5;
      const target = dur > 0 ? (t * effectiveRate + trimStart) % dur : 0;

      videoEl.muted = layer.videoMuted ?? true;
      if (Math.abs(videoEl.playbackRate - effectiveRate) > 0.01) {
        try {
          videoEl.playbackRate = effectiveRate;
        } catch {
          // Ignore unsupported playbackRate
        }
      }

      if (isPlaying) {
        if (Math.abs(videoEl.currentTime - target) > 0.5) {
          try {
            videoEl.currentTime = target;
          } catch {
            // Ignore seek before metadata ready
          }
        }
        if (videoEl.paused) {
          videoEl.play().catch(() => {});
        }
      } else {
        if (!videoEl.paused) {
          videoEl.pause();
        }
        if (Math.abs(videoEl.currentTime - target) > 0.04) {
          try {
            videoEl.currentTime = target;
          } catch {
            // Ignore seek before metadata ready
          }
        }
      }
    });
  }, [doc.layers, motionTimeSec, playbackSpeed, isPlaying]);

  // Measure container to compute auto-fit scale
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateFit = () => {
      const padding = window.innerWidth < 768 ? 20 : 64;
      const availW = Math.max(160, el.clientWidth - padding);
      const availH = Math.max(160, el.clientHeight - padding);
      const ratio = Math.min(availW / doc.width, availH / doc.height, 1);
      onFitScaleChange(Math.max(0.1, ratio));
    };

    updateFit();
    const observer = new ResizeObserver(updateFit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [doc.width, doc.height, onFitScaleChange]);

  const effectiveScale = fitScale * zoom;
  const displayWidth = Math.round(doc.width * effectiveScale);
  const displayHeight = Math.round(doc.height * effectiveScale);

  // Pointer drag / resize handling
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const svgEl = svgRef.current;
      if (!svgEl) return;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const scaleX = doc.width / rect.width;
      const scaleY = doc.height / rect.height;
      const dx = (e.clientX - dragState.startClientX) * scaleX;
      const dy = (e.clientY - dragState.startClientY) * scaleY;

      if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
        dragState.moved = true;
      }

      if (dragState.mode === "move") {
        onUpdateLayer(
          dragState.layerId,
          {
            x: Math.round(dragState.origX + dx),
            y: Math.round(dragState.origY + dy),
          },
          false
        );
      } else if (dragState.mode === "resize") {
        onUpdateLayer(
          dragState.layerId,
          {
            width: Math.max(24, Math.round(dragState.origW + dx)),
            height: Math.max(24, Math.round(dragState.origH + dy)),
          },
          false
        );
      } else if (dragState.mode === "rotate") {
        const px = (e.clientX - rect.left) * scaleX;
        const py = (e.clientY - rect.top) * scaleY;
        let angle =
          Math.round(
            (Math.atan2(py - dragState.centerY, px - dragState.centerX) * 180) / Math.PI + 90
          );
        while (angle > 180) angle -= 360;
        while (angle < -180) angle += 360;

        // Gentle snap near cardinal/45deg angles unless Alt is held
        if (!e.altKey) {
          const snapTargets = [-180, -135, -90, -45, 0, 45, 90, 135, 180];
          const snapped = snapTargets.find((t) => Math.abs(angle - t) <= 3);
          if (snapped !== undefined) {
            angle = snapped === -180 ? 180 : snapped;
          }
        }
        dragState.moved = true;
        onUpdateLayer(dragState.layerId, { rotation: angle }, false);
      }
    };

    const handlePointerUp = () => {
      if (dragState.moved) {
        onCommitSnapshot();
      }
      setDragState(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dragState, doc.width, doc.height, onUpdateLayer, onCommitSnapshot]);

  const selectedLayer = useMemo(
    () => doc.layers.find((l) => l.id === selectedLayerId) ?? null,
    [doc.layers, selectedLayerId]
  );

  const inlineEditLayer = useMemo(
    () => doc.layers.find((l) => l.id === inlineEditId && l.type === "text") ?? null,
    [doc.layers, inlineEditId]
  );

  const startDrag = (
    e: React.PointerEvent,
    layer: SvgLayer,
    mode: "move" | "resize" | "rotate"
  ) => {
    e.stopPropagation();
    if (inlineEditId && inlineEditId !== layer.id) {
      setInlineEditId(null);
    }
    onSelectLayer(layer.id);
    if (layer.locked) return;

    setDragState({
      layerId: layer.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: layer.x,
      origY: layer.y,
      origW: layer.width,
      origH: layer.height,
      centerX: layer.x + layer.width / 2,
      centerY: layer.y + layer.height / 2,
      origRotation: layer.rotation ?? 0,
      moved: false,
    });
  };

  const renderGradientCoords = (angle: number) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    return {
      x1: `${(50 - Math.cos(rad) * 50).toFixed(1)}%`,
      y1: `${(50 - Math.sin(rad) * 50).toFixed(1)}%`,
      x2: `${(50 + Math.cos(rad) * 50).toFixed(1)}%`,
      y2: `${(50 + Math.sin(rad) * 50).toFixed(1)}%`,
    };
  };

  const bgGradCoords = doc.backgroundGradient?.enabled
    ? renderGradientCoords(doc.backgroundGradient.angle)
    : null;

  return (
    <div
      ref={containerRef}
      onClick={() => {
        onSelectLayer(null);
        setInlineEditId(null);
      }}
      className="flex-1 h-full overflow-auto studio-grid-bg flex items-center justify-center p-2.5 sm:p-4 lg:p-8 relative select-none"
    >
      <div
        className="relative shadow-lg border border-slate-300/80 bg-white transition-shadow"
        style={{
          width: `${displayWidth}px`,
          height: `${displayHeight}px`,
          flexShrink: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${doc.width} ${doc.height}`}
          width="100%"
          height="100%"
          className="block w-full h-full touch-none"
          onClick={() => {
            onSelectLayer(null);
            setInlineEditId(null);
          }}
        >
          <defs>
            {doc.backgroundGradient?.enabled && bgGradCoords && (
              <linearGradient
                id="canvas-bg-grad"
                x1={bgGradCoords.x1}
                y1={bgGradCoords.y1}
                x2={bgGradCoords.x2}
                y2={bgGradCoords.y2}
              >
                <stop offset="0%" stopColor={doc.backgroundGradient.startColor} />
                <stop offset="100%" stopColor={doc.backgroundGradient.endColor} />
              </linearGradient>
            )}
            {doc.layers.map((layer) => {
              const items: React.ReactNode[] = [];
              if (layer.gradient?.enabled) {
                const coords = renderGradientCoords(layer.gradient.angle);
                items.push(
                  <linearGradient
                    key={`grad-${layer.id}`}
                    id={`canvas-grad-${layer.id}`}
                    x1={coords.x1}
                    y1={coords.y1}
                    x2={coords.x2}
                    y2={coords.y2}
                  >
                    <stop offset="0%" stopColor={layer.gradient.startColor} />
                    <stop offset="100%" stopColor={layer.gradient.endColor} />
                  </linearGradient>
                );
              }
              if (layer.type === "image" && (layer.borderRadius ?? 0) > 0) {
                const clipR = Math.min(
                  layer.borderRadius ?? 0,
                  layer.width / 2,
                  layer.height / 2
                );
                items.push(
                  <clipPath key={`img-clip-${layer.id}`} id={`canvas-img-clip-${layer.id}`}>
                    <rect
                      x={layer.x}
                      y={layer.y}
                      width={layer.width}
                      height={layer.height}
                      rx={clipR}
                    />
                  </clipPath>
                );
              }
              return items;
            })}
          </defs>

          {/* Background Layer */}
          <rect
            x={0}
            y={0}
            width={doc.width}
            height={doc.height}
            fill={doc.backgroundGradient?.enabled ? "url(#canvas-bg-grad)" : doc.backgroundColor}
          />

          {/* Editable <g> Layers */}
          {doc.layers.map((layer) => {
            if (!layer.visible) return null;

            const cx = layer.x + layer.width / 2;
            const cy = layer.y + layer.height / 2;
            const isDraggingThis = dragState?.layerId === layer.id;
            const effectiveMotionTime =
              motionTimeSec !== undefined
                ? motionTimeSec * Math.max(0.25, Math.min(3, playbackSpeed))
                : undefined;
            const motion = isDraggingThis
              ? { opacityMul: 1, dx: 0, dy: 0, scale: 1 }
              : computeLayerMotionAtTime(layer, effectiveMotionTime);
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
            const combinedTransform =
              [motionTranslate, motionScale, rotateTransform].filter(Boolean).join(" ") ||
              undefined;
            const fillVal = layer.gradient?.enabled
              ? `url(#canvas-grad-${layer.id})`
              : layer.fill;
            const strokeVal = layer.strokeWidth > 0 && layer.stroke !== "none" ? layer.stroke : undefined;
            const strokeW = strokeVal ? layer.strokeWidth : 0;

            return (
              <g
                key={layer.id}
                id={layer.id}
                data-layer-name={layer.name}
                opacity={effectiveOpacity}
                transform={combinedTransform}
                onPointerDown={(e) => startDrag(e, layer, "move")}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (layer.type === "text" && !layer.locked) {
                    setInlineEditId(layer.id);
                    onSelectLayer(layer.id);
                  }
                }}
                style={{
                  cursor: layer.locked ? "default" : "move",
                }}
              >
                {layer.type === "video" && layer.videoSrc && (
                  <>
                    <foreignObject
                      x={layer.x}
                      y={layer.y}
                      width={layer.width}
                      height={layer.height}
                    >
                      <div
                        style={{
                          width: "100%",
                          height: "100%",
                          overflow: "hidden",
                          borderRadius: `${layer.borderRadius ?? 0}px`,
                          backgroundColor:
                            layer.videoFit === "contain" ? "transparent" : "#0F172A",
                        }}
                      >
                        <video
                          ref={(el) => {
                            videoRefs.current[layer.id] = el;
                          }}
                          data-video-layer-id={layer.id}
                          src={layer.videoSrc}
                          playsInline
                          muted={layer.videoMuted ?? true}
                          loop
                          preload="auto"
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: layer.videoFit ?? "cover",
                            display: "block",
                            pointerEvents: "none",
                          }}
                        />
                      </div>
                    </foreignObject>
                    {strokeVal && strokeW > 0 && (
                      <rect
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={layer.height}
                        rx={layer.borderRadius ?? 0}
                        fill="none"
                        stroke={strokeVal}
                        strokeWidth={strokeW}
                        pointerEvents="none"
                      />
                    )}
                    <rect
                      x={layer.x}
                      y={layer.y}
                      width={layer.width}
                      height={layer.height}
                      fill="transparent"
                    />
                  </>
                )}

                {layer.type === "image" && layer.imageSrc && (() => {
                  const clipR = Math.min(
                    layer.borderRadius ?? 0,
                    layer.width / 2,
                    layer.height / 2
                  );
                  return (
                    <>
                      <image
                        href={layer.imageSrc}
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={layer.height}
                        preserveAspectRatio={
                          (layer.imageFit ?? "contain") === "cover"
                            ? "xMidYMid slice"
                            : "xMidYMid meet"
                        }
                        clipPath={
                          clipR > 0 ? `url(#canvas-img-clip-${layer.id})` : undefined
                        }
                      />
                      {strokeVal && strokeW > 0 && (
                        <rect
                          x={layer.x}
                          y={layer.y}
                          width={layer.width}
                          height={layer.height}
                          rx={clipR}
                          fill="none"
                          stroke={strokeVal}
                          strokeWidth={strokeW}
                          pointerEvents="none"
                        />
                      )}
                      <rect
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={layer.height}
                        fill="transparent"
                      />
                    </>
                  );
                })()}

                {layer.type === "rect" && (
                  <rect
                    x={layer.x}
                    y={layer.y}
                    width={layer.width}
                    height={layer.height}
                    rx={layer.borderRadius ?? 0}
                    fill={fillVal}
                    stroke={strokeVal}
                    strokeWidth={strokeW}
                  />
                )}

                {layer.type === "circle" && (
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={layer.width / 2}
                    ry={layer.height / 2}
                    fill={fillVal}
                    stroke={strokeVal}
                    strokeWidth={strokeW}
                  />
                )}

                {layer.type === "path" && (
                  <g
                    transform={`translate(${layer.x} ${layer.y}) scale(${(
                      layer.width / (layer.viewBoxSize?.w ?? 100)
                    ).toFixed(4)} ${(layer.height / (layer.viewBoxSize?.h ?? 100)).toFixed(4)})`}
                  >
                    <path
                      d={layer.pathData ?? ""}
                      fill={fillVal}
                      stroke={strokeVal}
                      strokeWidth={strokeW}
                    />
                  </g>
                )}

                {layer.type === "text" && (() => {
                  const lines = wrapTextLines(layer);
                  const fontSize = layer.fontSize ?? 42;
                  const lineHeight = layer.lineHeight ?? 1.35;
                  const direction = getTextDirection(layer.text ?? "");
                  const anchor = getTextAnchor(layer.textAlign, direction);
                  const anchorX = getTextAnchorX(layer);
                  return (
                    <>
                      {/* Invisible hit target box so clicking between lines is effortless */}
                      <rect
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={Math.max(layer.height, lines.length * fontSize * lineHeight)}
                        fill="transparent"
                      />
                      <text
                        x={anchorX}
                        y={layer.y + fontSize}
                        textAnchor={anchor}
                        direction={direction}
                        fontFamily={`${layer.fontFamily ?? "Cairo"}, sans-serif`}
                        fontSize={fontSize}
                        fontWeight={layer.fontWeight ?? 700}
                        letterSpacing={layer.letterSpacing ?? 0}
                        fill={fillVal}
                        stroke={strokeVal}
                        strokeWidth={strokeW}
                        style={{
                          opacity: inlineEditId === layer.id ? 0.15 : 1,
                        }}
                      >
                        {lines.map((line, idx) => (
                          <tspan
                            key={idx}
                            x={anchorX}
                            dy={idx === 0 ? 0 : fontSize * lineHeight}
                          >
                            {line || " "}
                          </tspan>
                        ))}
                      </text>
                    </>
                  );
                })()}

                {layer.type === "raw-group" && (
                  <g
                    transform={
                      layer.x !== 0 || layer.y !== 0
                        ? `translate(${layer.x} ${layer.y})`
                        : undefined
                    }
                    fill={layer.tintColor || undefined}
                    dangerouslySetInnerHTML={{
                      __html: sanitizeSvgMarkup(`<svg>${layer.rawMarkup ?? ""}</svg>`).replace(
                        /^<svg[^>]*>|<\/svg>$/g,
                        ""
                      ),
                    }}
                  />
                )}
              </g>
            );
          })}

          {/* Permanent Protected Transparent Signature Watermark (non-selectable / non-deletable) */}
          {(() => {
            const wm = getWatermarkRect(doc);
            return (
              <g id="rawaj-protected-watermark" pointerEvents="none" opacity={wm.opacity}>
                <svg
                  x={wm.x}
                  y={wm.y}
                  width={wm.width}
                  height={wm.height}
                  viewBox={`${WATERMARK_CROP.sx} ${WATERMARK_CROP.sy} ${WATERMARK_CROP.sw} ${WATERMARK_CROP.sh}`}
                  preserveAspectRatio="xMidYMid meet"
                >
                  <image
                    href={WATERMARK_LOGO_URL}
                    x={0}
                    y={0}
                    width={WATERMARK_CROP.fullW}
                    height={WATERMARK_CROP.fullH}
                  />
                </svg>
              </g>
            );
          })()}

          {/* Optional Safe-zone / Rule-of-thirds guide lines */}
          {showGrid && (
            <g pointerEvents="none" opacity={0.45}>
              <rect
                x={doc.width * 0.06}
                y={doc.height * 0.06}
                width={doc.width * 0.88}
                height={doc.height * 0.88}
                fill="none"
                stroke="#551465"
                strokeWidth={Math.max(1.5, doc.width * 0.002)}
                strokeDasharray="10 8"
              />
              <line
                x1={doc.width / 2}
                y1={0}
                x2={doc.width / 2}
                y2={doc.height}
                stroke="#551465"
                strokeWidth={Math.max(1, doc.width * 0.0015)}
                strokeDasharray="6 6"
              />
              <line
                x1={0}
                y1={doc.height / 2}
                x2={doc.width}
                y2={doc.height / 2}
                stroke="#551465"
                strokeWidth={Math.max(1, doc.width * 0.0015)}
                strokeDasharray="6 6"
              />
            </g>
          )}

          {/* Active Layer Selection Frame, Resize Handle & Rotation Handle */}
          {selectedLayer && selectedLayer.visible && (() => {
            const selH =
              selectedLayer.type === "text"
                ? Math.max(
                    selectedLayer.height,
                    wrapTextLines(selectedLayer).length *
                      (selectedLayer.fontSize ?? 42) *
                      (selectedLayer.lineHeight ?? 1.35)
                  )
                : selectedLayer.height;
            const rotCx = selectedLayer.x + selectedLayer.width / 2;
            const rotCy = selectedLayer.y + selectedLayer.height / 2;
            const stemLen = Math.max(38, doc.width * 0.045);
            const rotKnobR = Math.max(15, doc.width * 0.017);
            const handleSize = Math.max(28, doc.width * 0.032);
            const halfHandle = handleSize / 2;

            return (
              <g
                pointerEvents="none"
                transform={
                  selectedLayer.rotation
                    ? `rotate(${selectedLayer.rotation} ${rotCx} ${rotCy})`
                    : undefined
                }
              >
                <rect
                  x={selectedLayer.x}
                  y={selectedLayer.y}
                  width={selectedLayer.width}
                  height={selH}
                  fill="none"
                  stroke={selectedLayer.locked ? "#94A3B8" : "#551465"}
                  strokeWidth={Math.max(2, doc.width * 0.003)}
                  strokeDasharray={selectedLayer.locked ? "8 6" : undefined}
                />

                {!selectedLayer.locked && (
                  <>
                    {/* Top Rotation Stem + Knob */}
                    <line
                      x1={rotCx}
                      y1={selectedLayer.y}
                      x2={rotCx}
                      y2={selectedLayer.y - stemLen}
                      stroke="#551465"
                      strokeWidth={Math.max(2, doc.width * 0.0025)}
                    />
                    <circle
                      pointerEvents="all"
                      cx={rotCx}
                      cy={selectedLayer.y - stemLen}
                      r={rotKnobR}
                      fill="#FFFFFF"
                      stroke="#551465"
                      strokeWidth={Math.max(2.5, doc.width * 0.0035)}
                      style={{ cursor: "grab" }}
                      onPointerDown={(e) => startDrag(e, selectedLayer, "rotate")}
                    />
                    <circle
                      cx={rotCx}
                      cy={selectedLayer.y - stemLen}
                      r={Math.max(4, doc.width * 0.0045)}
                      fill="#551465"
                    />
                  </>
                )}

                {!selectedLayer.locked && selectedLayer.type !== "raw-group" && (
                  <rect
                    pointerEvents="all"
                    x={selectedLayer.x + selectedLayer.width - halfHandle}
                    y={selectedLayer.y + selH - halfHandle}
                    width={handleSize}
                    height={handleSize}
                    rx={5}
                    fill="#FFFFFF"
                    stroke="#551465"
                    strokeWidth={Math.max(2.5, doc.width * 0.0035)}
                    style={{ cursor: "nwse-resize" }}
                    onPointerDown={(e) => startDrag(e, selectedLayer, "resize")}
                  />
                )}
              </g>
            );
          })()}
        </svg>

        {/* Inline Live Text Editor Overlay on Double-Click or Quick Edit */}
        {inlineEditLayer && (
          <textarea
            autoFocus
            value={inlineEditLayer.text ?? ""}
            onChange={(e) =>
              onUpdateLayer(inlineEditLayer.id, { text: e.target.value }, false)
            }
            onBlur={() => {
              onCommitSnapshot();
              setInlineEditId(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onCommitSnapshot();
                setInlineEditId(null);
              }
            }}
            dir="auto"
            className="absolute bg-white/95 text-slate-900 border-2 border-brand-600 rounded-md p-2 shadow-lg resize-none focus:outline-none z-20"
            style={{
              left: `${Math.max(2, Math.min(78, (inlineEditLayer.x / doc.width) * 100))}%`,
              top: `${Math.max(2, Math.min(82, (inlineEditLayer.y / doc.height) * 100))}%`,
              width: `${Math.min(96, Math.max(24, (inlineEditLayer.width / doc.width) * 100))}%`,
              minHeight: `${Math.max(12, (inlineEditLayer.height / doc.height) * 100)}%`,
              fontFamily: `'${inlineEditLayer.fontFamily ?? "Cairo"}', sans-serif`,
              fontSize: `${Math.max(13, (inlineEditLayer.fontSize ?? 36) * effectiveScale)}px`,
              fontWeight: inlineEditLayer.fontWeight ?? 700,
              textAlign: inlineEditLayer.textAlign ?? "right",
              lineHeight: inlineEditLayer.lineHeight ?? 1.35,
              transform: inlineEditLayer.rotation
                ? `rotate(${inlineEditLayer.rotation}deg)`
                : undefined,
            }}
          />
        )}
      </div>

      {/* Floating Contextual Quick-Action Bar for Selected Layer (Edit / Rotate / Duplicate / Delete) */}
      {selectedLayer && !inlineEditLayer && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 shadow-lg rounded-xl px-1.5 py-1 flex items-center gap-1 max-w-[94%] overflow-x-auto no-scrollbar"
        >
          {selectedLayer.type === "text" && !selectedLayer.locked && (
            <button
              type="button"
              onClick={() => setInlineEditId(selectedLayer.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-brand-50 text-brand-800 hover:bg-brand-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>تعديل النص</span>
            </button>
          )}

          {(selectedLayer.type === "video" || selectedLayer.type === "image") &&
            !selectedLayer.locked && (
              <button
                type="button"
                onClick={() => {
                  if (selectedLayer.type === "video") {
                    const nextFit =
                      (selectedLayer.videoFit ?? "cover") === "contain"
                        ? "cover"
                        : "contain";
                    onUpdateLayer(selectedLayer.id, { videoFit: nextFit }, true);
                  } else {
                    const nextFit =
                      (selectedLayer.imageFit ?? "contain") === "contain"
                        ? "cover"
                        : "contain";
                    onUpdateLayer(selectedLayer.id, { imageFit: nextFit }, true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-brand-50 text-brand-800 hover:bg-brand-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>
                  {(selectedLayer.type === "video"
                    ? selectedLayer.videoFit ?? "cover"
                    : selectedLayer.imageFit ?? "contain") === "contain"
                    ? "ملء الإطار"
                    : "احتواء كامل"}
                </span>
              </button>
            )}

          {!selectedLayer.locked && (
            <div className="flex items-center gap-0.5 border-r border-l border-slate-200 px-1 shrink-0">
              <button
                type="button"
                title="تدوير -15 درجة"
                onClick={() => {
                  let next = (selectedLayer.rotation ?? 0) - 15;
                  if (next < -180) next += 360;
                  onUpdateLayer(selectedLayer.id, { rotation: next }, true);
                }}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                title="إعادة الزاوية إلى 0°"
                onClick={() => onUpdateLayer(selectedLayer.id, { rotation: 0 }, true)}
                className="px-1.5 py-1 text-[11px] font-mono tabular-nums font-semibold text-slate-700 hover:bg-slate-100 rounded-md whitespace-nowrap"
              >
                {selectedLayer.rotation ?? 0}°
              </button>

              <button
                type="button"
                title="تدوير +15 درجة"
                onClick={() => {
                  let next = (selectedLayer.rotation ?? 0) + 15;
                  if (next > 180) next -= 360;
                  onUpdateLayer(selectedLayer.id, { rotation: next }, true);
                }}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {onDuplicateLayer && (
            <button
              type="button"
              title="تكرار الطبقة"
              onClick={() => onDuplicateLayer(selectedLayer.id)}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}

          {onDeleteLayer && (
            <button
              type="button"
              onClick={() => onDeleteLayer(selectedLayer.id)}
              title="حذف الطبقة المحددة"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
