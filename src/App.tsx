import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  Crosshair,
  Globe,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Route,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import { BusDirectoryPanel } from './components/BusDirectoryPanel';
import { DetailCard } from './components/DetailCard';
import { RealMapView } from './components/RealMapView';
import { RoutePanel } from './components/RoutePanel';
import { SchematicMapView } from './components/SchematicMapView';
import { TaxiCardModal } from './components/TaxiCardModal';
import { LINE_MAP, SEOUL_LINES } from './data/seoulLines';
import { POI_CATEGORY_META, SEOUL_POIS } from './data/seoulPois';
import { STATION_MAP } from './data/seoulStations';
import type {
  BusRoute,
  BusStop,
  LineId,
  Poi,
  PoiCategory,
  SelectedEntity,
  Station,
  ViewMode,
} from './types';
import {
  findNearestBusStop,
  findNearestStation,
  findSubwayRoute,
  isInsideSeoulBounds,
} from './utils/routing';
import { searchLocal, searchOpenStreetMapSeoul } from './utils/search';

const POI_CATEGORIES: Array<{ key: PoiCategory | 'all' | 'none'; label: string }> = [
  { key: 'all', label: '全部景點' },
  { key: 'landmark', label: '地標' },
  { key: 'shopping', label: '購物' },
  { key: 'food', label: '美食市場' },
  { key: 'cafe', label: '文青咖啡' },
  { key: 'nature', label: '公園漢江' },
  { key: 'transport', label: '機場' },
  { key: 'none', label: '隱藏景點' },
];

export function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [activeLineFilter, setActiveLineFilter] = useState<LineId | null>(null);
  const [activePoiCategory, setActivePoiCategory] = useState<PoiCategory | 'all' | 'none'>('all');

  // Search state
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [osmResults, setOsmResults] = useState<Poi[]>([]);
  const [osmLoading, setOsmLoading] = useState(false);
  const [osmError, setOsmError] = useState<string | null>(null);
  const [pinnedOsmPois, setPinnedOsmPois] = useState<Poi[]>([]);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Selection & Camera sync
  const [selected, setSelected] = useState<SelectedEntity | null>(null);
  const [flyTarget, setFlyTarget] = useState<{
    lng: number;
    lat: number;
    zoom?: number;
    ts: number;
  } | null>(null);
  const [focusStationId, setFocusStationId] = useState<string | null>(null);

  // Route Planner state
  const [routeOpen, setRouteOpen] = useState(false);
  const [fromStationId, setFromStationId] = useState<string | null>(null);
  const [toStationId, setToStationId] = useState<string | null>(null);
  const [routeMode, setRouteMode] = useState<'fastest' | 'fewest-transfers'>('fastest');

  // Bus Directory & Map Overlay state
  const [busOpen, setBusOpen] = useState(false);
  const [activeBusRoute, setActiveBusRoute] = useState<BusRoute | null>(null);
  const [activeBusStopId, setActiveBusStopId] = useState<string | null>(null);

  // Live GPS Positioning state
  const [userLocation, setUserLocation] = useState<{
    lng: number;
    lat: number;
    accuracy?: number;
    isSimulated?: boolean;
    labelZh?: string;
  } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'active' | 'outside' | 'error'>('idle');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsBarOpen, setGpsBarOpen] = useState(false);
  const gpsWatchRef = useRef<number | null>(null);

  // Nearest subway & bus stop for current GPS position
  const nearestTransit = useMemo(() => {
    if (!userLocation) return null;
    const subway = findNearestStation(userLocation.lng, userLocation.lat);
    const bus = findNearestBusStop(userLocation.lng, userLocation.lat);
    return { subway, bus };
  }, [userLocation]);

  // Taxi Card Modal state
  const [taxiCard, setTaxiCard] = useState<{
    nameZh: string;
    nameKo: string;
    nameEn: string;
    subNoteZh?: string;
    subNoteKo?: string;
    isStation: boolean;
  } | null>(null);

  // Local bilingual search results
  const localResults = useMemo(() => searchLocal(query), [query]);

  // Combined POIs on Real Map (curated + user-picked OSM results)
  const allPois = useMemo(() => {
    const map = new Map<string, Poi>();
    SEOUL_POIS.forEach((p) => map.set(p.id, p));
    pinnedOsmPois.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [pinnedOsmPois]);

  // Computed Subway Route
  const activeRoute = useMemo(() => {
    if (!fromStationId || !toStationId) return null;
    return findSubwayRoute(fromStationId, toStationId, routeMode);
  }, [fromStationId, toStationId, routeMode]);

  // Close search dropdown when clicking outside
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced OpenStreetMap live search for queries with >= 2 chars
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setOsmResults([]);
      setOsmLoading(false);
      setOsmError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setOsmLoading(true);
      setOsmError(null);
      try {
        const items = await searchOpenStreetMapSeoul(trimmed, controller.signal);
        setOsmResults(items);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setOsmError('即時地圖搜尋暫時無法連線，已顯示內建首爾站點與景點庫');
          setOsmResults([]);
        }
      } finally {
        setOsmLoading(false);
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth <= 860;

  const handleSelectStation = (station: Station, shouldFly = true) => {
    setSelected({ type: 'station', station });
    setSearchFocused(false);
    setFocusStationId(station.id);
    if (isMobileViewport()) {
      setBusOpen(false);
      setRouteOpen(false);
    }
    if (shouldFly) {
      setFlyTarget({ lng: station.lng, lat: station.lat, zoom: 14.1, ts: Date.now() });
    }
  };

  const handleSelectPoi = (poi: Poi) => {
    if (poi.isOsmResult) {
      setPinnedOsmPois((prev) => (prev.some((p) => p.id === poi.id) ? prev : [...prev, poi]));
    }
    setSelected({ type: 'poi', poi });
    setSearchFocused(false);
    if (isMobileViewport()) {
      setBusOpen(false);
      setRouteOpen(false);
    }
    // POIs live on Real Geographic Map; switch gently if currently in schematic view
    if (viewMode === 'schematic') {
      setViewMode('map');
    }
    setFlyTarget({ lng: poi.lng, lat: poi.lat, zoom: 14.6, ts: Date.now() });
  };

  const handleSwitchViewToStation = (station: Station, targetView: ViewMode) => {
    setViewMode(targetView);
    setSelected({ type: 'station', station });
    setFocusStationId(station.id);
    if (targetView === 'map') {
      setFlyTarget({ lng: station.lng, lat: station.lat, zoom: 14.4, ts: Date.now() });
    }
  };

  const handleSetRouteStart = (stationId: string) => {
    setFromStationId(stationId);
    setRouteOpen(true);
    setActiveLineFilter(null);
    if (isMobileViewport()) {
      setSelected(null);
      setBusOpen(false);
    }
  };

  const handleSetRouteEnd = (stationId: string) => {
    setToStationId(stationId);
    setRouteOpen(true);
    setActiveLineFilter(null);
    if (isMobileViewport()) {
      setSelected(null);
      setBusOpen(false);
    }
  };

  const handleSwapRoute = () => {
    setFromStationId(toStationId);
    setToStationId(fromStationId);
  };

  const handleCloseRoute = () => {
    setRouteOpen(false);
    setFromStationId(null);
    setToStationId(null);
  };

  const handleSelectBusRoute = (route: BusRoute | null) => {
    setActiveBusRoute(route);
    if (route && viewMode === 'schematic') {
      setViewMode('map');
    }
  };

  const handleSelectBusStop = (stop: BusStop) => {
    setActiveBusStopId(stop.id);
    if (viewMode === 'schematic') {
      setViewMode('map');
    }
    if (isMobileViewport()) {
      setBusOpen(false);
    }
    setFlyTarget({ lng: stop.lng, lat: stop.lat, zoom: 14.8, ts: Date.now() });
  };

  useEffect(() => {
    return () => {
      if (gpsWatchRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchRef.current);
      }
    };
  }, []);

  const handleStopGps = () => {
    if (gpsWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
    setUserLocation(null);
    setGpsStatus('idle');
    setGpsError(null);
    setGpsBarOpen(false);
  };

  const handleSimulateSeoulGps = (labelZh: string, lng: number, lat: number) => {
    if (gpsWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }
    setUserLocation({ lng, lat, isSimulated: true, labelZh });
    setGpsStatus('active');
    setGpsError(null);
    setGpsBarOpen(true);
    if (viewMode === 'schematic') setViewMode('map');
    setFlyTarget({ lng, lat, zoom: 14.7, ts: Date.now() });
  };

  const handleRequestGps = () => {
    setGpsBarOpen(true);
    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsError('此瀏覽器不支援 GPS 定位，你可以使用下方「模擬首爾位置」體驗最近車站功能。');
      return;
    }

    setGpsStatus('locating');
    setGpsError(null);

    if (gpsWatchRef.current !== null) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
      gpsWatchRef.current = null;
    }

    let flewOnce = false;
    gpsWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lng = pos.coords.longitude;
        const lat = pos.coords.latitude;
        const accuracy = Math.round(pos.coords.accuracy);

        if (!isInsideSeoulBounds(lng, lat)) {
          setGpsStatus('outside');
          setGpsError('偵測到你目前不在首爾範圍內，可一鍵模擬身處首爾體驗 GPS 最近地鐵與巴士站！');
          return;
        }

        setUserLocation({ lng, lat, accuracy, isSimulated: false });
        setGpsStatus('active');
        setGpsError(null);
        if (!flewOnce) {
          flewOnce = true;
          if (viewMode === 'schematic') setViewMode('map');
          setFlyTarget({ lng, lat, zoom: 14.8, ts: Date.now() });
        }
      },
      (err) => {
        setGpsStatus('error');
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('定位權限未開啟。請在瀏覽器允許位置權限，或先點下方模擬首爾位置試用。');
        } else {
          setGpsError('暫時未能取得 GPS 訊號（室內或桌面環境常見），可先點下方模擬首爾位置試用。');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  };

  const selectedStationId =
    selected?.type === 'station'
      ? selected.station.id
      : selected?.type === 'poi'
        ? selected.poi.nearestStationId
        : null;

  const selectedPoiId = selected?.type === 'poi' ? selected.poi.id : null;

  return (
    <div className="app-shell">
      {/* === TOP FLOATING HUD === */}
      <header className="top-hud">
        <div className="top-bar-row">
          {/* Brand Title */}
          <div className="brand-chip">
            <span className="brand-mark" aria-hidden="true">서울</span>
            <div className="brand-copy">
              <h1>首爾地圖 × 地鐵通</h1>
              <span>韓文・繁體中文即時對譯</span>
            </div>
          </div>

          {/* Search Input with Bilingual Autocomplete + OSM */}
          <div className="search-wrap" ref={searchBoxRef}>
            <div className={`search-input-box ${searchFocused ? 'is-focused' : ''}`}>
              <Search size={17} className="search-icon" />
              <input
                id="bilingual-search-input"
                type="text"
                placeholder="搜尋車站、景點、商圈（繁中 / 한국어 / 站號 239）"
                value={query}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => {
                    setQuery('');
                    setOsmResults([]);
                  }}
                  aria-label="清除搜尋"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {searchFocused && (
              <div className="search-dropdown" role="listbox" aria-label="雙語搜尋結果">
                {!query.trim() && (
                  <div className="dropdown-tip">
                    熱門關鍵字：
                    {['弘大', '明洞', '聖水', '景福宮', '仁川機場', '汝矣島', '廣藏市場'].map(
                      (kw) => (
                        <button
                          key={kw}
                          type="button"
                          className="quick-kw"
                          onClick={() => setQuery(kw)}
                        >
                          {kw}
                        </button>
                      )
                    )}
                  </div>
                )}

                {/* Matched Stations */}
                {localResults.stations.length > 0 && (
                  <div className="dropdown-section">
                    <div className="dropdown-sec-title">
                      <TrainFront size={13} />
                      <span>首爾地鐵站 · 지하철역</span>
                    </div>
                    {localResults.stations.slice(0, 6).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className="dropdown-item"
                        onClick={() => handleSelectStation(st)}
                      >
                        <div className="di-left">
                          <div className="di-badges">
                            {st.lines.slice(0, 3).map((lid) => {
                              const l = LINE_MAP[lid];
                              return (
                                <span
                                  key={lid}
                                  className="mini-line-dot"
                                  style={{ backgroundColor: l.color, color: l.textColor }}
                                >
                                  {l.code}
                                </span>
                              );
                            })}
                          </div>
                          <div className="di-names">
                            <strong>{st.nameZh}站</strong>
                            <span>
                              {st.nameKo}역 · {st.nameEn}
                            </span>
                          </div>
                        </div>
                        <span className="di-code">
                          {Object.values(st.codes)[0] ?? ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Matched Curated POIs */}
                {localResults.pois.length > 0 && (
                  <div className="dropdown-section">
                    <div className="dropdown-sec-title">
                      <MapPin size={13} />
                      <span>精選首爾景點與商圈 · 인기 명소</span>
                    </div>
                    {localResults.pois.slice(0, 6).map((poi) => {
                      const meta = POI_CATEGORY_META[poi.category];
                      const nearSt = STATION_MAP[poi.nearestStationId];
                      return (
                        <button
                          key={poi.id}
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleSelectPoi(poi)}
                        >
                          <div className="di-left">
                            <span
                              className="di-cat-dot"
                              style={{ backgroundColor: meta.color }}
                            />
                            <div className="di-names">
                              <strong>{poi.nameZh}</strong>
                              <span>
                                {poi.nameKo} · {poi.districtZh}
                              </span>
                            </div>
                          </div>
                          {nearSt && (
                            <span className="di-near-st">近 {nearSt.nameZh}站</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Live OpenStreetMap Search Section */}
                {query.trim().length >= 2 && (
                  <div className="dropdown-section osm-section">
                    <div className="dropdown-sec-title">
                      <Globe size={13} />
                      <span>OpenStreetMap 首爾即時地點搜尋</span>
                      {osmLoading && <Loader2 size={13} className="spin" />}
                    </div>

                    {osmError && <div className="osm-note">{osmError}</div>}

                    {!osmLoading && !osmError && osmResults.length === 0 && (
                      <div className="osm-note">
                        找不到更多 OSM 地點，建議試用韓文店名或首爾區名搜尋。
                      </div>
                    )}

                    {osmResults.map((poi) => {
                      const nearSt = STATION_MAP[poi.nearestStationId];
                      return (
                        <button
                          key={poi.id}
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleSelectPoi(poi)}
                        >
                          <div className="di-left">
                            <span className="di-cat-dot osm-dot" />
                            <div className="di-names">
                              <strong>{poi.nameZh}</strong>
                              <span>
                                {poi.nameKo} · {poi.districtZh}
                              </span>
                            </div>
                          </div>
                          {nearSt && (
                            <span className="di-near-st">
                              近 {nearSt.nameZh} ({poi.walkMinutes}分)
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Mode Controls */}
          <div className="top-actions">
            <div className="view-switcher" role="tablist" aria-label="地圖視圖切換">
              <button
                id="btn-view-map"
                type="button"
                role="tab"
                aria-selected={viewMode === 'map'}
                className={viewMode === 'map' ? 'is-active' : ''}
                onClick={() => setViewMode('map')}
              >
                <MapIcon size={15} />
                <span>真實地圖</span>
              </button>
              <button
                id="btn-view-schematic"
                type="button"
                role="tab"
                aria-selected={viewMode === 'schematic'}
                className={viewMode === 'schematic' ? 'is-active' : ''}
                onClick={() => setViewMode('schematic')}
              >
                <TrainFront size={15} />
                <span>地鐵路線圖</span>
              </button>
            </div>

            <button
              id="btn-toggle-gps"
              type="button"
              className={`route-toggle-btn gps-toggle-btn ${gpsStatus === 'active' ? 'is-active' : ''}`}
              onClick={handleRequestGps}
              title="GPS 定位並尋找最近地鐵站與巴士站"
            >
              {gpsStatus === 'locating' ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <Crosshair size={16} />
              )}
              <span>GPS 定位</span>
            </button>

            <button
              id="btn-toggle-bus"
              type="button"
              className={`route-toggle-btn bus-toggle-btn ${busOpen ? 'is-active' : ''}`}
              onClick={() => setBusOpen((v) => !v)}
            >
              <Bus size={16} />
              <span>巴士表</span>
              {activeBusRoute && (
                <span className="route-badge-dot">{activeBusRoute.number}</span>
              )}
            </button>

            <button
              id="btn-toggle-route"
              type="button"
              className={`route-toggle-btn ${routeOpen ? 'is-active' : ''}`}
              onClick={() => setRouteOpen((v) => !v)}
            >
              <Route size={16} />
              <span>路線規劃</span>
              {activeRoute && activeRoute.legs.length > 0 && (
                <span className="route-badge-dot">{activeRoute.totalMinutes}分</span>
              )}
            </button>
          </div>
        </div>

        {/* === SUBWAY LINE FILTER BAR === */}
        <div className="filter-strip-row">
          <div className="line-filter-strip" role="group" aria-label="篩選地鐵路線">
            <button
              type="button"
              className={`line-pill all-pill ${activeLineFilter === null ? 'is-active' : ''}`}
              onClick={() => setActiveLineFilter(null)}
            >
              全線
            </button>
            {SEOUL_LINES.map((line) => {
              const isActive = activeLineFilter === line.id;
              return (
                <button
                  key={line.id}
                  type="button"
                  className={`line-pill ${isActive ? 'is-active' : ''}`}
                  style={
                    isActive
                      ? { backgroundColor: line.color, color: line.textColor, borderColor: line.color }
                      : undefined
                  }
                  onClick={() =>
                    setActiveLineFilter((prev) => (prev === line.id ? null : line.id))
                  }
                  title={`${line.nameZh} (${line.nameKo})`}
                >
                  <span
                    className="pill-dot"
                    style={{
                      backgroundColor: isActive ? line.textColor : line.color,
                    }}
                  />
                  <span>{line.code}</span>
                </button>
              );
            })}
          </div>

          {viewMode === 'map' && (
            <div className="poi-filter-strip" role="group" aria-label="篩選景點分類">
              {POI_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  className={`poi-pill ${activePoiCategory === cat.key ? 'is-active' : ''}`}
                  onClick={() => setActivePoiCategory(cat.key)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* === MAIN INTERACTIVE MAP / SCHEMATIC STAGE === */}
      <main className={`main-stage ${selected ? 'has-detail' : ''}`}>
        {viewMode === 'map' ? (
          <RealMapView
            activeLineFilter={activeLineFilter}
            activePoiCategory={activePoiCategory}
            pois={allPois}
            selectedStationId={selectedStationId}
            selectedPoiId={selectedPoiId}
            route={activeRoute}
            activeBusRoute={activeBusRoute}
            activeBusStopId={activeBusStopId}
            userLocation={userLocation}
            flyTarget={flyTarget}
            onSelectStation={(st) => handleSelectStation(st, true)}
            onSelectPoi={handleSelectPoi}
            onSelectBusStop={handleSelectBusStop}
          />
        ) : (
          <SchematicMapView
            activeLineFilter={activeLineFilter}
            selectedStationId={selectedStationId}
            route={activeRoute}
            focusStationId={focusStationId}
            onSelectStation={(st) => handleSelectStation(st, false)}
          />
        )}

        {/* Floating GPS Live Status & Nearest Subway / Bus Card */}
        {gpsBarOpen && (
          <div className="gps-status-bar" role="status" aria-label="GPS 定位與附近交通">
            <div className="gps-bar-head">
              <div className="gps-bar-title">
                <Crosshair size={15} />
                <strong>
                  {gpsStatus === 'locating'
                    ? '正在取得 GPS 定位…'
                    : userLocation?.isSimulated
                      ? `GPS 模擬定位：${userLocation.labelZh}`
                      : gpsStatus === 'active'
                        ? `GPS 已定位（精準度 ±${userLocation?.accuracy ?? 20}m）`
                        : 'GPS 定位提示'}
                </strong>
              </div>
              <button
                type="button"
                className="clear-mini-btn"
                onClick={handleStopGps}
                aria-label="關閉 GPS 定位"
              >
                <X size={15} />
              </button>
            </div>

            {gpsError && <div className="gps-msg">{gpsError}</div>}

            {nearestTransit && (
              <div className="gps-nearest-grid">
                <button
                  type="button"
                  className="gps-near-card"
                  onClick={() => handleSelectStation(nearestTransit.subway.station, true)}
                >
                  <TrainFront size={15} className="gps-near-icon subway" />
                  <div className="gps-near-info">
                    <span>最近地鐵 · {Math.round(nearestTransit.subway.distanceKm * 1000)}m（步 {nearestTransit.subway.walkMinutes}分）</span>
                    <strong>
                      {nearestTransit.subway.station.nameZh}站{' '}
                      <small>{nearestTransit.subway.station.nameKo}역</small>
                    </strong>
                  </div>
                </button>

                <button
                  type="button"
                  className="gps-near-card"
                  onClick={() => handleSelectBusStop(nearestTransit.bus.stop)}
                >
                  <Bus size={15} className="gps-near-icon bus" />
                  <div className="gps-near-info">
                    <span>最近巴士站 · {nearestTransit.bus.stop.arsId}（步 {nearestTransit.bus.walkMinutes}分）</span>
                    <strong>
                      {nearestTransit.bus.stop.nameZh}{' '}
                      <small>{nearestTransit.bus.stop.nameKo}</small>
                    </strong>
                  </div>
                </button>

                <button
                  type="button"
                  className="gps-route-start-btn"
                  onClick={() => handleSetRouteStart(nearestTransit.subway.station.id)}
                >
                  <Navigation size={14} /> 從最近車站出發
                </button>
              </div>
            )}

            {(gpsStatus === 'outside' || gpsStatus === 'error' || userLocation?.isSimulated) && (
              <div className="gps-sim-row">
                <span>體驗首爾即時 GPS：</span>
                <button
                  type="button"
                  onClick={() => handleSimulateSeoulGps('明洞主街', 126.9847, 37.5632)}
                >
                  模擬明洞
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulateSeoulGps('弘大9號出口', 126.9237, 37.5561)}
                >
                  模擬弘大
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulateSeoulGps('聖水洞咖啡街', 127.0558, 37.5432)}
                >
                  模擬聖水
                </button>
              </div>
            )}
          </div>
        )}

        {/* Bus Routes & Stops Bilingual Directory Table */}
        {busOpen && (
          <BusDirectoryPanel
            activeBusRouteId={activeBusRoute?.id ?? null}
            activeBusStopId={activeBusStopId}
            onSelectBusRoute={handleSelectBusRoute}
            onSelectBusStop={handleSelectBusStop}
            onSelectStation={(st) => {
              setBusOpen(false);
              handleSelectStation(st, true);
            }}
            onOpenTaxiCard={setTaxiCard}
            onClose={() => setBusOpen(false)}
          />
        )}

        {/* Route Planner Side Panel */}
        {routeOpen && (
          <RoutePanel
            fromStationId={fromStationId}
            toStationId={toStationId}
            routeMode={routeMode}
            route={activeRoute}
            onChangeFrom={setFromStationId}
            onChangeTo={setToStationId}
            onSwap={handleSwapRoute}
            onChangeMode={setRouteMode}
            onSelectStation={(st) => handleSelectStation(st, true)}
            onClose={handleCloseRoute}
          />
        )}

        {/* Bilingual Station / POI Detail Card */}
        {selected && (
          <DetailCard
            entity={selected}
            viewMode={viewMode}
            onClose={() => setSelected(null)}
            onSetRouteStart={handleSetRouteStart}
            onSetRouteEnd={handleSetRouteEnd}
            onSwitchViewToStation={handleSwitchViewToStation}
            onSelectStation={(st) => handleSelectStation(st, true)}
            onSelectPoi={handleSelectPoi}
            onOpenTaxiCard={setTaxiCard}
          />
        )}
      </main>

      {/* === MOBILE BOTTOM NAVIGATION BAR (<= 860px) === */}
      <nav className="mobile-bottom-nav" aria-label="手機版主選單">
        <button
          type="button"
          className={viewMode === 'map' && !busOpen && !routeOpen ? 'is-active' : ''}
          onClick={() => {
            setViewMode('map');
            setBusOpen(false);
            setRouteOpen(false);
          }}
        >
          <MapIcon size={19} />
          <span>真實地圖</span>
        </button>

        <button
          type="button"
          className={viewMode === 'schematic' && !busOpen && !routeOpen ? 'is-active' : ''}
          onClick={() => {
            setViewMode('schematic');
            setBusOpen(false);
            setRouteOpen(false);
          }}
        >
          <TrainFront size={19} />
          <span>地鐵圖</span>
        </button>

        <button
          type="button"
          className={routeOpen ? 'is-active' : ''}
          onClick={() => {
            const next = !routeOpen;
            setRouteOpen(next);
            if (next) {
              setBusOpen(false);
              setSelected(null);
            }
          }}
        >
          <span className="mob-nav-icon-wrap">
            <Route size={19} />
            {activeRoute && activeRoute.legs.length > 0 && (
              <em className="mob-nav-badge">{activeRoute.totalMinutes}分</em>
            )}
          </span>
          <span>路線規劃</span>
        </button>

        <button
          type="button"
          className={busOpen ? 'is-active' : ''}
          onClick={() => {
            const next = !busOpen;
            setBusOpen(next);
            if (next) {
              setRouteOpen(false);
              setSelected(null);
            }
          }}
        >
          <span className="mob-nav-icon-wrap">
            <Bus size={19} />
            {activeBusRoute && <em className="mob-nav-badge bus">{activeBusRoute.number}</em>}
          </span>
          <span>巴士表</span>
        </button>

        <button
          type="button"
          className={gpsStatus === 'active' || gpsBarOpen ? 'is-active gps' : ''}
          onClick={() => {
            setBusOpen(false);
            setRouteOpen(false);
            handleRequestGps();
          }}
        >
          {gpsStatus === 'locating' ? <Loader2 size={19} className="spin" /> : <Crosshair size={19} />}
          <span>GPS</span>
        </button>
      </nav>

      {/* Full-Screen Korean Taxi / Asking Card Modal */}
      {taxiCard && (
        <TaxiCardModal
          {...taxiCard}
          onClose={() => setTaxiCard(null)}
        />
      )}
    </div>
  );
}

export default App;
