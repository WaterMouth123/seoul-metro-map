import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  ChevronUp,
  Clock,
  Repeat,
  Route,
  Sparkles,
  X,
} from 'lucide-react';
import { LINE_MAP } from '../data/seoulLines';
import { STATION_MAP } from '../data/seoulStations';
import type { RouteResult, Station } from '../types';
import { searchLocal } from '../utils/search';

interface RoutePanelProps {
  fromStationId: string | null;
  toStationId: string | null;
  routeMode: 'fastest' | 'fewest-transfers';
  route: RouteResult | null;
  onChangeFrom: (id: string | null) => void;
  onChangeTo: (id: string | null) => void;
  onSwap: () => void;
  onChangeMode: (mode: 'fastest' | 'fewest-transfers') => void;
  onSelectStation: (st: Station) => void;
  onClose: () => void;
}

const PRESET_TRIPS = [
  { label: '仁川機場T1 → 弘大', from: 'incheon-t1', to: 'hongik' },
  { label: '明洞 → 聖水洞', from: 'myeongdong', to: 'seongsu' },
  { label: '弘大 → 蠶室樂天塔', from: 'hongik', to: 'jamsil' },
  { label: '景福宮 → 汝矣島現代', from: 'gyeongbokgung', to: 'yeouido' },
];

export const RoutePanel: React.FC<RoutePanelProps> = ({
  fromStationId,
  toStationId,
  routeMode,
  route,
  onChangeFrom,
  onChangeTo,
  onSwap,
  onChangeMode,
  onSelectStation,
  onClose,
}) => {
  const [activeField, setActiveField] = useState<'from' | 'to' | null>(null);
  const [fieldQuery, setFieldQuery] = useState('');
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});

  const fromSt = fromStationId ? STATION_MAP[fromStationId] : null;
  const toSt = toStationId ? STATION_MAP[toStationId] : null;

  const pickerResults = useMemo(() => {
    if (!activeField) return { stations: [], pois: [] };
    return searchLocal(fieldQuery);
  }, [activeField, fieldQuery]);

  const handlePickStation = (stId: string) => {
    if (activeField === 'from') onChangeFrom(stId);
    if (activeField === 'to') onChangeTo(stId);
    setActiveField(null);
    setFieldQuery('');
  };

  const estimatedFare = useMemo(() => {
    if (!route || route.totalStops === 0) return null;
    const usesArexAirport =
      route.allStationIds.includes('incheon-t1') || route.allStationIds.includes('incheon-t2');
    const usesDx = route.legs.some((l) => l.lineId === 'DX');
    let base = 1400;
    if (route.totalStops > 12) base += 200;
    else if (route.totalStops > 7) base += 100;
    if (usesDx) base += 1000;
    if (usesArexAirport) return '₩4,150–₩4,750（直達車 ₩11,000）';
    return `約 ₩${base.toLocaleString()}（T-money）`;
  }, [route]);

  return (
    <aside className="route-panel" aria-label="首爾地鐵路線規劃">
      <div className="route-panel-head">
        <div className="route-title">
          <Route size={17} />
          <span>地鐵路線規劃</span>
          <small>경로 탐색</small>
        </div>
        <button type="button" className="icon-close-btn" onClick={onClose} aria-label="關閉路線規劃">
          <X size={18} />
        </button>
      </div>

      {/* Start / End Inputs */}
      <div className="route-inputs-wrap">
        <div className="route-inputs-col">
          <div className={`route-field ${activeField === 'from' ? 'is-focused' : ''}`}>
            <span className="field-dot start" />
            <input
              type="text"
              placeholder="輸入起點車站或景點（繁中／韓文）"
              value={
                activeField === 'from'
                  ? fieldQuery
                  : fromSt
                    ? `${fromSt.nameZh}站 · ${fromSt.nameKo}`
                    : ''
              }
              onFocus={() => {
                setActiveField('from');
                setFieldQuery('');
              }}
              onChange={(e) => setFieldQuery(e.target.value)}
            />
            {fromSt && activeField !== 'from' && (
              <button
                type="button"
                className="clear-mini-btn"
                onClick={() => onChangeFrom(null)}
                aria-label="清除起點"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className={`route-field ${activeField === 'to' ? 'is-focused' : ''}`}>
            <span className="field-dot end" />
            <input
              type="text"
              placeholder="輸入終點車站或景點（繁中／韓文）"
              value={
                activeField === 'to'
                  ? fieldQuery
                  : toSt
                    ? `${toSt.nameZh}站 · ${toSt.nameKo}`
                    : ''
              }
              onFocus={() => {
                setActiveField('to');
                setFieldQuery('');
              }}
              onChange={(e) => setFieldQuery(e.target.value)}
            />
            {toSt && activeField !== 'to' && (
              <button
                type="button"
                className="clear-mini-btn"
                onClick={() => onChangeTo(null)}
                aria-label="清除終點"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          className="swap-route-btn"
          onClick={onSwap}
          title="對調起點與終點"
          aria-label="對調起點與終點"
        >
          <ArrowDownUp size={16} />
        </button>
      </div>

      {/* Inline Picker Dropdown */}
      {activeField && (
        <div className="route-picker-dropdown">
          {pickerResults.stations.length > 0 && (
            <div className="picker-group">
              <div className="picker-group-label">地鐵站 · 지하철역</div>
              {pickerResults.stations.slice(0, 6).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className="picker-item"
                  onClick={() => handlePickStation(st.id)}
                >
                  <div className="picker-badges">
                    {st.lines.slice(0, 3).map((lid) => (
                      <span
                        key={lid}
                        className="mini-line-dot"
                        style={{
                          backgroundColor: LINE_MAP[lid].color,
                          color: LINE_MAP[lid].textColor,
                        }}
                      >
                        {LINE_MAP[lid].code}
                      </span>
                    ))}
                  </div>
                  <span className="picker-zh">{st.nameZh}站</span>
                  <span className="picker-ko">{st.nameKo}</span>
                </button>
              ))}
            </div>
          )}

          {pickerResults.pois.length > 0 && (
            <div className="picker-group">
              <div className="picker-group-label">熱門景點（自動配對最近車站）</div>
              {pickerResults.pois.slice(0, 4).map((p) => {
                const st = STATION_MAP[p.nearestStationId];
                if (!st) return null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="picker-item"
                    onClick={() => handlePickStation(st.id)}
                  >
                    <span className="picker-zh">{p.nameZh}</span>
                    <span className="picker-ko">→ {st.nameZh}站 ({st.nameKo})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Strategy Switch */}
      <div className="route-mode-tabs">
        <button
          type="button"
          className={routeMode === 'fastest' ? 'is-active' : ''}
          onClick={() => onChangeMode('fastest')}
        >
          <Clock size={14} /> 最短時間
        </button>
        <button
          type="button"
          className={routeMode === 'fewest-transfers' ? 'is-active' : ''}
          onClick={() => onChangeMode('fewest-transfers')}
        >
          <Repeat size={14} /> 最少轉乘
        </button>
      </div>

      {/* Preset Popular Trips when empty */}
      {!route && !activeField && (
        <div className="preset-trips">
          <div className="preset-label">
            <Sparkles size={13} /> 常用旅遊路線快查
          </div>
          <div className="preset-grid">
            {PRESET_TRIPS.map((trip) => (
              <button
                key={trip.label}
                type="button"
                className="preset-chip"
                onClick={() => {
                  onChangeFrom(trip.from);
                  onChangeTo(trip.to);
                }}
              >
                {trip.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Computed Route Result */}
      {route && (
        <div className="route-result-body">
          {route.legs.length === 0 ? (
            <div className="route-empty-note">起點同終點係同一個車站！</div>
          ) : (
            <>
              <div className="route-summary-bar">
                <div className="summary-metric">
                  <strong>{route.totalMinutes}</strong>
                  <span>分鐘</span>
                </div>
                <div className="summary-divider" />
                <div className="summary-metric">
                  <strong>{route.transfers}</strong>
                  <span>次轉乘</span>
                </div>
                <div className="summary-divider" />
                <div className="summary-metric">
                  <strong>{route.totalStops}</strong>
                  <span>個站</span>
                </div>
              </div>

              {estimatedFare && <div className="fare-line">參考車費：{estimatedFare}</div>}

              {/* Transit Legs Timeline */}
              <div className="route-legs">
                {route.legs.map((leg, idx) => {
                  const line = LINE_MAP[leg.lineId];
                  const startSt = STATION_MAP[leg.fromStationId];
                  const endSt = STATION_MAP[leg.toStationId];
                  const midStations = leg.stationIds.slice(1, -1);
                  const isExpanded = Boolean(expandedLegs[idx]);

                  return (
                    <div key={`${leg.lineId}-${idx}`} className="route-leg-item">
                      {idx > 0 && (
                        <div className="transfer-callout">
                          <Repeat size={13} />
                          <span>
                            在 <strong>{startSt?.nameZh}站 ({startSt?.nameKo})</strong> 轉乘{' '}
                            <b style={{ color: line.color }}>{line.nameZh}</b>
                          </span>
                        </div>
                      )}

                      <div className="leg-card">
                        <div
                          className="leg-color-rail"
                          style={{ backgroundColor: line.color }}
                        />
                        <div className="leg-content">
                          <button
                            type="button"
                            className="leg-station-row"
                            onClick={() => startSt && onSelectStation(startSt)}
                          >
                            <span
                              className="mini-line-dot"
                              style={{ backgroundColor: line.color, color: line.textColor }}
                            >
                              {line.code}
                            </span>
                            <strong>{startSt?.nameZh}站</strong>
                            <span className="leg-ko">{startSt?.nameKo}역</span>
                          </button>

                          {/* Platform Direction Box (Bilingual!) */}
                          <div className="leg-direction-box">
                            <div className="dir-zh">{leg.directionZh}</div>
                            <div className="dir-ko">{leg.directionKo}</div>
                            <div className="leg-meta-row">
                              <span>
                                搭 {leg.stops} 站 · 約 {leg.minutes} 分鐘
                              </span>
                              {leg.isExpress && (
                                <span className="leg-express-pill">
                                  {leg.lineId === 'AREX' ? '可搭直達車 직통' : '可搭急行 급행'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Expandable intermediate stops */}
                          {midStations.length > 0 && (
                            <div className="mid-stops-wrap">
                              <button
                                type="button"
                                className="mid-stops-toggle"
                                onClick={() =>
                                  setExpandedLegs((prev) => ({ ...prev, [idx]: !prev[idx] }))
                                }
                              >
                                {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                <span>
                                  {isExpanded
                                    ? '收合途經車站'
                                    : `展開途經 ${midStations.length} 個車站`}
                                </span>
                              </button>
                              {isExpanded && (
                                <ul className="mid-stops-list">
                                  {midStations.map((midId) => {
                                    const ms = STATION_MAP[midId];
                                    if (!ms) return null;
                                    return (
                                      <li key={midId}>
                                        <button
                                          type="button"
                                          onClick={() => onSelectStation(ms)}
                                        >
                                          <span>{ms.nameZh}</span>
                                          <small>{ms.nameKo}</small>
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            className="leg-station-row is-end"
                            onClick={() => endSt && onSelectStation(endSt)}
                          >
                            <span
                              className="mini-line-dot"
                              style={{ backgroundColor: line.color, color: line.textColor }}
                            >
                              {idx === route.legs.length - 1 ? '終' : '轉'}
                            </span>
                            <strong>{endSt?.nameZh}站</strong>
                            <span className="leg-ko">{endSt?.nameKo}역</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
};
