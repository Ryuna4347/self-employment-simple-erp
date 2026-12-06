/** 지도 한 장 (수도권 / 서울 확대 / 인천 확대) */
export interface RegionMapShape {
  /** SVG viewBox ("0 0 600 H") */
  viewBox: string
  /** 지역 (key 순) */
  regions: RegionShape[]
}

export interface RegionShape {
  /**
   * API 지역 키 (src/lib/region.ts regionKey와 동일)
   * "GYEONGGI:성남시", "SEOUL:강남구", "INCHEON:부평구"
   * 수도권 지도의 서울·인천 전체 한 칸은 "SEOUL:*" / "INCHEON:*" (API metroTotals[].key)
   */
  key: string
  /** 표시 이름 ("성남시", "서울", "인천", "강남구", "부평구") */
  name: string
  /** SVG path */
  d: string
  /** 라벨 위치 (폴리곤 내부 점) */
  label: [number, number] | null
}
