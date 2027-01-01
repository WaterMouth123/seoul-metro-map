export interface SeoulDistrictLabel {
  id: string;
  nameZh: string;
  nameKo: string;
  lng: number;
  lat: number;
}

export const SEOUL_DISTRICTS: SeoulDistrictLabel[] = [
  { id: 'jongno', nameZh: '鐘路區', nameKo: '종로구', lng: 126.986, lat: 37.578 },
  { id: 'jung', nameZh: '中區・明洞', nameKo: '중구 · 명동', lng: 126.993, lat: 37.561 },
  { id: 'yongsan', nameZh: '龍山區・梨泰院', nameKo: '용산구 · 이태원', lng: 126.985, lat: 37.534 },
  { id: 'mapo', nameZh: '麻浦區・弘大', nameKo: '마포구 · 홍대', lng: 126.925, lat: 37.558 },
  { id: 'seodaemun', nameZh: '西大門區・新村', nameKo: '서대문구 · 신촌', lng: 126.942, lat: 37.567 },
  { id: 'seongdong', nameZh: '城東區・聖水', nameKo: '성동구 · 성수', lng: 127.046, lat: 37.549 },
  { id: 'gwangjin', nameZh: '廣津區・建大', nameKo: '광진구 · 건대', lng: 127.081, lat: 37.543 },
  { id: 'dongdaemun', nameZh: '東大門區', nameKo: '동대문구', lng: 127.041, lat: 37.578 },
  { id: 'yeongdeungpo', nameZh: '永登浦區・汝矣島', nameKo: '영등포구 · 여의도', lng: 126.915, lat: 37.523 },
  { id: 'gangnam', nameZh: '江南區', nameKo: '강남구', lng: 127.047, lat: 37.512 },
  { id: 'seocho', nameZh: '瑞草區', nameKo: '서초구', lng: 127.012, lat: 37.493 },
  { id: 'songpa', nameZh: '松坡區・蠶室', nameKo: '송파구 · 잠실', lng: 127.107, lat: 37.508 },
  { id: 'gangdong', nameZh: '江東區', nameKo: '강동구', lng: 127.131, lat: 37.542 },
  { id: 'dongjak', nameZh: '銅雀區', nameKo: '동작구', lng: 126.952, lat: 37.504 },
  { id: 'gwanak', nameZh: '冠岳區', nameKo: '관악구', lng: 126.945, lat: 37.479 },
  { id: 'gangseo', nameZh: '江西區・金浦', nameKo: '강서구 · 김포', lng: 126.835, lat: 37.558 },
];

/** Simplified accurate polyline of the Han River center through Seoul [lng, lat] */
export const HAN_RIVER_COORDS: [number, number][] = [
  [126.78, 37.602],
  [126.825, 37.585],
  [126.868, 37.571],
  [126.893, 37.556],
  [126.906, 37.544],
  [126.924, 37.535],
  [126.943, 37.532],
  [126.961, 37.52],
  [126.979, 37.512],
  [127.001, 37.514],
  [127.018, 37.531],
  [127.037, 37.535],
  [127.064, 37.529],
  [127.088, 37.524],
  [127.108, 37.532],
  [127.122, 37.551],
  [127.145, 37.562],
  [127.175, 37.568],
];

/** Schematic Han River SVG path for 1800x1200 viewBox */
export const SCHEMATIC_HAN_RIVER_PATH =
  'M -40 475 C 120 470, 260 485, 355 560 C 420 610, 470 645, 535 645 C 625 645, 675 735, 765 765 C 860 795, 960 775, 1055 735 C 1155 695, 1260 715, 1345 755 C 1425 795, 1495 790, 1575 725 C 1650 665, 1730 615, 1840 600';

export const SCHEMATIC_YEOUIDO_PATH =
  'M 455 665 C 485 635, 555 635, 600 665 C 620 680, 610 725, 565 745 C 515 765, 455 735, 445 700 C 440 685, 445 675, 455 665 Z';
