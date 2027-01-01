import { SEOUL_POIS } from '../data/seoulPois';
import { SEOUL_STATIONS } from '../data/seoulStations';
import type { Poi, Station } from '../types';
import { findNearestStation } from './routing';

/** Normalize common Simplified/Traditional Chinese variants so HK/TW/Mainland queries all match */
const CHAR_NORMALIZE_MAP: Record<string, string> = {
  首: '首',
  尔: '爾',
  东: '東',
  门: '門',
  汉: '漢',
  岛: '島',
  厅: '廳',
  钟: '鐘',
  广: '廣',
  场: '場',
  馆: '館',
  乐: '樂',
  园: '園',
  区: '區',
  国: '國',
  际: '際',
  机: '機',
  厦: '廈',
  楼: '樓',
  车: '車',
  铁: '鐵',
  线: '線',
  号: '號',
  站: '站',
  街: '街',
  路: '路',
  桥: '橋',
  华: '華',
  历: '歷',
  会: '會',
  贤: '賢',
  议: '議',
  综: '綜',
  运: '運',
  动: '動',
  蚕: '蠶',
  压: '壓',
  鸥: '鷗',
  罗: '羅',
  奥: '奧',
  圣: '聖',
  丽: '麗',
  宫: '宮',
  庙: '廟',
  庆: '慶',
  龙: '龍',
  鹭: '鷺',
  津: '津',
  永: '永',
  浦: '浦',
  渔: '漁',
  产: '產',
  书: '書',
  图: '圖',
  万: '萬',
  来: '來',
  网: '網',
  红: '紅',
  绿: '綠',
  蓝: '藍',
  黄: '黃',
  黑: '黑',
  白: '白',
  风: '風',
  云: '雲',
  电: '電',
  视: '視',
  台: '台',
  臺: '台',
  灣: '灣',
  湾: '灣',
  观: '觀',
  景: '景',
  点: '點',
  店: '店',
  买: '買',
  卖: '賣',
  饭: '飯',
  面: '麵',
  鸡: '雞',
  猪: '豬',
  鱼: '魚',
  蟹: '蟹',
  酒: '酒',
  茶: '茶',
  药: '藥',
  发: '發',
  达: '達',
  进: '進',
  出: '出',
  关: '關',
  开: '開',
  边: '邊',
  对: '對',
  译: '譯',
  韩: '韓',
  体: '體',
  实: '實',
  现: '現',
  旧: '舊',
  剧: '劇',
  院: '院',
  学: '學',
  大: '大',
  钟路: '鐘路',
};

export function normalizeQuery(input: string): string {
  const lower = input.trim().toLowerCase().replace(/\s+/g, '');
  let out = '';
  for (const ch of lower) {
    out += CHAR_NORMALIZE_MAP[ch] ?? ch;
  }
  return out;
}

export interface LocalSearchResults {
  stations: Station[];
  pois: Poi[];
}

export function searchLocal(query: string): LocalSearchResults {
  const q = normalizeQuery(query);
  if (!q) {
    return {
      stations: SEOUL_STATIONS.filter((s) => s.major).slice(0, 8),
      pois: SEOUL_POIS.slice(0, 8),
    };
  }

  const scoredStations: { station: Station; score: number }[] = [];
  for (const st of SEOUL_STATIONS) {
    const zh = normalizeQuery(st.nameZh);
    const ko = normalizeQuery(st.nameKo);
    const en = normalizeQuery(st.nameEn);
    const codes = Object.values(st.codes)
      .filter(Boolean)
      .map((c) => normalizeQuery(String(c)));
    const aliases = (st.aliases ?? []).map(normalizeQuery);

    let score = 0;
    if (zh === q || ko === q || codes.includes(q)) score = 100;
    else if (zh.startsWith(q) || ko.startsWith(q) || en.startsWith(q)) score = 85;
    else if (aliases.some((a) => a === q)) score = 80;
    else if (zh.includes(q) || ko.includes(q) || en.includes(q)) score = 65;
    else if (codes.some((c) => c.includes(q))) score = 60;
    else if (aliases.some((a) => a.includes(q))) score = 55;
    else if (st.exitTipZh && normalizeQuery(st.exitTipZh).includes(q)) score = 40;

    if (score > 0) {
      if (st.major) score += 5;
      scoredStations.push({ station: st, score });
    }
  }

  const scoredPois: { poi: Poi; score: number }[] = [];
  for (const poi of SEOUL_POIS) {
    const zh = normalizeQuery(poi.nameZh);
    const ko = normalizeQuery(poi.nameKo);
    const en = normalizeQuery(poi.nameEn);
    const distZh = normalizeQuery(poi.districtZh);
    const distKo = normalizeQuery(poi.districtKo);
    const aliases = (poi.aliases ?? []).map(normalizeQuery);

    let score = 0;
    if (zh === q || ko === q) score = 100;
    else if (zh.startsWith(q) || ko.startsWith(q) || en.startsWith(q)) score = 85;
    else if (aliases.some((a) => a === q)) score = 80;
    else if (zh.includes(q) || ko.includes(q) || en.includes(q)) score = 65;
    else if (aliases.some((a) => a.includes(q))) score = 58;
    else if (distZh.includes(q) || distKo.includes(q)) score = 42;
    else if (normalizeQuery(poi.descriptionZh).includes(q)) score = 35;

    if (score > 0) {
      scoredPois.push({ poi, score });
    }
  }

  scoredStations.sort((a, b) => b.score - a.score);
  scoredPois.sort((a, b) => b.score - a.score);

  return {
    stations: scoredStations.slice(0, 12).map((x) => x.station),
    pois: scoredPois.slice(0, 12).map((x) => x.poi),
  };
}

/** Korean district -> Traditional Chinese mapping for OSM results */
const DISTRICT_KO_TO_ZH: Record<string, string> = {
  종로구: '鐘路區',
  중구: '中區',
  용산구: '龍山區',
  성동구: '城東區',
  광진구: '廣津區',
  동대문구: '東大門區',
  중랑구: '中浪區',
  성북구: '城北區',
  강북구: '江北區',
  도봉구: '道峰區',
  노원구: '蘆原區',
  은평구: '恩平區',
  서대문구: '西大門區',
  마포구: '麻浦區',
  양천구: '陽川區',
  강서구: '江西區',
  구로구: '九老區',
  금천구: '衿川區',
  영등포구: '永登浦區',
  동작구: '銅雀區',
  관악구: '冠岳區',
  서초구: '瑞草區',
  강남구: '江南區',
  송파구: '松坡區',
  강동구: '江東區',
};

function guessCategoryFromOsm(osmClass?: string, osmType?: string): Poi['category'] {
  if (osmType === 'cafe' || osmType === 'coffee_shop' || osmType === 'bakery') return 'cafe';
  if (osmClass === 'shop' || osmType === 'mall' || osmType === 'department_store') return 'shopping';
  if (osmType === 'restaurant' || osmType === 'fast_food' || osmType === 'marketplace') return 'food';
  if (osmClass === 'leisure' || osmType === 'park' || osmType === 'garden') return 'nature';
  if (osmClass === 'aeroway' || osmType === 'station') return 'transport';
  return 'landmark';
}

/**
 * Query free OpenStreetMap Nominatim API (bounded to Seoul Metropolitan area)
 * Extracts Traditional Chinese & Korean names and calculates nearest Seoul subway station.
 */
export async function searchOpenStreetMapSeoul(query: string, signal?: AbortSignal): Promise<Poi[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    q: trimmed,
    format: 'jsonv2',
    addressdetails: '1',
    namedetails: '1',
    extratags: '1',
    limit: '8',
    bounded: '1',
    viewbox: '126.35,37.72,127.25,37.38',
    countrycodes: 'kr',
    'accept-language': 'zh-Hant,zh-TW,zh,ko,en',
  });

  const resp = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!resp.ok) {
    throw new Error(`OSM search HTTP ${resp.status}`);
  }

  const items: Array<{
    place_id: number;
    lat: string;
    lon: string;
    class?: string;
    type?: string;
    display_name?: string;
    name?: string;
    namedetails?: Record<string, string>;
    address?: Record<string, string>;
  }> = await resp.json();

  return items.map((item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const nd = item.namedetails ?? {};
    const nameKo = nd['name:ko'] || nd.name || item.name || trimmed;
    const nameZh =
      nd['name:zh-Hant'] ||
      nd['name:zh-TW'] ||
      nd['name:zh-HK'] ||
      nd['name:zh'] ||
      item.name ||
      nameKo;
    const nameEn = nd['name:en'] || nd['name:ko-Latn'] || nameKo;

    const rawBorough =
      item.address?.borough || item.address?.suburb || item.address?.city_district || '';
    const districtKo = rawBorough || '서울특별시';
    const districtZh = DISTRICT_KO_TO_ZH[rawBorough] || '首爾特別市';

    const nearest = findNearestStation(lng, lat);

    return {
      id: `osm-${item.place_id}`,
      nameZh,
      nameKo,
      nameEn,
      category: guessCategoryFromOsm(item.class, item.type),
      districtZh,
      districtKo,
      descriptionZh: item.display_name || `${districtZh}（OpenStreetMap 即時搜尋地點）`,
      lng,
      lat,
      nearestStationId: nearest.station.id,
      exitNoteZh: `最近地鐵站：${nearest.station.nameZh}站（直線約 ${Math.round(nearest.distanceKm * 1000)}m）`,
      exitNoteKo: `가장 가까운 역: ${nearest.station.nameKo}역`,
      walkMinutes: nearest.walkMinutes,
      isOsmResult: true,
      addressKo: item.display_name,
    };
  });
}
