/**
 * 매장 주소 정리(`/stores/address-fix`) — 매장마다 가장 유력한 주소 1개 찾기 (서버 전용)
 *
 * 1) 적힌 주소에 도로명·번지가 있으면 카카오 주소 검색. 여러 지역이 나오면 같은 상호의 장소 → 매장명의 지역 단서로 좁힌다
 * 2) 도로명이 없거나("63빌딩") 결과가 없으면 카카오 장소 검색
 *
 * `confident`가 true인 추천만 화면에서 미리 선택된다. 조금이라도 애매하면 false로 두어
 * 직원이 직접 확인하고 눌러야 저장되게 한다.
 */
import { searchAddresses, searchPlacesByKeyword } from "@/lib/kakao-local"
import { resolveRegion } from "@/lib/region"
import { isExactAddress, isSidoOnly, splitAddress } from "@/lib/store-address"

export interface AddressSuggestion {
  address: string
  confident: boolean
}

/** 주소에서 마지막 도로명 + 번호만 ("서울시 문정로 5길 9" → "문정로5길 9") */
function roadOnly(base: string): string | null {
  const match = /([가-힣A-Za-z\d.]+(?:로|길))(?:\s(\d+번?[가-힣]?길))?\s(\d+(?:-\d+)?)$/.exec(base)
  return match ? `${match[1]}${match[2] ?? ""} ${match[3]}` : null
}

/** 거래처는 모두 수도권이므로 수도권 주소를 우선한다 */
function isCapitalArea(address: string): boolean {
  const { area } = resolveRegion(address)
  return area === "SEOUL" || area === "INCHEON" || area === "GYEONGGI"
}

/** 매장명의 지역 단서가 주소의 시도·시·구·동 이름에 있는지 ("교동짬뽕 강서" ↔ "강서구", "서울서부신협" ↔ "서울") */
function matchesRegionInName(address: string, storeName: string): boolean {
  const [sido, ...rest] = address.split(" ").slice(0, 4)
  const regions = [sido, ...rest.filter((word) => /[시군구읍면동]$/.test(word)).map((word) => word.slice(0, -1))]
  return storeName
    .split(/\s+/)
    .some((word) => regions.some((region) => region.length >= 2 && word.startsWith(region)))
}

/** 카카오 장소가 같은 상호인지 (매장명 첫 단어 기준) */
function isSamePlaceName(placeName: string, storeName: string): boolean {
  const [brand] = storeName.trim().split(/\s+/)
  return brand.length >= 2 && placeName.replace(/\s/g, "").includes(brand)
}

/** 조건에 맞는 후보가 있으면 그것만 남기고, 없으면 그대로 둔다 */
function narrow(candidates: string[], filters: ((address: string) => boolean)[]): string[] {
  return filters.reduce((rest, filter) => {
    const matched = rest.filter(filter)
    return matched.length > 0 ? matched : rest
  }, candidates)
}

/** @throws {KakaoLocalError} */
export async function suggestAddress(
  store: { name: string; address: string },
  apiKey: string,
): Promise<AddressSuggestion | null> {
  // 구만 빠진 주소("서울시 …")는 적힌 시도 안에서만 찾는다
  const { area } = resolveRegion(store.address)
  const isAllowed = (address: string) =>
    isExactAddress(address) && (area === "UNKNOWN" || resolveRegion(address).area === area)

  const { base } = splitAddress(store.address)
  if (base) {
    const road = roadOnly(base)
    let found = (await searchAddresses(base, apiKey)).filter(isAllowed)
    const isExactQuery = found.length > 0
    if (!isExactQuery && road && road !== base) {
      found = (await searchAddresses(road, apiKey)).filter(isAllowed)
    }

    if (found.length === 1) {
      return { address: found[0], confident: isExactQuery && isCapitalArea(found[0]) }
    }
    if (found.length > 1) {
      const places = await searchPlacesByKeyword(`${store.name} ${road ?? base}`.slice(0, 100), apiKey)
      const verified = found.filter((address) =>
        places.some((p) => p.roadAddress === address && isSamePlaceName(p.name, store.name)),
      )
      if (verified.length === 1) return { address: verified[0], confident: true }

      const [best] = narrow(found, [
        isCapitalArea,
        (address) => matchesRegionInName(address, store.name),
      ])
      return { address: best, confident: false }
    }
  }

  if (isSidoOnly(store.address)) return null

  // 장소 검색: 층수·번지를 뺀 설명으로 찾는다 ("판교현대백화점 지하1층" → "판교현대백화점")
  const place = (base ?? store.address)
    .replace(/\s*(?:지하|지상|B)?\s*\d+\s*(?:,\s*\d+\s*)*층.*$/, "")
    .replace(/\s\d+(?:-\d+)?$/, "")
    .trim()
  const queries = base ? [`${store.name} ${place}`] : [`${store.name} ${place}`, place]
  for (const query of queries) {
    if (query.length < 2) continue
    const places = await searchPlacesByKeyword(query.slice(0, 100), apiKey)
    const found = places.map((p) => p.roadAddress || p.jibunAddress).filter(isAllowed)
    if (found.length > 0) {
      const [best] = narrow(found, [isCapitalArea])
      return { address: best, confident: false }
    }
  }
  return null
}
