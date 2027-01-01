import { SEOUL_BUS_STOPS } from '../data/seoulBuses';
import { SEOUL_LINES } from '../data/seoulLines';
import { SEOUL_STATIONS, STATION_MAP } from '../data/seoulStations';
import type { BusStop, LineId, RouteLeg, RouteResult, Station } from '../types';

interface GraphEdge {
  toStationId: string;
  lineId: LineId;
  minutes: number;
  segmentIndex: number;
  directionIndex: 1 | -1;
}

/** Haversine distance in kilometers */
export function haversineKm(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Check whether a WGS84 coordinate is within Seoul / Incheon metropolitan area */
export function isInsideSeoulBounds(lng: number, lat: number): boolean {
  return lng >= 126.3 && lng <= 127.3 && lat >= 37.35 && lat <= 37.75;
}

/** Find nearest subway station to any [lng, lat] */
export function findNearestStation(lng: number, lat: number): { station: Station; distanceKm: number; walkMinutes: number } {
  let bestStation = SEOUL_STATIONS[0];
  let bestDist = Infinity;

  for (const st of SEOUL_STATIONS) {
    const d = haversineKm(lng, lat, st.lng, st.lat);
    if (d < bestDist) {
      bestDist = d;
      bestStation = st;
    }
  }

  // Average walking speed ~4.5 km/h (~75m/min) with 1.25 urban street factor
  const walkMinutes = Math.max(1, Math.round((bestDist * 1.25) / 0.075));
  return { station: bestStation, distanceKm: bestDist, walkMinutes };
}

/** Find nearest Seoul bus stop to any [lng, lat] */
export function findNearestBusStop(lng: number, lat: number): { stop: BusStop; distanceKm: number; walkMinutes: number } {
  let bestStop = SEOUL_BUS_STOPS[0];
  let bestDist = Infinity;

  for (const stop of SEOUL_BUS_STOPS) {
    const d = haversineKm(lng, lat, stop.lng, stop.lat);
    if (d < bestDist) {
      bestDist = d;
      bestStop = stop;
    }
  }

  const walkMinutes = Math.max(1, Math.round((bestDist * 1.25) / 0.075));
  return { stop: bestStop, distanceKm: bestDist, walkMinutes };
}

/** Estimate realistic subway travel minutes between adjacent stations in our dataset */
function estimateEdgeMinutes(fromId: string, toId: string, lineId: LineId): number {
  const a = STATION_MAP[fromId];
  const b = STATION_MAP[toId];
  if (!a || !b) return 2.5;
  const km = haversineKm(a.lng, a.lat, b.lng, b.lat);
  // AREX & Shinbundang & Line 9 run faster across longer spans
  const speedKmPerMin = lineId === 'AREX' ? 1.15 : lineId === 'DX' ? 0.85 : lineId === 'L9' ? 0.72 : 0.56;
  const dwell = lineId === 'AREX' ? 1.0 : 0.75;
  return Math.max(1.5, Math.min(28, Number((km / speedKmPerMin + dwell).toFixed(1))));
}

const ADJACENCY: Record<string, GraphEdge[]> = {};

function buildGraph() {
  if (Object.keys(ADJACENCY).length > 0) return;
  for (const line of SEOUL_LINES) {
    line.segments.forEach((seg, segIdx) => {
      for (let i = 0; i < seg.length - 1; i++) {
        const u = seg[i];
        const v = seg[i + 1];
        if (!STATION_MAP[u] || !STATION_MAP[v]) continue;
        const mins = estimateEdgeMinutes(u, v, line.id);
        if (!ADJACENCY[u]) ADJACENCY[u] = [];
        if (!ADJACENCY[v]) ADJACENCY[v] = [];
        ADJACENCY[u].push({ toStationId: v, lineId: line.id, minutes: mins, segmentIndex: segIdx, directionIndex: 1 });
        ADJACENCY[v].push({ toStationId: u, lineId: line.id, minutes: mins, segmentIndex: segIdx, directionIndex: -1 });
      }
    });
  }
}

/** Determine helpful bilingual direction label for a subway leg (matching Seoul platform signage) */
function getLegDirection(lineId: LineId, stationIds: string[]): { directionZh: string; directionKo: string } {
  const line = SEOUL_LINES.find((l) => l.id === lineId);
  if (!line || stationIds.length < 2) {
    return { directionZh: '', directionKo: '' };
  }

  const first = stationIds[0];
  const second = stationIds[1];
  const last = stationIds[stationIds.length - 1];

  // Find which segment contains the step first -> second
  for (let sIdx = 0; sIdx < line.segments.length; sIdx++) {
    const seg = line.segments[sIdx];
    for (let i = 0; i < seg.length - 1; i++) {
      const forward = seg[i] === first && seg[i + 1] === second;
      const backward = seg[i + 1] === first && seg[i] === second;
      if (!forward && !backward) continue;

      if (line.isLoop && sIdx === 0) {
        // Line 2 circular loop: show next major landmark + 內環/外環
        const loopNext = STATION_MAP[second];
        const thirdIdx = forward ? (i + 2) % (seg.length - 1) : (i - 1 + (seg.length - 1)) % (seg.length - 1);
        const ahead = STATION_MAP[seg[thirdIdx]] || loopNext;
        const loopTypeZh = forward ? '內環' : '外環';
        const loopTypeKo = forward ? '내선순환' : '외선순환';
        return {
          directionZh: `往 ${loopNext?.nameZh ?? ''}${ahead && ahead.id !== loopNext?.id ? '・' + ahead.nameZh : ''}方向（${loopTypeZh}）`,
          directionKo: `${loopNext?.nameKo ?? ''}${ahead && ahead.id !== loopNext?.id ? '·' + ahead.nameKo : ''} 방면 (${loopTypeKo})`,
        };
      }

      const terminalId = forward ? seg[seg.length - 1] : seg[0];
      const terminal = STATION_MAP[terminalId] || STATION_MAP[last];
      const nextStation = STATION_MAP[second];
      if (terminal && nextStation && terminal.id !== nextStation.id) {
        return {
          directionZh: `往 ${terminal.nameZh}方向（下一站：${nextStation.nameZh}）`,
          directionKo: `${terminal.nameKo} 방면 (다음역: ${nextStation.nameKo})`,
        };
      }
      if (terminal) {
        return {
          directionZh: `往 ${terminal.nameZh}方向`,
          directionKo: `${terminal.nameKo} 방면`,
        };
      }
    }
  }

  const target = STATION_MAP[last];
  return {
    directionZh: target ? `往 ${target.nameZh}方向` : '',
    directionKo: target ? `${target.nameKo} 방면` : '',
  };
}

interface StateNode {
  key: string;
  stationId: string;
  lineId: LineId | null;
  cost: number;
  realMinutes: number;
  transfers: number;
  prevKey: string | null;
  usedLine: LineId | null;
}

/**
 * Find optimal Seoul subway route between two stations using Dijkstra on (station, currentLine) state space.
 */
export function findSubwayRoute(
  fromStationId: string,
  toStationId: string,
  mode: 'fastest' | 'fewest-transfers' = 'fastest'
): RouteResult | null {
  buildGraph();
  if (!STATION_MAP[fromStationId] || !STATION_MAP[toStationId]) return null;
  if (fromStationId === toStationId) {
    return {
      mode,
      fromStationId,
      toStationId,
      totalMinutes: 0,
      totalStops: 0,
      transfers: 0,
      legs: [],
      allStationIds: [fromStationId],
    };
  }

  // Transfer penalty: 4.5 min realistic walk/wait in fastest mode; heavy 18 min penalty in fewest-transfers mode
  const transferPenaltyCost = mode === 'fewest-transfers' ? 18 : 4.5;
  const transferRealMinutes = 4.5;

  const startKey = `${fromStationId}|START`;
  const dist = new Map<string, StateNode>();
  const visited = new Set<string>();
  const queue: StateNode[] = [];

  const startNode: StateNode = {
    key: startKey,
    stationId: fromStationId,
    lineId: null,
    cost: 0,
    realMinutes: 0,
    transfers: 0,
    prevKey: null,
    usedLine: null,
  };
  dist.set(startKey, startNode);
  queue.push(startNode);

  let bestEnd: StateNode | null = null;

  while (queue.length > 0) {
    // Extract min cost state
    let minIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[minIdx].cost) minIdx = i;
    }
    const curr = queue.splice(minIdx, 1)[0];
    if (visited.has(curr.key)) continue;
    visited.add(curr.key);

    if (curr.stationId === toStationId) {
      bestEnd = curr;
      break;
    }

    const edges = ADJACENCY[curr.stationId] || [];
    for (const edge of edges) {
      const isTransfer = curr.lineId !== null && curr.lineId !== edge.lineId;
      const nextKey = `${edge.toStationId}|${edge.lineId}`;
      if (visited.has(nextKey)) continue;

      const nextCost = curr.cost + edge.minutes + (isTransfer ? transferPenaltyCost : 0);
      const nextRealMinutes = curr.realMinutes + edge.minutes + (isTransfer ? transferRealMinutes : 0);
      const nextTransfers = curr.transfers + (isTransfer ? 1 : 0);

      const existing = dist.get(nextKey);
      if (!existing || nextCost < existing.cost) {
        const nextNode: StateNode = {
          key: nextKey,
          stationId: edge.toStationId,
          lineId: edge.lineId,
          cost: nextCost,
          realMinutes: nextRealMinutes,
          transfers: nextTransfers,
          prevKey: curr.key,
          usedLine: edge.lineId,
        };
        dist.set(nextKey, nextNode);
        queue.push(nextNode);
      }
    }
  }

  if (!bestEnd) return null;

  // Reconstruct steps
  const steps: { from: string; to: string; lineId: LineId; minutes: number }[] = [];
  let cursor: StateNode | null = bestEnd;
  while (cursor && cursor.prevKey) {
    const prev: StateNode = dist.get(cursor.prevKey)!;
    const lineId = cursor.usedLine!;
    const isTransfer = prev.lineId !== null && prev.lineId !== lineId;
    const edgeMin = cursor.realMinutes - prev.realMinutes - (isTransfer ? transferRealMinutes : 0);
    steps.unshift({
      from: prev.stationId,
      to: cursor.stationId,
      lineId,
      minutes: Math.max(1, edgeMin),
    });
    cursor = prev;
  }

  // Group contiguous steps on the same line into legs
  const legs: RouteLeg[] = [];
  for (const step of steps) {
    const lastLeg = legs[legs.length - 1];
    if (lastLeg && lastLeg.lineId === step.lineId) {
      lastLeg.toStationId = step.to;
      lastLeg.stationIds.push(step.to);
      lastLeg.stops += 1;
      lastLeg.minutes += step.minutes;
    } else {
      legs.push({
        lineId: step.lineId,
        fromStationId: step.from,
        toStationId: step.to,
        stationIds: [step.from, step.to],
        stops: 1,
        minutes: step.minutes,
        directionZh: '',
        directionKo: '',
      });
    }
  }

  // Fill direction info & check express availability (Line 9 / AREX)
  for (const leg of legs) {
    const dir = getLegDirection(leg.lineId, leg.stationIds);
    leg.directionZh = dir.directionZh;
    leg.directionKo = dir.directionKo;
    leg.minutes = Math.max(2, Math.round(leg.minutes));

    const fromSt = STATION_MAP[leg.fromStationId];
    const toSt = STATION_MAP[leg.toStationId];
    if (
      (leg.lineId === 'L9' || leg.lineId === 'AREX') &&
      fromSt?.expressLines?.includes(leg.lineId) &&
      toSt?.expressLines?.includes(leg.lineId) &&
      leg.stops >= 2
    ) {
      leg.isExpress = true;
    }
  }

  const allStationIds: string[] = [fromStationId];
  for (const leg of legs) {
    for (let i = 1; i < leg.stationIds.length; i++) {
      allStationIds.push(leg.stationIds[i]);
    }
  }

  return {
    mode,
    fromStationId,
    toStationId,
    totalMinutes: Math.max(2, Math.round(bestEnd.realMinutes)),
    totalStops: steps.length,
    transfers: Math.max(0, legs.length - 1),
    legs,
    allStationIds,
  };
}
