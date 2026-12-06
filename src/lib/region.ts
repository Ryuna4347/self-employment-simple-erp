/**
 * 주소 → 지역(서울 자치구 / 인천 구·군 / 경기 시·군 / 기타 시도) 판별 유틸
 *
 * Store.address·WorkRecord.storeAddressSnapshot은 우편번호 검색, 카카오 장소 검색, 직접 입력이 섞여 있어
 * 시도 표기가 제각각이다 ("서울특별시"/"서울시"/"서울", "경기도"/"경기", 시도 생략 등).
 * 관리자 분석 화면은 서울·인천 구(군)·경기 시군 단위, 그 밖은 시도 단위로 집계하므로 여기서 표기를 통일한다.
 *
 * - 서울/인천/경기: 구·군·시까지 판별되면 district에 이름, 안 되면 district = null ("구·시 미분류")
 * - 그 밖의 시도: area = "OTHER", sido에 약칭 ("부산", "전남광주" ...)
 * - 판별 실패: area = "UNKNOWN" (시도가 없고 이름이 여러 시도에 있는 "중구" 등)
 */

export type RegionArea = "SEOUL" | "INCHEON" | "GYEONGGI" | "OTHER" | "UNKNOWN"

export interface ResolvedRegion {
  area: RegionArea
  /** 서울 자치구·인천 구·군·경기 시·군명 ("강남구", "부평구", "성남시"). 그 밖의 지역이거나 판별 실패 시 null */
  district: string | null
  /** 기타 시도 약칭 ("부산"). area가 OTHER일 때만 값이 있다 */
  sido: string | null
}

/** 서울 자치구 25 (가나다순) */
export const SEOUL_DISTRICTS = [
  "강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구",
  "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구",
  "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구",
] as const

/** 인천 구·군 11 (가나다순, 2026-07-01 개편 반영: 중구·동구 → 제물포구·영종구, 서구 → 서해구·검단구) */
export const INCHEON_DISTRICTS = [
  "강화군", "검단구", "계양구", "남동구", "미추홀구", "부평구", "서해구", "연수구", "영종구",
  "옹진군", "제물포구",
] as const

/** 경기 시·군 31 (가나다순). 일반구(분당구 등)는 시로 병합한다 */
export const GYEONGGI_DISTRICTS = [
  "가평군", "고양시", "과천시", "광명시", "광주시", "구리시", "군포시", "김포시", "남양주시",
  "동두천시", "부천시", "성남시", "수원시", "시흥시", "안산시", "안성시", "안양시", "양주시",
  "양평군", "여주시", "연천군", "오산시", "용인시", "의왕시", "의정부시", "이천시", "파주시",
  "평택시", "포천시", "하남시", "화성시",
] as const

/** 경기 일반구 → 시 (2026 화성시 일반구 신설, 2024 부천시 일반구 부활 반영) */
const GYEONGGI_GU_TO_CITY: Record<string, string> = {
  장안구: "수원시", 권선구: "수원시", 팔달구: "수원시", 영통구: "수원시",
  수정구: "성남시", 중원구: "성남시", 분당구: "성남시",
  만안구: "안양시", 동안구: "안양시",
  상록구: "안산시", 단원구: "안산시",
  덕양구: "고양시", 일산동구: "고양시", 일산서구: "고양시",
  처인구: "용인시", 기흥구: "용인시", 수지구: "용인시",
  원미구: "부천시", 소사구: "부천시", 오정구: "부천시",
  만세구: "화성시", 효행구: "화성시", 병점구: "화성시", 동탄구: "화성시",
}

/**
 * 시도 표기 → 정규화 (긴 표기부터 매칭되도록 길이 내림차순 정렬해 사용)
 * 광주는 광역시/경기 광주시가 겹쳐 별도 처리한다 (resolveGwangju)
 */
const SIDO_ALIASES: [alias: string, sido: string][] = [
  ["서울특별시", "서울"], ["서울시", "서울"], ["서울", "서울"],
  ["경기도", "경기"], ["경기", "경기"],
  ["인천광역시", "인천"], ["인천시", "인천"], ["인천", "인천"],
  // 2026-07-01 광주광역시·전라남도 → 전남광주통합특별시. 옛 표기(광주광역시·전라남도·전남)도 "전남광주" 하나로 집계
  ["전남광주통합특별시", "전남광주"], ["전남광주특별시", "전남광주"], ["광주전남특별시", "전남광주"],
  ["전남광주", "전남광주"], ["광주전남", "전남광주"],
  ["부산광역시", "부산"], ["부산시", "부산"], ["부산", "부산"],
  ["대구광역시", "대구"], ["대구시", "대구"], ["대구", "대구"],
  ["광주광역시", "전남광주"],
  ["대전광역시", "대전"], ["대전시", "대전"], ["대전", "대전"],
  ["울산광역시", "울산"], ["울산시", "울산"], ["울산", "울산"],
  ["세종특별자치시", "세종"], ["세종시", "세종"], ["세종", "세종"],
  ["강원특별자치도", "강원"], ["강원도", "강원"], ["강원", "강원"],
  ["충청북도", "충북"], ["충북", "충북"],
  ["충청남도", "충남"], ["충남", "충남"],
  ["전북특별자치도", "전북"], ["전라북도", "전북"], ["전북", "전북"],
  ["전라남도", "전남광주"], ["전남", "전남광주"],
  ["경상북도", "경북"], ["경북", "경북"],
  ["경상남도", "경남"], ["경남", "경남"],
  ["제주특별자치도", "제주"], ["제주도", "제주"], ["제주시", "제주"], ["제주", "제주"],
]
const SIDO_ALIASES_SORTED = [...SIDO_ALIASES].sort((a, b) => b[0].length - a[0].length)

/** (구) 광주광역시 자치구 — 2026-07 이후 전남광주통합특별시 */
const GWANGJU_METRO_GU = ["동구", "서구", "남구", "북구", "광산구"]

/**
 * 시도 없이 써도 서울로 볼 수 있는 자치구 (다른 시도에 같은 이름이 없는 것)
 * 중구(부산·대구·대전·울산 등), 강서구(부산)는 제외
 */
const SEOUL_UNIQUE_DISTRICTS = new Set<string>(
  SEOUL_DISTRICTS.filter((d) => d !== "중구" && d !== "강서구"),
)

const UNKNOWN: ResolvedRegion = { area: "UNKNOWN", district: null, sido: null }

/** 앞쪽 공백·괄호·특수문자를 걷어낸 주소 */
function normalize(address: string): string {
  return address.replace(/^[\s([{"'·,-]+/, "").replace(/\s+/g, " ").trim()
}

/** 시도 표기 뒤에 붙는 경계: 공백, 끝, 또는 바로 시군구명 (예: "서울특별시강남구") */
function stripPrefix(text: string, prefix: string): string | null {
  if (!text.startsWith(prefix)) return null
  return text.slice(prefix.length).trim()
}

/** rest 앞부분에서 서울 자치구 찾기 */
function matchSeoulDistrict(rest: string): string | null {
  // 긴 이름부터 ("동대문구"가 "대문구"류 오매칭되지 않도록. 현재 목록상 충돌은 없지만 안전하게)
  const sorted = [...SEOUL_DISTRICTS].sort((a, b) => b.length - a.length)
  for (const d of sorted) {
    if (rest.startsWith(d)) return d
  }
  return null
}

/** 개편 전 인천 구 이름으로 쓴 주소 → 개편 후 구 (2026-07-01) */
const INCHEON_YEONGJONG = /(영종|운서|운남|운북|중산동|용유|을왕|덕교|무의|남북동|공항|하늘|잠진도)/
const INCHEON_GEOMDAN = /(검단|마전|당하|원당|불로|대곡|오류|왕길|아라|완정|금곡|백석)/

/**
 * rest 앞부분에서 인천 구·군 찾기 (rest = 시도 다음 부분)
 * - 동구 → 제물포구 (전체 통합)
 * - 중구 → 영종도 일대(영종·운서·용유 등 키워드)면 영종구, 아니면 제물포구
 * - 서구 → 검단 일대(검단·마전·당하·원당 등 키워드)면 검단구, 아니면 서해구
 * - 남구 → 미추홀구 (2018 명칭 변경)
 * 도로명만 있는 옛 주소는 키워드가 없을 수 있어 중구·서구는 근사 판별이다
 */
function matchIncheonDistrict(rest: string): string | null {
  const sorted = [...INCHEON_DISTRICTS].sort((a, b) => b.length - a.length)
  for (const d of sorted) {
    if (rest.startsWith(d)) return d
  }
  const firstToken = rest.split(" ")[0] ?? ""
  const tail = rest.slice(firstToken.length)
  if (firstToken === "동구") return "제물포구"
  if (firstToken === "중구") return INCHEON_YEONGJONG.test(tail) ? "영종구" : "제물포구"
  if (firstToken === "서구") return INCHEON_GEOMDAN.test(tail) ? "검단구" : "서해구"
  if (firstToken === "남구") return "미추홀구"
  return null
}

/** 시도 없이 써도 인천으로 볼 수 있는 구·군 (전국에서 고유한 이름) */
const INCHEON_UNIQUE_DISTRICTS = new Set<string>(INCHEON_DISTRICTS)

/**
 * rest 앞부분에서 경기 시·군 찾기
 * "성남시", "성남 분당구"(시 생략), "분당구"(일반구만) 모두 허용
 */
function matchGyeonggiDistrict(rest: string): string | null {
  for (const d of GYEONGGI_DISTRICTS) {
    if (rest.startsWith(d)) return d
  }
  const firstToken = rest.split(" ")[0] ?? ""
  // 시·군 접미사를 생략한 표기 ("성남 분당구", "가평 청평면")
  for (const d of GYEONGGI_DISTRICTS) {
    const base = d.slice(0, -1)
    if (firstToken === base) return d
  }
  // 일반구만 적은 표기 ("분당구 정자동")
  const gu = GYEONGGI_GU_TO_CITY[firstToken]
  return gu ?? null
}

/**
 * "광주"로 시작하는 주소 판별
 * - "광주광역시 ..." 는 SIDO_ALIASES에서 이미 처리
 * - "광주시 ..." → 경기 광주시 (광역시는 "광주광역시"/"광주"로 표기됨)
 * - "광주 서구 ..." → 전남광주 (구 광주광역시)
 * - "광주 오포읍 ..." → 경기 광주시 (광역시에는 읍·면이 없음)
 */
function resolveGwangju(text: string): ResolvedRegion | null {
  if (text.startsWith("광주시")) {
    return { area: "GYEONGGI", district: "광주시", sido: null }
  }
  const rest = stripPrefix(text, "광주")
  if (rest === null) return null
  const next = rest.split(" ")[0] ?? ""
  if (GWANGJU_METRO_GU.includes(next)) return { area: "OTHER", district: null, sido: "전남광주" }
  if (/[읍면]$/.test(next)) return { area: "GYEONGGI", district: "광주시", sido: null }
  return UNKNOWN
}

/** 주소 문자열 → 지역 */
export function resolveRegion(address: string | null | undefined): ResolvedRegion {
  if (!address) return UNKNOWN
  const text = normalize(address)
  if (!text) return UNKNOWN

  // 1) 광주 (광역시 ↔ 경기 광주시 구분)
  if (text.startsWith("광주") && !text.startsWith("광주광역시") && !text.startsWith("광주전남")) {
    return resolveGwangju(text) ?? UNKNOWN
  }

  // 2) 시도 표기로 시작
  for (const [alias, sido] of SIDO_ALIASES_SORTED) {
    const rest = stripPrefix(text, alias)
    if (rest === null) continue
    // "서울대입구역" 같은 오매칭 방지: 약칭 뒤가 공백/끝이 아니면서 시군구명으로 이어지지 않으면 건너뜀
    const boundaryOk =
      alias.length >= 3 || text.length === alias.length || text[alias.length] === " " ||
      (sido === "서울" && matchSeoulDistrict(rest) !== null) ||
      (sido === "인천" && matchIncheonDistrict(rest) !== null) ||
      (sido === "경기" && matchGyeonggiDistrict(rest) !== null)
    if (!boundaryOk) continue

    if (sido === "서울") return { area: "SEOUL", district: matchSeoulDistrict(rest), sido: null }
    if (sido === "인천") return { area: "INCHEON", district: matchIncheonDistrict(rest), sido: null }
    if (sido === "경기") return { area: "GYEONGGI", district: matchGyeonggiDistrict(rest), sido: null }
    return { area: "OTHER", district: null, sido }
  }

  // 3) 시도 생략: 경기 시·군/일반구 → 인천 고유 구·군 → 서울 고유 자치구 순
  const gyeonggi = matchGyeonggiDistrict(text)
  if (gyeonggi) return { area: "GYEONGGI", district: gyeonggi, sido: null }

  const incheonToken = text.split(" ")[0] ?? ""
  if (INCHEON_UNIQUE_DISTRICTS.has(incheonToken)) {
    return { area: "INCHEON", district: incheonToken, sido: null }
  }

  const seoul = matchSeoulDistrict(text)
  if (seoul && SEOUL_UNIQUE_DISTRICTS.has(seoul)) {
    return { area: "SEOUL", district: seoul, sido: null }
  }

  return UNKNOWN
}

/**
 * 집계 키 (API 응답 regions[].key)
 * - "SEOUL:강남구", "GYEONGGI:성남시"
 * - "INCHEON:부평구"
 * - "SEOUL:" / "INCHEON:" / "GYEONGGI:" — 구·군·시 미분류
 * - "OTHER:부산"
 * - "UNKNOWN:"
 */
export function regionKey(region: ResolvedRegion): string {
  if (region.area === "OTHER") return `OTHER:${region.sido ?? ""}`
  return `${region.area}:${region.district ?? ""}`
}

/** 집계 키 표시 이름 */
export function regionLabel(region: ResolvedRegion): string {
  switch (region.area) {
    case "SEOUL":
      return region.district ? `서울 ${region.district}` : "서울 (구 미분류)"
    case "INCHEON":
      return region.district ? `인천 ${region.district}` : "인천 (구·군 미분류)"
    case "GYEONGGI":
      return region.district ? `경기 ${region.district}` : "경기 (시·군 미분류)"
    case "OTHER":
      return region.sido ?? "기타 지역"
    default:
      return "미분류"
  }
}
