import React, { useMemo, useState } from 'react';
import {
  Bus,
  CarTaxiFront,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  MapPin,
  Search,
  TrainFront,
  X,
} from 'lucide-react';
import {
  BUS_CATEGORY_META,
  BUS_STOP_MAP,
  SEOUL_BUS_ROUTES,
  SEOUL_BUS_STOPS,
} from '../data/seoulBuses';
import { STATION_MAP } from '../data/seoulStations';
import type { BusCategory, BusRoute, BusStop, Station } from '../types';
import { normalizeQuery } from '../utils/search';

interface BusDirectoryPanelProps {
  activeBusRouteId: string | null;
  activeBusStopId: string | null;
  onSelectBusRoute: (route: BusRoute | null) => void;
  onSelectBusStop: (stop: BusStop) => void;
  onSelectStation: (station: Station) => void;
  onOpenTaxiCard: (data: {
    nameZh: string;
    nameKo: string;
    nameEn: string;
    subNoteZh?: string;
    subNoteKo?: string;
    isStation: boolean;
  }) => void;
  onClose: () => void;
}

const BUS_CATEGORIES: Array<{ key: BusCategory | 'all'; label: string }> = [
  { key: 'all', label: '全部路線' },
  { key: 'airport', label: '機場巴士' },
  { key: 'trunk', label: '幹線藍巴' },
  { key: 'branch', label: '支線綠巴' },
  { key: 'circular', label: '循環黃巴' },
  { key: 'village', label: '社區小巴' },
  { key: 'night', label: '深夜貓頭鷹' },
];

export const BusDirectoryPanel: React.FC<BusDirectoryPanelProps> = ({
  activeBusRouteId,
  activeBusStopId,
  onSelectBusRoute,
  onSelectBusStop,
  onSelectStation,
  onOpenTaxiCard,
  onClose,
}) => {
  const [tab, setTab] = useState<'routes' | 'stops'>('routes');
  const [categoryFilter, setCategoryFilter] = useState<BusCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(activeBusRouteId || 'bus-6001');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Map each bus stop -> routes serving it
  const routesByStop = useMemo(() => {
    const map: Record<string, BusRoute[]> = {};
    for (const r of SEOUL_BUS_ROUTES) {
      for (const sid of r.stopIds) {
        if (!map[sid]) map[sid] = [];
        if (!map[sid].some((x) => x.id === r.id)) {
          map[sid].push(r);
        }
      }
    }
    return map;
  }, []);

  const filteredRoutes = useMemo(() => {
    const q = normalizeQuery(search);
    return SEOUL_BUS_ROUTES.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!q) return true;
      const inRouteMeta =
        normalizeQuery(r.number).includes(q) ||
        normalizeQuery(r.nameZh).includes(q) ||
        normalizeQuery(r.nameKo).includes(q) ||
        normalizeQuery(r.highlightZh).includes(q);
      if (inRouteMeta) return true;
      return r.stopIds.some((sid) => {
        const st = BUS_STOP_MAP[sid];
        if (!st) return false;
        return (
          normalizeQuery(st.nameZh).includes(q) ||
          normalizeQuery(st.nameKo).includes(q) ||
          normalizeQuery(st.arsId).includes(q)
        );
      });
    });
  }, [categoryFilter, search]);

  const filteredStops = useMemo(() => {
    const q = normalizeQuery(search);
    return SEOUL_BUS_STOPS.filter((st) => {
      const serving = routesByStop[st.id] || [];
      if (categoryFilter !== 'all' && !serving.some((r) => r.category === categoryFilter)) {
        return false;
      }
      if (!q) return true;
      if (
        normalizeQuery(st.nameZh).includes(q) ||
        normalizeQuery(st.nameKo).includes(q) ||
        normalizeQuery(st.nameEn).includes(q) ||
        normalizeQuery(st.arsId).includes(q) ||
        normalizeQuery(st.districtZh).includes(q) ||
        normalizeQuery(st.districtKo).includes(q)
      ) {
        return true;
      }
      return serving.some((r) => normalizeQuery(r.number).includes(q));
    });
  }, [categoryFilter, search, routesByStop]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
  };

  const handleToggleRoute = (route: BusRoute) => {
    const isSame = expandedRouteId === route.id;
    setExpandedRouteId(isSame ? null : route.id);
    onSelectBusRoute(isSame && activeBusRouteId === route.id ? null : route);
  };

  return (
    <section className="bus-panel" aria-label="首爾巴士站與路線對譯表">
      {/* Header */}
      <div className="bus-panel-head">
        <div className="bus-panel-title">
          <Bus size={18} />
          <div>
            <h2>首爾巴士路線・站點對譯表</h2>
            <span>서울 버스 노선 및 정류장 표（含官方 5 位站牌號 ARS ID）</span>
          </div>
        </div>
        <button
          type="button"
          className="icon-close-btn"
          onClick={onClose}
          aria-label="關閉巴士表"
        >
          <X size={18} />
        </button>
      </div>

      {/* Tabs + Search */}
      <div className="bus-toolbar">
        <div className="bus-tabs" role="tablist">
          <button
            id="tab-bus-routes"
            type="button"
            role="tab"
            aria-selected={tab === 'routes'}
            className={tab === 'routes' ? 'is-active' : ''}
            onClick={() => setTab('routes')}
          >
            巴士路線表 ({filteredRoutes.length})
          </button>
          <button
            id="tab-bus-stops"
            type="button"
            role="tab"
            aria-selected={tab === 'stops'}
            className={tab === 'stops' ? 'is-active' : ''}
            onClick={() => setTab('stops')}
          >
            巴士站總表 ({filteredStops.length})
          </button>
        </div>

        <div className="bus-search-box">
          <Search size={14} />
          <input
            id="bus-table-search"
            type="text"
            placeholder="篩選車號（6002 / 01A / 472）、站名或站牌編號…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="清除篩選">
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="bus-cat-strip">
        {BUS_CATEGORIES.map((c) => {
          const isActive = categoryFilter === c.key;
          const meta = c.key === 'all' ? null : BUS_CATEGORY_META[c.key];
          return (
            <button
              key={c.key}
              type="button"
              className={`bus-cat-pill ${isActive ? 'is-active' : ''}`}
              style={
                isActive && meta
                  ? { backgroundColor: meta.color, borderColor: meta.color, color: '#fff' }
                  : undefined
              }
              onClick={() => setCategoryFilter(c.key)}
            >
              {meta && (
                <span
                  className="pill-dot"
                  style={{ backgroundColor: isActive ? '#fff' : meta.color }}
                />
              )}
              <span>{c.label}</span>
            </button>
          );
        })}

        {activeBusRouteId && (
          <button
            type="button"
            className="bus-clear-map-btn"
            onClick={() => onSelectBusRoute(null)}
          >
            <X size={12} /> 清除地圖路線
          </button>
        )}
      </div>

      {/* === TAB 1: BUS ROUTES TABLE === */}
      {tab === 'routes' && (
        <div className="bus-table-scroll">
          <table className="bus-data-table">
            <thead>
              <tr>
                <th style={{ width: '104px' }}>路線 / 類別</th>
                <th>行駛路線（繁體中文 / 한국어）</th>
                <th style={{ width: '132px' }}>班次與票價</th>
                <th style={{ width: '84px' }}>停靠站表</th>
              </tr>
            </thead>
            <tbody>
              {filteredRoutes.map((route) => {
                const meta = BUS_CATEGORY_META[route.category];
                const isExpanded = expandedRouteId === route.id;
                const isOnMap = activeBusRouteId === route.id;

                return (
                  <React.Fragment key={route.id}>
                    <tr
                      className={`bus-route-row ${isOnMap ? 'is-highlighted' : ''}`}
                      onClick={() => handleToggleRoute(route)}
                    >
                      <td>
                        <div className="bus-num-cell">
                          <span
                            className="bus-num-badge"
                            style={{ backgroundColor: meta.color }}
                          >
                            {route.number}
                          </span>
                          <span
                            className="bus-type-tag"
                            style={{ backgroundColor: meta.bg, color: meta.color }}
                          >
                            {meta.labelZh}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="bus-route-main">
                          <strong>{route.nameZh}</strong>
                          <span className="bus-ko-sub">{route.nameKo}</span>
                          <p className="bus-highlight-note">{route.highlightZh}</p>
                        </div>
                      </td>
                      <td>
                        <div className="bus-meta-cell">
                          <span>
                            <Clock size={11} /> {route.hoursZh}
                          </span>
                          <small>{route.intervalZh}</small>
                          <small className="bus-fare">{route.fareZh}</small>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`expand-stops-btn ${isExpanded ? 'is-open' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleRoute(route);
                          }}
                        >
                          <span>{route.stopIds.length} 站</span>
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bus-stops-detail-row">
                        <td colSpan={4}>
                          <div className="bus-subtable-wrap">
                            <div className="bus-subtable-head">
                              <span>
                                <strong>{route.number}</strong> 主要旅遊停靠站序表（點擊站點可於地圖即時定位）
                              </span>
                              <button
                                type="button"
                                className="show-route-map-btn"
                                onClick={() => onSelectBusRoute(route)}
                              >
                                <MapPin size={13} /> 在真實地圖顯示全線
                              </button>
                            </div>
                            <table className="bus-subtable">
                              <thead>
                                <tr>
                                  <th style={{ width: '40px' }}>序</th>
                                  <th style={{ width: '72px' }}>站牌號</th>
                                  <th>巴士站名（繁中 / 한국어）</th>
                                  <th>上下車提示</th>
                                  <th style={{ width: '112px' }}>操作</th>
                                </tr>
                              </thead>
                              <tbody>
                                {route.stopIds.map((sid, idx) => {
                                  const st = BUS_STOP_MAP[sid];
                                  if (!st) return null;
                                  const isStopActive = activeBusStopId === st.id;
                                  return (
                                    <tr
                                      key={`${route.id}-${sid}-${idx}`}
                                      className={isStopActive ? 'is-active-stop' : ''}
                                    >
                                      <td>
                                        <span
                                          className="stop-seq-dot"
                                          style={{ backgroundColor: meta.color }}
                                        >
                                          {idx + 1}
                                        </span>
                                      </td>
                                      <td>
                                        <code className="ars-code">{st.arsId}</code>
                                      </td>
                                      <td>
                                        <div className="sub-stop-name">
                                          <strong>{st.nameZh}</strong>
                                          <span>{st.nameKo}</span>
                                        </div>
                                      </td>
                                      <td className="sub-stop-tip">
                                        {st.tipZh && <div>{st.tipZh}</div>}
                                        {st.tipKo && <small>{st.tipKo}</small>}
                                      </td>
                                      <td>
                                        <div className="stop-row-actions">
                                          <button
                                            type="button"
                                            title="在真實地圖定位此巴士站"
                                            onClick={() => {
                                              onSelectBusRoute(route);
                                              onSelectBusStop(st);
                                            }}
                                          >
                                            <MapPin size={13} /> 定位
                                          </button>
                                          <button
                                            type="button"
                                            title="開啟韓文大字卡畀司機睇"
                                            onClick={() =>
                                              onOpenTaxiCard({
                                                nameZh: `${st.nameZh}（巴士站 ${st.arsId}）`,
                                                nameKo: st.nameKo,
                                                nameEn: st.nameEn,
                                                subNoteZh: `${route.number} 號巴士 · ${st.tipZh ?? ''}`,
                                                subNoteKo: `${route.number}번 버스 · 정류장 번호 ${st.arsId}`,
                                                isStation: false,
                                              })
                                            }
                                          >
                                            <CarTaxiFront size={13} />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {filteredRoutes.length === 0 && (
                <tr>
                  <td colSpan={4} className="bus-empty-cell">
                    找不到符合「{search}」嘅首爾巴士路線，試下輸入車號（如 6002、472、01A）或地名（明洞、弘大）。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* === TAB 2: BUS STOPS DIRECTORY TABLE === */}
      {tab === 'stops' && (
        <div className="bus-table-scroll">
          <table className="bus-data-table">
            <thead>
              <tr>
                <th style={{ width: '76px' }}>站牌號</th>
                <th>巴士站名（繁體中文 / 한국어）</th>
                <th>停靠巴士路線（點擊看全線）</th>
                <th style={{ width: '115px' }}>鄰近地鐵</th>
                <th style={{ width: '126px' }}>快捷工具</th>
              </tr>
            </thead>
            <tbody>
              {filteredStops.map((stop) => {
                const serving = routesByStop[stop.id] || [];
                const nearSubway = stop.nearestStationId
                  ? STATION_MAP[stop.nearestStationId]
                  : null;
                const isStopActive = activeBusStopId === stop.id;

                return (
                  <tr
                    key={stop.id}
                    className={isStopActive ? 'is-highlighted' : ''}
                  >
                    <td>
                      <code className="ars-code">{stop.arsId}</code>
                      <div className="stop-dist-mini">{stop.districtZh}</div>
                    </td>
                    <td>
                      <div className="sub-stop-name">
                        <strong>{stop.nameZh}</strong>
                        <span>{stop.nameKo}</span>
                        {stop.tipZh && <small className="stop-tip-inline">{stop.tipZh}</small>}
                      </div>
                    </td>
                    <td>
                      <div className="stop-routes-badges">
                        {serving.map((r) => {
                          const meta = BUS_CATEGORY_META[r.category];
                          return (
                            <button
                              key={r.id}
                              type="button"
                              className="mini-bus-badge"
                              style={{ backgroundColor: meta.color }}
                              title={`${r.number} · ${r.nameZh}`}
                              onClick={() => {
                                setTab('routes');
                                setExpandedRouteId(r.id);
                                onSelectBusRoute(r);
                              }}
                            >
                              {r.number}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td>
                      {nearSubway ? (
                        <button
                          type="button"
                          className="near-subway-chip"
                          onClick={() => onSelectStation(nearSubway)}
                        >
                          <TrainFront size={12} />
                          <span>{nearSubway.nameZh}站</span>
                        </button>
                      ) : (
                        <span className="muted-dash">—</span>
                      )}
                    </td>
                    <td>
                      <div className="stop-row-actions">
                        <button
                          type="button"
                          title="在地圖定位"
                          onClick={() => onSelectBusStop(stop)}
                        >
                          <MapPin size={13} />
                        </button>
                        <button
                          type="button"
                          title="複製韓文站名"
                          onClick={() => handleCopy(stop.id, stop.nameKo)}
                        >
                          {copiedId === stop.id ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                        <button
                          type="button"
                          title="畀司機睇大字卡"
                          onClick={() =>
                            onOpenTaxiCard({
                              nameZh: `${stop.nameZh}（站牌 ${stop.arsId}）`,
                              nameKo: stop.nameKo,
                              nameEn: stop.nameEn,
                              subNoteZh: stop.tipZh,
                              subNoteKo: `${stop.districtKo} · 정류장 번호 ${stop.arsId}`,
                              isStation: false,
                            })
                          }
                        >
                          <CarTaxiFront size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredStops.length === 0 && (
                <tr>
                  <td colSpan={5} className="bus-empty-cell">
                    找不到符合「{search}」嘅巴士站。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
