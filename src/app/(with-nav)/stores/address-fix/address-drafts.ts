/**
 * 작성 중인 내용 중간저장 (이 기기의 localStorage, 서버에는 저장하지 않음)
 * - 한 기기를 여러 직원이 쓸 수 있어 계정별로 나눠 보관한다
 * - 탭을 여러 개 열어도 서로 덮어쓰지 않도록, 매번 저장된 값을 다시 읽어 바뀐 매장만 고친다
 */

/** 매장별로 직원이 바꾼 값 (바꾸지 않은 값은 추천·현재 주소에서 가져온다) */
export interface Draft {
  picked?: string
  found?: string
  detail?: string
}

export type Drafts = Record<string, Draft>

const storageKey = (userId: string) => `address-fix-drafts:${userId}`

export function readDrafts(userId: string): Drafts {
  if (typeof window === "undefined") return {}
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey(userId)) ?? "{}")
    return value && typeof value === "object" ? (value as Drafts) : {}
  } catch {
    return {}
  }
}

/** 저장 공간을 쓸 수 없으면 false */
function writeDrafts(userId: string, drafts: Drafts): boolean {
  try {
    if (Object.keys(drafts).length > 0) {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(drafts))
    } else {
      window.localStorage.removeItem(storageKey(userId))
    }
    return true
  } catch {
    return false
  }
}

/** 매장 1곳의 바뀐 값 저장. 저장 공간을 쓸 수 없으면 false */
export function saveDraft(userId: string, storeId: string, change: Draft): boolean {
  const drafts = readDrafts(userId)
  return writeDrafts(userId, { ...drafts, [storeId]: { ...drafts[storeId], ...change } })
}

/** 조건에 맞는 매장만 남긴다 */
export function keepDrafts(userId: string, shouldKeep: (storeId: string) => boolean): void {
  const entries = Object.entries(readDrafts(userId))
  const kept = entries.filter(([storeId]) => shouldKeep(storeId))
  if (kept.length < entries.length) writeDrafts(userId, Object.fromEntries(kept))
}
