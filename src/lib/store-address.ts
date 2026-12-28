/**
 * 매장 주소 정리(`/stores/address-fix`)용 주소 판별 (클라이언트·서버 공용)
 */
import { resolveRegion } from "@/lib/region"

/** 스크롤할 때마다 불러오는 매장 수 (추천 검색·저장 요청 1번의 최대 개수) */
export const ADDRESS_FIX_PAGE_SIZE = 20
/** 상세 주소(층·호수) 최대 길이 */
export const ADDRESS_DETAIL_MAX_LENGTH = 100

/** 시·구(군)를 알 수 없는 주소인지 (관리자 분석의 "미분류"와 같은 기준) */
export function isUnclearAddress(address: string): boolean {
  const region = resolveRegion(address)
  if (region.area === "UNKNOWN") return true
  return region.area !== "OTHER" && region.district === null
}

/** 도로명(…로/…길) 또는 동·리·가 뒤에 건물번호·번지가 있는지 */
const HAS_NUMBER = /(?:로|길|동|리|가|읍|면)\s*(?:지하\s*|산\s*)?\d+(?:-\d+)?(?!번?[가-힣]?길|\d)/

/** 저장할 수 있는 정확한 주소인지: 시·구(군) + 도로명 건물번호(또는 지번) */
export function isExactAddress(address: string): boolean {
  return !isUnclearAddress(address) && HAS_NUMBER.test(address)
}

// "강서로16길 1 2층" → 도로명 "강서로16길" + 번호 "1" (번호 뒤가 "길"·"가"로 이어지면 아직 도로명)
const ROAD_ADDRESS = /^(.*?(?:로|길))\s*(\d+(?:-\d+)?)(?!번?[가-힣]?길|가|-?\d)(?:번지|호)?[\s.,]*(.*)$/
// "방화동 180-7 2층"
const LOT_ADDRESS = /^(.*?[가-힣]\d*(?:동|리|가))\s+(\d+(?:-\d+)?)(?:번지)?[\s.,]*(.*)$/

export interface SplitAddress {
  /** 건물번호·번지까지의 주소. 도로명·지번이 없으면 null ("63빌딩", "양재역" 등) */
  base: string | null
  /** 그 뒤의 층·호수·건물명 */
  detail: string
}

/** 주소를 "건물번호까지"와 "층·호수"로 나눈다. 도로명·지번이 없으면 적힌 내용 전체를 detail로 남긴다 */
export function splitAddress(address: string): SplitAddress {
  const text = address.replace(/\s+/g, " ").trim()
  const match = ROAD_ADDRESS.exec(text) ?? LOT_ADDRESS.exec(text)
  if (!match) return { base: null, detail: isSidoOnly(text) ? "" : text }
  return { base: `${match[1]} ${match[2]}`, detail: match[3].trim() }
}

/** "서울시"처럼 시도만 적힌 주소인지 (검색할 단서가 없음) */
export function isSidoOnly(address: string): boolean {
  return /^(서울|경기|인천)(특별시|광역시|시|도)?$/.test(address.trim())
}

/** 기본 주소 + 상세 주소 */
export function joinAddress(base: string, detail: string): string {
  return `${base.trim()} ${detail.trim()}`.trim()
}
