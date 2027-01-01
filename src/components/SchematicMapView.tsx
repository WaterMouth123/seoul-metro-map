import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, LocateFixed, Minus, Plus, RotateCcw } from 'lucide-react';
import { SCHEMATIC_HAN_RIVER_PATH, SCHEMATIC_YEOUIDO_PATH } from '../data/seoulGeo';
import { LINE_MAP, SEOUL_LINES } from '../data/seoulLines';
import { SEOUL_STATIONS, STATION_MAP } from '../data/seoulStations';
import type { LineId, RouteResult, Station } from '../types';

interface SchematicMapViewProps {
  activeLineFilter: LineId | null;
  selectedStationId: string | null;
  route: RouteResult | null;
  focusStationId: string | null;
  onSelectStation: (station: Station) => void;
}

const VIEWBOX_W = 1800;
const VIEWBOX_H = 1200;

/** Build smooth rounded-corner SVG path from ordered station coordinates */
function buildRoundedPath(points: { x: number; y: number }[], radius = 16): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const r = Math.min(radius, len1 * 0.35, len2 * 0.35);
    const p1x = curr.x + (v1x / len1) * r;
    const p1y = curr.y + (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x} ${curr.y} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/** Label positioning helper to prevent collisions with lines */
function getLabelLayout(station: Station): {
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
} {
  const pos = station.labelPos || 'bottom';
  const isTransfer = station.lines.length > 1;
  const pad = isTransfer ? 14 : 11;
  switch (pos) {
    case 'top':
      return { dx: 0, dy: -(pad + 13), anchor: 'middle' };
    case 'bottom':
      return { dx: 0, dy: pad + 11, anchor: 'middle' };
    case 'left':
      return { dx: -(pad + 4), dy: -1, anchor: 'end' };
    case 'right':
      return { dx: pad + 4, dy: -1, anchor: 'start' };
    case 'top-left':
      return { dx: -(pad + 2), dy: -(pad + 7), anchor: 'end' };
    case 'top-right':
      return { dx: pad + 2, dy: -(pad + 7), anchor: 'start' };
    case 'bottom-left':
      return { dx: -(pad + 2), dy: pad + 10, anchor: 'end' };
    case 'bottom-right':
      return { dx: pad + 2, dy: pad + 10, anchor: 'start' };
    default:
      return { dx: 0, dy: pad + 11, anchor: 'middle' };
  }
}

export const SchematicMapView: React.FC<SchematicMapViewProps> = ({
  activeLineFilter,
  selectedStationId,
  route,
  focusStationId,
  onSelectStation,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState({ scale: 1.05, x: -30, y: -10 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const [isDragging, setIsDragging] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    scale: number;
    midX: number;
    midY: number;
    tx: number;
    ty: number;
  } | null>(null);
  const hasMovedRef = useRef(false);

  const fitToContainer = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const isMobile = rect.width <= 860;
    const topHudOffset = isMobile ? 104 : 114;
    const bottomHudOffset = isMobile ? 74 : 36;
    const usableH = Math.max(260, rect.height - topHudOffset - bottomHudOffset);
    const scaleX = (rect.width - (isMobile ? 24 : 80)) / (isMobile ? 1280 : 1680);
    const scaleY = usableH / 1060;
    const baseScale = Math.max(isMobile ? 0.48 : 0.52, Math.min(1.2, Math.min(scaleX, scaleY)));
    const centerX = isMobile ? 930 : 910;
    const centerY = isMobile ? 600 : 640;
    setTransform({
      scale: baseScale,
      x: rect.width / 2 - centerX * baseScale,
      y: topHudOffset + usableH / 2 - centerY * baseScale,
    });
  }, []);

  useEffect(() => {
    fitToContainer();
    window.addEventListener('resize', fitToContainer);
    return () => window.removeEventListener('resize', fitToContainer);
  }, [fitToContainer]);

  // Center on focused station when switched from Real Map or Search
  useEffect(() => {
    if (!focusStationId || !containerRef.current) return;
    const st = STATION_MAP[focusStationId];
    if (!st) return;
    const rect = containerRef.current.getBoundingClientRect();
    const isMobile = rect.width <= 860;
    const targetScale = Math.max(transformRef.current.scale, isMobile ? 0.95 : 1.15);
    // On mobile, place focused station in upper half so bottom sheet doesn't cover it
    const targetY = isMobile ? rect.height * 0.34 : rect.height / 2;
    setTransform({
      scale: targetScale,
      x: rect.width / 2 - st.sx * targetScale,
      y: targetY - st.sy * targetScale,
    });
  }, [focusStationId]);

  // Fit route bounds when a route is computed
  useEffect(() => {
    if (!route || route.allStationIds.length < 2 || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const id of route.allStationIds) {
      const st = STATION_MAP[id];
      if (!st) continue;
      minX = Math.min(minX, st.sx);
      maxX = Math.max(maxX, st.sx);
      minY = Math.min(minY, st.sy);
      maxY = Math.max(maxY, st.sy);
    }
    if (!isFinite(minX)) return;
    const isMobile = rect.width <= 860;
    const padX = isMobile ? 160 : 280;
    const padY = isMobile ? 160 : 220;
    const spanX = Math.max(360, maxX - minX + padX * 2);
    const spanY = Math.max(280, maxY - minY + padY * 2);
    const scale = Math.max(0.55, Math.min(1.45, Math.min(rect.width / spanX, rect.height / spanY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setTransform({
      scale,
      x: rect.width / 2 - cx * scale,
      y: (isMobile ? rect.height * 0.36 : rect.height / 2) - cy * scale,
    });
  }, [route]);

  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const py = clientY !== undefined ? clientY - rect.top : rect.height / 2;

    setTransform((prev) => {
      const nextScale = Math.max(0.42, Math.min(2.6, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: px - (px - prev.x) * ratio,
        y: py - (py - prev.y) * ratio,
      };
    });
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      zoomAt(factor, e.clientX, e.clientY);
    },
    [zoomAt]
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      setIsDragging(true);
      hasMovedRef.current = false;
      pinchStartRef.current = null;
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
    } else if (activePointersRef.current.size === 2) {
      // Begin two-finger pinch-to-zoom
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = containerRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      hasMovedRef.current = true;
      dragStartRef.current = null;
      pinchStartRef.current = {
        dist: Math.max(10, dist),
        scale: transformRef.current.scale,
        midX,
        midY,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch zoom
    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const currDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = containerRef.current?.getBoundingClientRect();
      const currMidX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const currMidY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);

      const { dist, scale, midX, midY, tx, ty } = pinchStartRef.current;
      const nextScale = Math.max(0.42, Math.min(2.6, scale * (currDist / dist)));
      const ratio = nextScale / scale;
      const nextX = currMidX - (midX - tx) * ratio;
      const nextY = currMidY - (midY - ty) * ratio;

      setTransform({ scale: nextScale, x: nextX, y: nextY });
      return;
    }

    // Single-finger / mouse pan (capture local values so React updater NEVER reads a nulled ref!)
    const start = dragStartRef.current;
    if (!isDragging || !start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      hasMovedRef.current = true;
    }
    const nextX = start.tx + dx;
    const nextY = start.ty + dy;
    setTransform((prev) => ({
      ...prev,
      x: nextX,
      y: nextY,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size === 0) {
      setIsDragging(false);
      dragStartRef.current = null;
      pinchStartRef.current = null;
    } else if (activePointersRef.current.size === 1) {
      // Smoothly transition back to single-finger pan after lifting one finger from pinch
      const remaining = Array.from(activePointersRef.current.values())[0];
      pinchStartRef.current = null;
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      };
    }
  };

  const routeStationSet = useMemo(() => {
    if (!route) return null;
    return new Set(route.allStationIds);
  }, [route]);

  const routeTransferSet = useMemo(() => {
    if (!route || route.legs.length <= 1) return new Set<string>();
    const s = new Set<string>();
    for (let i = 0; i < route.legs.length - 1; i++) {
      s.add(route.legs[i].toStationId);
    }
    return s;
  }, [route]);

  const linePaths = useMemo(() => {
    return SEOUL_LINES.map((line) => {
      const paths = line.segments.map((seg) => {
        const pts = seg
          .map((id) => STATION_MAP[id])
          .filter(Boolean)
          .map((st) => ({ x: st.sx, y: st.sy }));
        return buildRoundedPath(pts, line.id === 'L2' ? 24 : 16);
      });
      return { line, paths };
    });
  }, []);

  const showAllLabels = transform.scale >= 0.85 || activeLineFilter !== null;

  return (
    <div
      ref={containerRef}
      className={`schematic-stage ${isDragging ? 'is-dragging' : ''}`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Subtle Legend Pill */}
      <div className="schematic-legend">
        <span className="legend-dot transfer-ring" />
        <span>轉乘站 환승역</span>
        <span className="legend-sep" />
        <span className="legend-express">急</span>
        <span>9號線／機場急行 급행</span>
      </div>

      {/* Interactive SVG Canvas */}
      <svg
        className="schematic-svg"
        width="100%"
        height="100%"
        aria-label="首爾地鐵雙語簡化路線圖"
      >
        <g
          transform={`translate(${transform.x.toFixed(1)}, ${transform.y.toFixed(1)}) scale(${transform.scale.toFixed(4)})`}
        >
          {/* Soft Canvas Frame */}
          <rect x={-120} y={-80} width={VIEWBOX_W + 240} height={VIEWBOX_H + 160} fill="transparent" />

          {/* Regional Watermarks */}
          <g className="schematic-watermarks" pointerEvents="none">
            <text x={890} y={245} className="wm-zh">江北・鐘路明洞</text>
            <text x={890} y={266} className="wm-ko">강북 · 종로 · 명동</text>
            <text x={1130} y={1140} className="wm-zh">江南・蠶室圈</text>
            <text x={1130} y={1161} className="wm-ko">강남 · 잠실권</text>
            <text x={450} y={325} className="wm-zh">弘大・麻浦圈</text>
            <text x={450} y={346} className="wm-ko">홍대 · 마포권</text>
            <text x={100} y={245} className="wm-zh">機場航廈</text>
            <text x={100} y={266} className="wm-ko">인천·김포공항</text>
          </g>

          {/* Han River & Yeouido Island */}
          <g pointerEvents="none">
            <path
              d={SCHEMATIC_HAN_RIVER_PATH}
              fill="none"
              stroke="#DCEEFB"
              strokeWidth={46}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={SCHEMATIC_HAN_RIVER_PATH}
              fill="none"
              stroke="#C4E2F9"
              strokeWidth={34}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Yeouido Island */}
            <path
              d={SCHEMATIC_YEOUIDO_PATH}
              fill="#F8F7F4"
              stroke="#B4D7F4"
              strokeWidth={2}
            />
            <text x={630} y={718} className="river-label">
              漢江 · 한강 (Han River)
            </text>
            <text x={1255} y={740} className="river-label">
              漢江 · 한강
            </text>
          </g>

          {/* All Subway Lines */}
          <g>
            {linePaths.map(({ line, paths }) => {
              const isDimmed =
                (route !== null) ||
                (activeLineFilter !== null && activeLineFilter !== line.id);
              const isHighlighted = activeLineFilter === line.id;
              return (
                <g
                  key={line.id}
                  opacity={isDimmed ? 0.17 : 0.94}
                  style={{ transition: 'opacity 220ms ease' }}
                >
                  {paths.map((d, idx) => (
                    <React.Fragment key={`${line.id}-${idx}`}>
                      {/* White casing for clean intersections */}
                      <path
                        d={d}
                        fill="none"
                        stroke="#F8F7F4"
                        strokeWidth={isHighlighted ? 11.5 : 8.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={line.color}
                        strokeWidth={isHighlighted ? 7.5 : 5.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </React.Fragment>
                  ))}
                </g>
              );
            })}
          </g>

          {/* Active Route Overlay */}
          {route && route.legs.length > 0 && (
            <g>
              {route.legs.map((leg, idx) => {
                const line = LINE_MAP[leg.lineId];
                const pts = leg.stationIds
                  .map((id) => STATION_MAP[id])
                  .filter(Boolean)
                  .map((s) => ({ x: s.sx, y: s.sy }));
                const d = buildRoundedPath(pts, 18);
                return (
                  <g key={`route-leg-${idx}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={14}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={line?.color || '#111827'}
                      strokeWidth={8.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Stations & Bilingual Labels */}
          <g>
            {SEOUL_STATIONS.map((station) => {
              const isTransfer = station.lines.length > 1;
              const isSelected = selectedStationId === station.id;
              const isHovered = hoveredId === station.id;
              const inRoute = routeStationSet ? routeStationSet.has(station.id) : false;
              const isStart = route?.fromStationId === station.id;
              const isEnd = route?.toStationId === station.id;
              const isRouteTransfer = routeTransferSet.has(station.id);

              const matchesFilter =
                activeLineFilter === null || station.lines.includes(activeLineFilter);

              const dimmed =
                (route !== null && !inRoute) ||
                (route === null && !matchesFilter);

              const primaryLine =
                activeLineFilter && station.lines.includes(activeLineFilter)
                  ? LINE_MAP[activeLineFilter]
                  : LINE_MAP[station.lines[0]];

              const showLabel =
                isSelected ||
                isHovered ||
                inRoute ||
                isStart ||
                isEnd ||
                (matchesFilter && (showAllLabels || station.major || isTransfer));

              const label = getLabelLayout(station);
              const hasExpress = (station.expressLines?.length ?? 0) > 0;

              return (
                <g
                  key={station.id}
                  transform={`translate(${station.sx}, ${station.sy})`}
                  opacity={dimmed ? 0.2 : 1}
                  style={{ cursor: 'pointer', transition: 'opacity 200ms ease' }}
                  onMouseEnter={() => setHoveredId(station.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === station.id ? null : prev))}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!hasMovedRef.current) {
                      onSelectStation(station);
                    }
                  }}
                >
                  {/* Larger invisible hit area */}
                  <circle r={16} fill="transparent" />

                  {/* Selected / Endpoint pulse halo */}
                  {(isSelected || isStart || isEnd) && (
                    <circle
                      r={isStart || isEnd ? 16 : 14}
                      fill={isStart ? '#059669' : isEnd ? '#DC2626' : primaryLine?.color || '#111827'}
                      opacity={0.22}
                    />
                  )}

                  {/* Station dot */}
                  {isTransfer ? (
                    <>
                      <circle
                        r={isSelected || isHovered || isRouteTransfer ? 8.8 : 7.4}
                        fill="#FFFFFF"
                        stroke={isSelected ? '#111827' : '#262B36'}
                        strokeWidth={isSelected ? 3.2 : 2.6}
                      />
                      <circle
                        r={2.8}
                        fill={primaryLine?.color || '#262B36'}
                      />
                    </>
                  ) : (
                    <circle
                      r={isSelected || isHovered ? 6.8 : 5}
                      fill="#FFFFFF"
                      stroke={primaryLine?.color || '#262B36'}
                      strokeWidth={isSelected ? 3.2 : 2.5}
                    />
                  )}

                  {/* Start / End Route Pill */}
                  {(isStart || isEnd) && (
                    <g transform="translate(0, -26)">
                      <rect
                        x={-28}
                        y={-12}
                        width={56}
                        height={21}
                        rx={10.5}
                        fill={isStart ? '#059669' : '#DC2626'}
                        stroke="#FFFFFF"
                        strokeWidth={1.8}
                      />
                      <text
                        x={0}
                        y={2.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize={10.5}
                        fontWeight={700}
                      >
                        {isStart ? '起點 출발' : '終點 도착'}
                      </text>
                    </g>
                  )}

                  {/* Bilingual Station Label */}
                  {showLabel && (
                    <g
                      transform={`translate(${label.dx}, ${label.dy})`}
                      pointerEvents="none"
                    >
                      <text
                        textAnchor={label.anchor}
                        className={`st-label-zh ${isSelected || isStart || isEnd ? 'is-active' : ''} ${station.major ? 'is-major' : ''}`}
                      >
                        {station.nameZh}
                        {hasExpress ? ' ★' : ''}
                      </text>
                      <text
                        y={13}
                        textAnchor={label.anchor}
                        className={`st-label-ko ${isSelected || isStart || isEnd ? 'is-active' : ''}`}
                      >
                        {station.nameKo}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Floating Zoom Controls */}
      <div className="map-zoom-controls" aria-label="縮放控制">
        <button type="button" onClick={() => zoomAt(1.25)} title="放大">
          <Plus size={18} />
        </button>
        <button type="button" onClick={() => zoomAt(0.8)} title="縮小">
          <Minus size={18} />
        </button>
        <button type="button" onClick={fitToContainer} title="重設視角（首爾全景）">
          <RotateCcw size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!containerRef.current) return;
            const rect = containerRef.current.getBoundingClientRect();
            const s = 1.25;
            setTransform({
              scale: s,
              x: rect.width / 2 - 960 * s,
              y: rect.height / 2 - 480 * s,
            });
          }}
          title="聚焦明洞／市中心"
        >
          <LocateFixed size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (!containerRef.current) return;
            const rect = containerRef.current.getBoundingClientRect();
            const s = 0.72;
            setTransform({
              scale: s,
              x: rect.width / 2 - 860 * s,
              y: rect.height / 2 - 620 * s,
            });
          }}
          title="顯示仁川機場至首爾全圖"
        >
          <Compass size={16} />
        </button>
      </div>
    </div>
  );
};
