import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Layers, LocateFixed, Minus, Plus } from 'lucide-react';
import { BUS_CATEGORY_META, BUS_STOP_MAP } from '../data/seoulBuses';
import { HAN_RIVER_COORDS, SEOUL_DISTRICTS } from '../data/seoulGeo';
import { LINE_MAP, SEOUL_LINES } from '../data/seoulLines';
import { POI_CATEGORY_META } from '../data/seoulPois';
import { SEOUL_STATIONS, STATION_MAP } from '../data/seoulStations';
import type { BusRoute, BusStop, LineId, Poi, PoiCategory, RouteResult, Station } from '../types';

interface UserLocation {
  lng: number;
  lat: number;
  accuracy?: number;
  isSimulated?: boolean;
  labelZh?: string;
}

interface RealMapViewProps {
  activeLineFilter: LineId | null;
  activePoiCategory: PoiCategory | 'all' | 'none';
  pois: Poi[];
  selectedStationId: string | null;
  selectedPoiId: string | null;
  route: RouteResult | null;
  activeBusRoute: BusRoute | null;
  activeBusStopId: string | null;
  userLocation: UserLocation | null;
  flyTarget: { lng: number; lat: number; zoom?: number; ts: number } | null;
  onSelectStation: (station: Station) => void;
  onSelectPoi: (poi: Poi) => void;
  onSelectBusStop: (stop: BusStop) => void;
}

type BasemapStyle = 'hot' | 'osm';

const BASEMAP_TILES: Record<BasemapStyle, string[]> = {
  hot: [
    'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    'https://b.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    'https://c.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
  ],
  osm: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
};

function buildLinesGeoJSON(activeLineFilter: LineId | null, hasRoute: boolean) {
  const features = SEOUL_LINES.flatMap((line) =>
    line.segments.map((seg, segIdx) => ({
      type: 'Feature' as const,
      properties: {
        id: `${line.id}-${segIdx}`,
        lineId: line.id,
        color: line.color,
        dimmed: hasRoute || (activeLineFilter !== null && activeLineFilter !== line.id) ? 1 : 0,
        highlighted: activeLineFilter === line.id ? 1 : 0,
      },
      geometry: {
        type: 'LineString' as const,
        coordinates: seg
          .map((id) => STATION_MAP[id])
          .filter(Boolean)
          .map((st) => [st.lng, st.lat]),
      },
    }))
  );
  return { type: 'FeatureCollection' as const, features };
}

function buildRouteGeoJSON(route: RouteResult | null) {
  if (!route) return { type: 'FeatureCollection' as const, features: [] };
  const features = route.legs.map((leg, idx) => ({
    type: 'Feature' as const,
    properties: {
      idx,
      lineId: leg.lineId,
      color: LINE_MAP[leg.lineId]?.color || '#111827',
    },
    geometry: {
      type: 'LineString' as const,
      coordinates: leg.stationIds
        .map((id) => STATION_MAP[id])
        .filter(Boolean)
        .map((st) => [st.lng, st.lat]),
    },
  }));
  return { type: 'FeatureCollection' as const, features };
}

function buildStationsGeoJSON(
  activeLineFilter: LineId | null,
  selectedStationId: string | null,
  route: RouteResult | null
) {
  const routeSet = route ? new Set(route.allStationIds) : null;
  const features = SEOUL_STATIONS.map((st) => {
    const primaryLineId =
      activeLineFilter && st.lines.includes(activeLineFilter) ? activeLineFilter : st.lines[0];
    const color = LINE_MAP[primaryLineId]?.color || '#1F2937';
    const inRoute = routeSet ? routeSet.has(st.id) : false;
    const matchesFilter = activeLineFilter === null || st.lines.includes(activeLineFilter);
    const dimmed = (route !== null && !inRoute) || (route === null && !matchesFilter);

    return {
      type: 'Feature' as const,
      properties: {
        id: st.id,
        nameZh: st.nameZh,
        nameKo: st.nameKo,
        color,
        isTransfer: st.lines.length > 1 ? 1 : 0,
        isMajor: st.major ? 1 : 0,
        isSelected: selectedStationId === st.id ? 1 : 0,
        isStart: route?.fromStationId === st.id ? 1 : 0,
        isEnd: route?.toStationId === st.id ? 1 : 0,
        dimmed: dimmed ? 1 : 0,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [st.lng, st.lat],
      },
    };
  });
  return { type: 'FeatureCollection' as const, features };
}

function buildBusRouteGeoJSON(busRoute: BusRoute | null) {
  if (!busRoute) return { type: 'FeatureCollection' as const, features: [] };
  const coords = busRoute.stopIds
    .map((id) => BUS_STOP_MAP[id])
    .filter(Boolean)
    .map((s) => [s.lng, s.lat]);
  if (coords.length < 2) return { type: 'FeatureCollection' as const, features: [] };
  const color = BUS_CATEGORY_META[busRoute.category].color;
  return {
    type: 'FeatureCollection' as const,
    features: [
      {
        type: 'Feature' as const,
        properties: { id: busRoute.id, number: busRoute.number, color },
        geometry: { type: 'LineString' as const, coordinates: coords },
      },
    ],
  };
}

export const RealMapView: React.FC<RealMapViewProps> = ({
  activeLineFilter,
  activePoiCategory,
  pois,
  selectedStationId,
  selectedPoiId,
  route,
  activeBusRoute,
  activeBusStopId,
  userLocation,
  flyTarget,
  onSelectStation,
  onSelectPoi,
  onSelectBusStop,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const poiMarkersRef = useRef<maplibregl.Marker[]>([]);
  const districtMarkersRef = useRef<maplibregl.Marker[]>([]);
  const stationLabelMarkersRef = useRef<maplibregl.Marker[]>([]);
  const busStopMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  const [basemap, setBasemap] = useState<BasemapStyle>('hot');
  const [mapReady, setMapReady] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(12.2);

  const onSelectStationRef = useRef(onSelectStation);
  onSelectStationRef.current = onSelectStation;
  const onSelectPoiRef = useRef(onSelectPoi);
  onSelectPoiRef.current = onSelectPoi;
  const onSelectBusStopRef = useRef(onSelectBusStop);
  onSelectBusStopRef.current = onSelectBusStop;

  // Initialize MapLibre GL map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      center: [126.988, 37.548],
      zoom: 12.1,
      minZoom: 9.5,
      maxZoom: 17.5,
      attributionControl: false,
      style: {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: BASEMAP_TILES.hot,
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
          'han-river-fallback': {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: HAN_RIVER_COORDS },
            },
          },
          'subway-lines': {
            type: 'geojson',
            data: buildLinesGeoJSON(null, false),
          },
          'active-route': {
            type: 'geojson',
            data: buildRouteGeoJSON(null),
          },
          'active-bus-route': {
            type: 'geojson',
            data: buildBusRouteGeoJSON(null),
          },
          stations: {
            type: 'geojson',
            data: buildStationsGeoJSON(null, null, null),
          },
        },
        layers: [
          {
            id: 'bg-fallback',
            type: 'background',
            paint: { 'background-color': '#F3F1EC' },
          },
          {
            id: 'han-river-fallback-line',
            type: 'line',
            source: 'han-river-fallback',
            paint: {
              'line-color': '#C4E2F9',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 10, 14, 38],
            },
            layout: { 'line-cap': 'round', 'line-join': 'round' },
          },
          {
            id: 'basemap-tiles',
            type: 'raster',
            source: 'basemap',
            paint: { 'raster-opacity': 0.9, 'raster-saturation': -0.18 },
          },
          // Standard subway lines (white halo + official color)
          {
            id: 'subway-lines-casing',
            type: 'line',
            source: 'subway-lines',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#FFFFFF',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5, 14, 8.5],
              'line-opacity': ['case', ['==', ['get', 'dimmed'], 1], 0.16, 0.92],
            },
          },
          {
            id: 'subway-lines-fill',
            type: 'line',
            source: 'subway-lines',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['get', 'color'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 14, 5],
              'line-opacity': ['case', ['==', ['get', 'dimmed'], 1], 0.16, 0.95],
            },
          },
          // Highlighted line filter overlay
          {
            id: 'subway-lines-highlight',
            type: 'line',
            source: 'subway-lines',
            filter: ['==', ['get', 'highlighted'], 1],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['get', 'color'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4.5, 14, 7.5],
              'line-opacity': 1,
            },
          },
          // Active planned route overlay
          {
            id: 'active-route-casing',
            type: 'line',
            source: 'active-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#FFFFFF',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 9, 14, 15],
            },
          },
          {
            id: 'active-route-fill',
            type: 'line',
            source: 'active-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['get', 'color'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 5.5, 14, 9],
            },
          },
          // Active bus route overlay (distinct dashed corridor)
          {
            id: 'active-bus-route-casing',
            type: 'line',
            source: 'active-bus-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#FFFFFF',
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 8, 14, 12],
            },
          },
          {
            id: 'active-bus-route-fill',
            type: 'line',
            source: 'active-bus-route',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': ['get', 'color'],
              'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4.5, 14, 7],
              'line-dasharray': [2.2, 1.4],
            },
          },
          // Selected / route endpoint halo
          {
            id: 'stations-halo',
            type: 'circle',
            source: 'stations',
            filter: [
              'any',
              ['==', ['get', 'isSelected'], 1],
              ['==', ['get', 'isStart'], 1],
              ['==', ['get', 'isEnd'], 1],
            ],
            paint: {
              'circle-radius': 15,
              'circle-color': [
                'case',
                ['==', ['get', 'isStart'], 1],
                '#059669',
                ['==', ['get', 'isEnd'], 1],
                '#DC2626',
                ['get', 'color'],
              ],
              'circle-opacity': 0.28,
            },
          },
          // Regular station dots
          {
            id: 'stations-circle',
            type: 'circle',
            source: 'stations',
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3.8, 13.5, 6.2],
              'circle-color': [
                'case',
                ['==', ['get', 'isStart'], 1],
                '#059669',
                ['==', ['get', 'isEnd'], 1],
                '#DC2626',
                '#FFFFFF',
              ],
              'circle-stroke-width': [
                'case',
                ['==', ['get', 'isSelected'], 1],
                3.2,
                ['==', ['get', 'isTransfer'], 1],
                2.8,
                2.2,
              ],
              'circle-stroke-color': [
                'case',
                ['any', ['==', ['get', 'isStart'], 1], ['==', ['get', 'isEnd'], 1]],
                '#FFFFFF',
                ['==', ['get', 'isTransfer'], 1],
                '#1F2937',
                ['get', 'color'],
              ],
              'circle-opacity': ['case', ['==', ['get', 'dimmed'], 1], 0.22, 1],
              'circle-stroke-opacity': ['case', ['==', ['get', 'dimmed'], 1], 0.22, 1],
            },
          },
          // Transfer station emphasis ring
          {
            id: 'stations-transfer-core',
            type: 'circle',
            source: 'stations',
            filter: [
              'all',
              ['==', ['get', 'isTransfer'], 1],
              ['!=', ['get', 'isStart'], 1],
              ['!=', ['get', 'isEnd'], 1],
            ],
            paint: {
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 1.5, 13.5, 2.5],
              'circle-color': ['get', 'color'],
              'circle-opacity': ['case', ['==', ['get', 'dimmed'], 1], 0.2, 1],
            },
          },
        ],
      },
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
      className: 'bilingual-map-popup',
    });
    popupRef.current = popup;

    const markReady = () => {
      setMapReady(true);
    };

    map.on('load', markReady);
    map.once('styledata', markReady);
    // Guarantee HTML markers mount even if external raster tiles are slow
    const fallbackTimer = window.setTimeout(markReady, 450);

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    map.on('mouseenter', 'stations-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const feat = e.features?.[0];
      if (!feat) return;
      const stId = feat.properties?.id;
      const st = STATION_MAP[stId];
      if (!st) return;
      const badges = st.lines
        .map((lid) => {
          const l = LINE_MAP[lid];
          return `<span class="pop-badge" style="background:${l.color};color:${l.textColor}">${l.code}</span>`;
        })
        .join('');
      popup
        .setLngLat([st.lng, st.lat])
        .setHTML(
          `<div class="pop-inner"><div class="pop-badges">${badges}</div><div class="pop-zh">${st.nameZh}站</div><div class="pop-ko">${st.nameKo}역</div></div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'stations-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('click', 'stations-circle', (e) => {
      const feat = e.features?.[0];
      if (!feat) return;
      const st = STATION_MAP[feat.properties?.id];
      if (st) {
        onSelectStationRef.current(st);
      }
    });

    mapRef.current = map;
    return () => {
      window.clearTimeout(fallbackTimer);
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch basemap raster tiles cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('basemap') as maplibregl.RasterTileSource | undefined;
    if (src && typeof src.setTiles === 'function') {
      src.setTiles(BASEMAP_TILES[basemap]);
    }
  }, [basemap, mapReady]);

  // Sync GeoJSON sources when filter / selection / route updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const lineSrc = map.getSource('subway-lines') as maplibregl.GeoJSONSource | undefined;
    const routeSrc = map.getSource('active-route') as maplibregl.GeoJSONSource | undefined;
    const busSrc = map.getSource('active-bus-route') as maplibregl.GeoJSONSource | undefined;
    const stationSrc = map.getSource('stations') as maplibregl.GeoJSONSource | undefined;

    lineSrc?.setData(buildLinesGeoJSON(activeLineFilter, route !== null));
    routeSrc?.setData(buildRouteGeoJSON(route));
    busSrc?.setData(buildBusRouteGeoJSON(activeBusRoute));
    stationSrc?.setData(buildStationsGeoJSON(activeLineFilter, selectedStationId, route));
  }, [activeLineFilter, selectedStationId, route, activeBusRoute, mapReady]);

  // Numbered bilingual bus stop markers for active bus route or focused bus stop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    busStopMarkersRef.current.forEach((m) => m.remove());
    busStopMarkersRef.current = [];

    const stopsToRender: Array<{ stop: BusStop; seq?: number; color: string }> = [];
    const seen = new Set<string>();

    if (activeBusRoute) {
      const color = BUS_CATEGORY_META[activeBusRoute.category].color;
      activeBusRoute.stopIds.forEach((sid, idx) => {
        const stop = BUS_STOP_MAP[sid];
        if (stop && !seen.has(stop.id)) {
          seen.add(stop.id);
          stopsToRender.push({ stop, seq: idx + 1, color });
        }
      });
    }

    if (activeBusStopId && !seen.has(activeBusStopId)) {
      const stop = BUS_STOP_MAP[activeBusStopId];
      if (stop) {
        stopsToRender.push({ stop, color: '#0f4c81' });
      }
    }

    stopsToRender.forEach(({ stop, seq, color }) => {
      const isFocused = stop.id === activeBusStopId;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `map-bus-stop-pin ${isFocused ? 'is-focused' : ''}`;
      el.style.setProperty('--bus-color', color);
      el.innerHTML = `<span class="bus-seq">${seq ?? 'B'}</span><span class="bus-pin-copy"><b>${stop.nameZh}</b><small>${stop.nameKo} · ${stop.arsId}</small></span>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectBusStopRef.current(stop);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([stop.lng, stop.lat])
        .addTo(map);
      busStopMarkersRef.current.push(marker);
    });

    return () => {
      busStopMarkersRef.current.forEach((m) => m.remove());
      busStopMarkersRef.current = [];
    };
  }, [activeBusRoute, activeBusStopId, mapReady]);

  // Live GPS user location pulsing blue dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (!userLocation) return;

    const el = document.createElement('div');
    el.className = 'gps-user-dot-wrap';
    el.innerHTML = `<span class="gps-pulse"></span><span class="gps-core"></span><span class="gps-tag">${userLocation.isSimulated ? `模擬位置 · ${userLocation.labelZh ?? '首爾'}` : '我的位置 · 내 위치'}</span>`;

    const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([userLocation.lng, userLocation.lat])
      .addTo(map);
    userMarkerRef.current = marker;

    return () => {
      marker.remove();
      userMarkerRef.current = null;
    };
  }, [userLocation, mapReady]);

  // Fit bounds when bus route changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !activeBusRoute || activeBusRoute.stopIds.length < 2) return;
    const bounds = new maplibregl.LngLatBounds();
    activeBusRoute.stopIds.forEach((id) => {
      const st = BUS_STOP_MAP[id];
      if (st) bounds.extend([st.lng, st.lat]);
    });
    if (!bounds.isEmpty()) {
      const isWide = window.innerWidth > 1100;
      map.fitBounds(bounds, {
        padding: { top: 130, bottom: 90, left: isWide ? 700 : 60, right: 60 },
        maxZoom: 14,
        duration: 800,
      });
    }
  }, [activeBusRoute, mapReady]);

  // Bilingual district markers
  const showDistricts = zoomLevel < 13.4;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    districtMarkersRef.current.forEach((m) => m.remove());
    districtMarkersRef.current = [];

    if (showDistricts) {
      SEOUL_DISTRICTS.forEach((d) => {
        const el = document.createElement('div');
        el.className = 'district-bilingual-tag';
        el.innerHTML = `<span>${d.nameZh}</span><small>${d.nameKo}</small>`;
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([d.lng, d.lat])
          .addTo(map);
        districtMarkersRef.current.push(marker);
      });
    }

    return () => {
      districtMarkersRef.current.forEach((m) => m.remove());
      districtMarkersRef.current = [];
    };
  }, [mapReady, showDistricts]);

  // Bilingual station labels rendered cleanly with HTML markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    stationLabelMarkersRef.current.forEach((m) => m.remove());
    stationLabelMarkersRef.current = [];

    const routeSet = route ? new Set(route.allStationIds) : null;

    const visibleStations = SEOUL_STATIONS.filter((st) => {
      if (st.id === selectedStationId) return true;
      if (routeSet && routeSet.has(st.id)) return true;
      if (route) return false;
      if (activeLineFilter && !st.lines.includes(activeLineFilter)) return false;
      if (zoomLevel >= 13.6) return true;
      if (zoomLevel >= 12.0) return Boolean(st.major);
      return (
        st.id === 'seoul-station' ||
        st.id === 'hongik' ||
        st.id === 'myeongdong' ||
        st.id === 'gangnam' ||
        st.id === 'jamsil' ||
        st.id === 'seongsu' ||
        st.id === 'yeouido' ||
        st.id === 'incheon-t1'
      );
    });

    visibleStations.forEach((st) => {
      const isStart = route?.fromStationId === st.id;
      const isEnd = route?.toStationId === st.id;
      const isSel = st.id === selectedStationId;

      const el = document.createElement('button');
      el.type = 'button';
      el.className = `map-station-chip ${isSel ? 'is-selected' : ''} ${isStart ? 'is-start' : ''} ${isEnd ? 'is-end' : ''}`;
      el.innerHTML = `${isStart ? '<em class="ep-tag start">起</em>' : isEnd ? '<em class="ep-tag end">終</em>' : ''}<strong>${st.nameZh}</strong><span>${st.nameKo}</span>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectStationRef.current(st);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'top', offset: [0, 9] })
        .setLngLat([st.lng, st.lat])
        .addTo(map);
      stationLabelMarkersRef.current.push(marker);
    });

    return () => {
      stationLabelMarkersRef.current.forEach((m) => m.remove());
      stationLabelMarkersRef.current = [];
    };
  }, [mapReady, zoomLevel, activeLineFilter, selectedStationId, route]);

  // Curated & OSM POI markers
  const visiblePois = useMemo(() => {
    if (activePoiCategory === 'none') {
      return pois.filter((p) => p.id === selectedPoiId || p.isOsmResult);
    }
    if (activePoiCategory === 'all') return pois;
    return pois.filter(
      (p) => p.category === activePoiCategory || p.id === selectedPoiId || p.isOsmResult
    );
  }, [pois, activePoiCategory, selectedPoiId]);

  const compactPoiPins = zoomLevel < 12.8 && activePoiCategory === 'all';

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    poiMarkersRef.current.forEach((m) => m.remove());
    poiMarkersRef.current = [];

    visiblePois.forEach((poi) => {
      const meta = POI_CATEGORY_META[poi.category];
      const isSel = poi.id === selectedPoiId;
      const isCompact = compactPoiPins && !isSel && !poi.isOsmResult;

      const el = document.createElement('button');
      el.type = 'button';
      el.title = `${poi.nameZh} (${poi.nameKo})`;
      el.className = `map-poi-pin ${isSel ? 'is-selected' : ''} ${poi.isOsmResult ? 'is-osm' : ''} ${isCompact ? 'is-compact' : ''}`;
      el.style.setProperty('--pin-color', meta.color);
      el.innerHTML = `<span class="poi-dot"></span><span class="poi-text"><b>${poi.nameZh}</b><small>${poi.nameKo}</small></span>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onSelectPoiRef.current(poi);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: isCompact ? 'center' : 'bottom' })
        .setLngLat([poi.lng, poi.lat])
        .addTo(map);
      poiMarkersRef.current.push(marker);
    });

    return () => {
      poiMarkersRef.current.forEach((m) => m.remove());
      poiMarkersRef.current = [];
    };
  }, [visiblePois, selectedPoiId, mapReady, compactPoiPins]);

  // Fly to selected station or POI
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !flyTarget) return;
    map.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom: flyTarget.zoom ?? Math.max(map.getZoom(), 13.8),
      duration: 750,
      essential: true,
    });
  }, [flyTarget, mapReady]);

  // Fit bounds when route changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !route || route.allStationIds.length < 2) return;
    const bounds = new maplibregl.LngLatBounds();
    route.allStationIds.forEach((id) => {
      const st = STATION_MAP[id];
      if (st) bounds.extend([st.lng, st.lat]);
    });
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, {
        padding: { top: 120, bottom: 90, left: 390, right: 60 },
        maxZoom: 14.2,
        duration: 850,
      });
    }
  }, [route, mapReady]);

  return (
    <div className="real-map-stage">
      <div ref={mapContainerRef} className="real-map-canvas" />

      {/* Map Controls */}
      <div className="map-zoom-controls" aria-label="地圖控制">
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
          title="放大"
        >
          <Plus size={18} />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
          title="縮小"
        >
          <Minus size={18} />
        </button>
        <button
          type="button"
          onClick={() =>
            mapRef.current?.flyTo({ center: [126.988, 37.548], zoom: 12.1, duration: 650 })
          }
          title="回到首爾市中心"
        >
          <LocateFixed size={16} />
        </button>
        <button
          type="button"
          className={basemap === 'osm' ? 'is-active' : ''}
          onClick={() => setBasemap((prev) => (prev === 'hot' ? 'osm' : 'hot'))}
          title={basemap === 'hot' ? '切換標準 OSM 街景底圖' : '切換柔和淡色底圖'}
        >
          <Layers size={16} />
        </button>
      </div>
    </div>
  );
};
