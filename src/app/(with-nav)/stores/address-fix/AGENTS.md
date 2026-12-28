# 매장 주소 정리 (일회용)

시·구가 빠진 매장 주소를 담당 직원이 직접 고치는 화면. `/stores/address-fix` (매장 목록 상단의 임시 "주소 정리" 버튼으로 이동). 정리가 끝나면 삭제한다.

## 규칙

- 대상: 주소에서 시·구(군)를 알 수 없는 활성 매장 (`isUnclearAddress`, 관리자 분석의 "미분류"와 같은 기준)
- 범위(`scope.ts`): 내 담당 매장. ADMIN은 담당자가 없는(또는 삭제된) 매장도 함께. VIEWER는 접근 불가
- 20곳씩 무한 스크롤. 화면에 나온 묶음의 추천을 다 찾으면 다음 묶음을 미리 찾아 두고, 목록 끝이 보이면 이어 붙인다
- 추천 주소는 매장당 1개, 카카오 실시간 검색(`lib/address-suggestion.ts`). DB에 저장하지 않는다
  - `confident = true`만 미리 선택. 애매한 추천은 직원이 눌러야 선택된다
- **건너뛰기 없음**: 화면에 나온 모든 매장에 정확한 주소(시·구 + 건물번호)가 있어야 저장된다. 아니면 첫 오류 매장으로 스크롤
  - 저장 오류가 나면 저장에 성공할 때까지 더 불러오지 않는다 (고치는 동안 저장할 매장이 계속 늘어나지 않도록)
  - 저장은 20곳씩 나눠 차례로 요청한다. 도중에 실패하면 저장된 묶음만 목록에서 빠진다
- 서버도 같은 기준으로 다시 확인하고, 요청(최대 20곳) 안에 하나라도 틀리면 그 요청은 저장하지 않는다 (400 `details[].field` = 매장 ID)
- **중간저장**(`address-drafts.ts`): 고른 주소·검색한 주소·층·호수를 바꿀 때마다 이 기기의 localStorage에 계정별로 저장한다 (DB 저장 없음, 키 `address-fix-drafts:{userId}`)
  - 저장 버튼 옆에 "중간저장 중..." → "중간저장되었습니다" 안내 (실패 시 "중간저장 실패" + 토스트)
  - 주소가 저장된 매장은 중간저장 내용도 지운다. 다른 곳에서 이미 정리된 매장의 내용은 목록을 받을 때 지운다
  - 다시 열었을 때 추천이 달라졌으면 전에 고른 주소를 "전에 선택"으로 함께 보여 준다
- 저장 시 근무기록 주소 스냅샷도 함께 바꾸고, 기존 카카오 장소 연결(좌표)은 해제한다

## API

- `GET /api/stores/address-fix` → `{ stores: { id, name, address, isMine }[] }`
- `POST /api/stores/address-fix/suggestions` body `{ storeIds }`(최대 20) → `{ suggestions: { [storeId]: { address, confident } | null } }`
- `PATCH /api/stores/address-fix` body `{ items: { storeId, address, detail }[] }`(최대 20) → `{ savedCount }`

## 삭제할 때

이 폴더, `src/app/api/stores/address-fix/`, `src/lib/address-suggestion.ts`, `src/lib/store-address.ts`, `src/lib/kakao-local.ts`의 `searchAddresses`, 매장 목록(`stores/components/stores-client.tsx`)의 "주소 정리" 버튼을 지운다. 테이블·마이그레이션 없음.
