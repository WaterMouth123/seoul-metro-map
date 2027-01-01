export type LineId =
  | 'L1'
  | 'L2'
  | 'L3'
  | 'L4'
  | 'L5'
  | 'L6'
  | 'L7'
  | 'L8'
  | 'L9'
  | 'AREX'
  | 'GJ'
  | 'SB'
  | 'DX';

export interface SubwayLine {
  id: LineId;
  code: string;
  nameZh: string;
  nameKo: string;
  nameEn: string;
  color: string;
  textColor: string;
  isLoop?: boolean;
  /** Ordered sequences of station IDs representing line segments */
  segments: string[][];
}

export interface Station {
  id: string;
  nameZh: string;
  nameKo: string;
  nameEn: string;
  aliases?: string[];
  lines: LineId[];
  /** Official station codes keyed by LineId, e.g. { L2: '239', AREX: 'A03' } */
  codes: Partial<Record<LineId, string>>;
  /** Real WGS84 coordinates [longitude, latitude] */
  lng: number;
  lat: number;
  /** Schematic SVG coordinates (1800 x 1200 viewBox) */
  sx: number;
  sy: number;
  /** Label placement hint on schematic map */
  labelPos?: 'top' | 'bottom' | 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  /** Express stop (e.g., Line 9 express / AREX express) */
  expressLines?: LineId[];
  /** Helpful bilingual tip for travelers (e.g. popular exit or area note) */
  exitTipZh?: string;
  exitTipKo?: string;
  /** Highlight priority on schematic map at zoomed-out levels */
  major?: boolean;
}

export type PoiCategory = 'landmark' | 'shopping' | 'food' | 'cafe' | 'nature' | 'transport';

export interface Poi {
  id: string;
  nameZh: string;
  nameKo: string;
  nameEn: string;
  aliases?: string[];
  category: PoiCategory;
  districtZh: string;
  districtKo: string;
  descriptionZh: string;
  lng: number;
  lat: number;
  nearestStationId: string;
  exitNoteZh: string;
  exitNoteKo: string;
  walkMinutes: number;
  /** Optional OSM source metadata for live search results */
  isOsmResult?: boolean;
  addressKo?: string;
}

export interface RouteLeg {
  lineId: LineId;
  fromStationId: string;
  toStationId: string;
  stationIds: string[];
  stops: number;
  minutes: number;
  directionZh: string;
  directionKo: string;
  isExpress?: boolean;
}

export interface RouteResult {
  mode: 'fastest' | 'fewest-transfers';
  fromStationId: string;
  toStationId: string;
  totalMinutes: number;
  totalStops: number;
  transfers: number;
  legs: RouteLeg[];
  allStationIds: string[];
}

export type ViewMode = 'map' | 'schematic';

export type BusCategory = 'airport' | 'trunk' | 'branch' | 'circular' | 'night' | 'village';

export interface BusStop {
  id: string;
  /** Official Seoul 5-digit bus stop number (ARS ID), e.g. '02-142' */
  arsId: string;
  nameZh: string;
  nameKo: string;
  nameEn: string;
  districtZh: string;
  districtKo: string;
  lng: number;
  lat: number;
  nearestStationId?: string;
  tipZh?: string;
  tipKo?: string;
}

export interface BusRoute {
  id: string;
  number: string;
  category: BusCategory;
  nameZh: string;
  nameKo: string;
  originZh: string;
  originKo: string;
  destZh: string;
  destKo: string;
  intervalZh: string;
  hoursZh: string;
  fareZh: string;
  highlightZh: string;
  stopIds: string[];
}

export type SelectedEntity =
  | { type: 'station'; station: Station }
  | { type: 'poi'; poi: Poi };

