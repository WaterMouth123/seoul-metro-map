import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CarTaxiFront,
  Check,
  Copy,
  ExternalLink,
  Footprints,
  Map as MapIcon,
  MapPin,
  Navigation,
  TrainFront,
  X,
} from 'lucide-react';
import { LINE_MAP } from '../data/seoulLines';
import { POI_CATEGORY_META, SEOUL_POIS } from '../data/seoulPois';
import { STATION_MAP } from '../data/seoulStations';
import type { Poi, SelectedEntity, Station, ViewMode } from '../types';

interface DetailCardProps {
  entity: SelectedEntity;
  viewMode: ViewMode;
  onClose: () => void;
  onSetRouteStart: (stationId: string) => void;
  onSetRouteEnd: (stationId: string) => void;
  onSwitchViewToStation: (station: Station, targetView: ViewMode) => void;
  onSelectStation: (station: Station) => void;
  onSelectPoi: (poi: Poi) => void;
  onOpenTaxiCard: (data: {
    nameZh: string;
    nameKo: string;
    nameEn: string;
    subNoteZh?: string;
    subNoteKo?: string;
    isStation: boolean;
  }) => void;
}

function buildNavUrls(nameKo: string, lng: number, lat: number) {
  const q = encodeURIComponent(nameKo);
  return {
    naver: `https://map.naver.com/p/search/${q}`,
    kakao: `https://map.kakao.com/link/map/${q},${lat},${lng}`,
    google: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
  };
}

export const DetailCard: React.FC<DetailCardProps> = ({
  entity,
  viewMode,
  onClose,
  onSetRouteStart,
  onSetRouteEnd,
  onSwitchViewToStation,
  onSelectStation,
  onSelectPoi,
  onOpenTaxiCard,
}) => {
  const [copied, setCopied] = useState(false);

  const nearbyPois = useMemo(() => {
    if (entity.type !== 'station') return [];
    return SEOUL_POIS.filter((p) => p.nearestStationId === entity.station.id);
  }, [entity]);

  const handleCopy = async (text: string) => {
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
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (entity.type === 'station') {
    const st = entity.station;
    const koreanLabel = st.nameKo.endsWith('역') ? st.nameKo : `${st.nameKo}역`;
    const urls = buildNavUrls(koreanLabel, st.lng, st.lat);

    return (
      <aside className="detail-card" aria-label="車站雙語詳情">
        <div className="detail-header">
          <div className="detail-badges">
            {st.lines.map((lid) => {
              const line = LINE_MAP[lid];
              const code = st.codes[lid];
              return (
                <span
                  key={lid}
                  className="line-code-pill"
                  style={{ backgroundColor: line.color, color: line.textColor }}
                >
                  <span>{line.nameZh}</span>
                  {code && <span className="pill-num">{code}</span>}
                </span>
              );
            })}
            {st.expressLines && st.expressLines.length > 0 && (
              <span className="express-tag">急行停靠 급행</span>
            )}
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="關閉詳情">
            <X size={18} />
          </button>
        </div>

        <div className="detail-title-block">
          <h2 className="detail-zh">{st.nameZh}站</h2>
          <div className="detail-ko-row">
            <span className="detail-ko">{koreanLabel}</span>
            <span className="detail-en">{st.nameEn}</span>
          </div>
        </div>

        {st.exitTipZh && (
          <div className="bilingual-tip-box">
            <div className="tip-zh">{st.exitTipZh}</div>
            {st.exitTipKo && <div className="tip-ko">{st.exitTipKo}</div>}
          </div>
        )}

        {/* Route & View Quick Actions */}
        <div className="detail-action-grid">
          <button
            type="button"
            className="action-btn primary-start"
            onClick={() => onSetRouteStart(st.id)}
          >
            <Navigation size={15} />
            <span>設為起點</span>
          </button>
          <button
            type="button"
            className="action-btn primary-end"
            onClick={() => onSetRouteEnd(st.id)}
          >
            <MapPin size={15} />
            <span>設為終點</span>
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => handleCopy(koreanLabel)}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? '已複製韓文' : '複製韓文'}</span>
          </button>
          <button
            type="button"
            className="action-btn taxi-accent"
            onClick={() =>
              onOpenTaxiCard({
                nameZh: `${st.nameZh}站`,
                nameKo: koreanLabel,
                nameEn: st.nameEn,
                subNoteZh: st.exitTipZh,
                subNoteKo: st.exitTipKo,
                isStation: true,
              })
            }
          >
            <CarTaxiFront size={15} />
            <span>畀司機睇</span>
          </button>
        </div>

        <button
          type="button"
          className="view-sync-btn"
          onClick={() => onSwitchViewToStation(st, viewMode === 'map' ? 'schematic' : 'map')}
        >
          {viewMode === 'map' ? <TrainFront size={15} /> : <MapIcon size={15} />}
          <span>
            {viewMode === 'map' ? '切換至簡化地鐵路線圖定位' : '切換至真實地圖查看周邊景點'}
          </span>
          <ArrowRight size={14} />
        </button>

        {/* Nearby Curated POIs */}
        {nearbyPois.length > 0 && (
          <div className="nearby-section">
            <div className="section-mini-title">
              <span>周邊熱門景點 · 주변 명소</span>
              <span className="count-chip">{nearbyPois.length}</span>
            </div>
            <div className="nearby-list">
              {nearbyPois.map((p) => {
                const meta = POI_CATEGORY_META[p.category];
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="nearby-poi-item"
                    onClick={() => onSelectPoi(p)}
                  >
                    <span className="nearby-dot" style={{ backgroundColor: meta.color }} />
                    <div className="nearby-text">
                      <div className="nearby-zh">{p.nameZh}</div>
                      <div className="nearby-ko">{p.nameKo}</div>
                    </div>
                    <span className="walk-pill">
                      <Footprints size={12} /> {p.walkMinutes}分
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* External Map Links */}
        <div className="external-links-row">
          <a href={urls.naver} target="_blank" rel="noreferrer" className="ext-link naver">
            Naver Map <ExternalLink size={12} />
          </a>
          <a href={urls.kakao} target="_blank" rel="noreferrer" className="ext-link kakao">
            KakaoMap <ExternalLink size={12} />
          </a>
          <a href={urls.google} target="_blank" rel="noreferrer" className="ext-link google">
            Google Maps <ExternalLink size={12} />
          </a>
        </div>
      </aside>
    );
  }

  // === POI DETAIL ===
  const poi = entity.poi;
  const meta = POI_CATEGORY_META[poi.category];
  const nearestSt = STATION_MAP[poi.nearestStationId];
  const urls = buildNavUrls(poi.nameKo, poi.lng, poi.lat);

  return (
    <aside className="detail-card" aria-label="景點雙語詳情">
      <div className="detail-header">
        <div className="detail-badges">
          <span
            className="poi-cat-pill"
            style={{ backgroundColor: meta.bg, color: meta.color, borderColor: `${meta.color}33` }}
          >
            {meta.labelZh} · {meta.labelKo}
          </span>
          <span className="district-pill">
            {poi.districtZh} {poi.districtKo}
          </span>
          {poi.isOsmResult && <span className="osm-pill">OSM 即時搜尋</span>}
        </div>
        <button type="button" className="icon-close-btn" onClick={onClose} aria-label="關閉詳情">
          <X size={18} />
        </button>
      </div>

      <div className="detail-title-block">
        <h2 className="detail-zh">{poi.nameZh}</h2>
        <div className="detail-ko-row">
          <span className="detail-ko">{poi.nameKo}</span>
          {poi.nameEn !== poi.nameKo && <span className="detail-en">{poi.nameEn}</span>}
        </div>
      </div>

      <p className="poi-description">{poi.descriptionZh}</p>

      {/* Nearest Station & Exit Box */}
      {nearestSt && (
        <div className="nearest-station-box">
          <div className="nearest-top">
            <span className="nearest-label">最近地鐵站與出口 · 가까운 역</span>
            <span className="walk-pill">
              <Footprints size={12} /> 步行約 {poi.walkMinutes} 分鐘
            </span>
          </div>
          <button
            type="button"
            className="nearest-station-btn"
            onClick={() => onSelectStation(nearestSt)}
          >
            <div className="ns-badges">
              {nearestSt.lines.map((lid) => {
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
            <div className="ns-names">
              <strong>{nearestSt.nameZh}站</strong>
              <span>{nearestSt.nameKo}역</span>
            </div>
            <ArrowRight size={14} className="ns-arrow" />
          </button>
          <div className="exit-note-lines">
            <div>{poi.exitNoteZh}</div>
            <small>{poi.exitNoteKo}</small>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="detail-action-grid">
        {nearestSt && (
          <>
            <button
              type="button"
              className="action-btn primary-start"
              onClick={() => onSetRouteStart(nearestSt.id)}
            >
              <Navigation size={15} />
              <span>從此出發</span>
            </button>
            <button
              type="button"
              className="action-btn primary-end"
              onClick={() => onSetRouteEnd(nearestSt.id)}
            >
              <MapPin size={15} />
              <span>搭地鐵去這</span>
            </button>
          </>
        )}
        <button
          type="button"
          className="action-btn"
          onClick={() => handleCopy(poi.nameKo)}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          <span>{copied ? '已複製韓文' : '複製韓文'}</span>
        </button>
        <button
          type="button"
          className="action-btn taxi-accent"
          onClick={() =>
            onOpenTaxiCard({
              nameZh: poi.nameZh,
              nameKo: poi.nameKo,
              nameEn: poi.nameEn,
              subNoteZh: `${poi.districtZh} · ${poi.exitNoteZh}`,
              subNoteKo: `${poi.districtKo} · ${poi.exitNoteKo}`,
              isStation: false,
            })
          }
        >
          <CarTaxiFront size={15} />
          <span>畀司機睇</span>
        </button>
      </div>

      {/* External Map Links */}
      <div className="external-links-row">
        <a href={urls.naver} target="_blank" rel="noreferrer" className="ext-link naver">
          Naver Map <ExternalLink size={12} />
        </a>
        <a href={urls.kakao} target="_blank" rel="noreferrer" className="ext-link kakao">
          KakaoMap <ExternalLink size={12} />
        </a>
        <a href={urls.google} target="_blank" rel="noreferrer" className="ext-link google">
          Google Maps <ExternalLink size={12} />
        </a>
      </div>
    </aside>
  );
};
