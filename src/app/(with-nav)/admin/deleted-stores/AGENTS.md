# Deleted Stores 도메인 (삭제 매장 복구)

## 개요

삭제(soft delete)된 매장을 모아 보고 복구하는 관리자 화면입니다.

### 핵심 기능
- 삭제된 매장 전체 목록 (삭제일 최신순, 매장명/주소 검색)
- 복구 버튼 → 재확인 모달 → 복구
- 같은 이름·주소의 활성 매장이 있으면 "같은 매장 등록됨" 배지 + 모달 경고 (복구는 허용)
- 카드에 현재 삭제 사유·삭제한 직원, 2번 이상 삭제된 매장은 "삭제 N회" 배지. 복구 모달에 지난 삭제·복구 이력

## 접근 권한

- 조회: `ADMIN`, `VIEWER` (`requireAdminRead`)
- 복구: `ADMIN` 전용 (`requireAdmin`). VIEWER에게는 복구 버튼을 렌더링하지 않음 (`canWrite()`)

## 비즈니스 규칙

### 복구가 되돌리는 범위
- 매장 삭제는 `Store.isDeleted = true`, `deletedAt = 삭제 시각`만 바꾸는 soft delete이고 품목(StoreItem)·근무기록(WorkRecord)·담당자·코스 멤버(StoreTemplateMember)는 지우지 않는다
- 복구는 `isDeleted = false`, `deletedAt = null`로 되돌리고, 같은 트랜잭션에서 아직 복구되지 않은 삭제 이력(`StoreDeletionLog.restoredAt = null`)에 `restoredAt`/`restoredByUserId`를 채운다 (이력은 지우지 않음). 삭제로 가려지거나 제외되던 곳이 모두 `isDeleted` 필터 기반이라 별도 처리 없이 함께 돌아온다
  - 매장 목록(`/stores`), 근무기록 매장 선택, 매장 검색의 "이미 등록된 매장" 판정
  - 코스 멤버: 포함돼 있던 코스 중 **삭제되지 않은 코스**에 다시 표시되고 코스 적용(일괄 생성) 대상에 다시 포함. 삭제된 코스(soft delete)의 멤버는 보존되지만 그 코스를 복구하기 전까지 보이지 않음
  - 목록의 코스 수(`templateCount`)와 복구 응답의 `restoredTemplateCount`도 삭제되지 않은 코스의 멤버만 센다
  - 대시보드 "제거된 매장" 목록·카운트에서 제외 (`isDeleted: true` 조건)
- **코스 멤버 보존**: 코스 수정(`PUT /api/store-templates/[id]`)은 멤버를 지우고 다시 만드는 구조지만, 삭제된 매장의 멤버는 지우지 않는다 (화면에 보이지 않아 요청에 빠지므로). 복구 시 삭제 전 `order` 그대로 나타난다
- 복구되지 않는 것: 삭제된 사이 다른 매장이 같은 카카오 장소로 등록되면 삭제 매장의 `kakaoPlaceId`가 해제된다 (`ensureKakaoPlaceAvailable`). 이 연결은 복구해도 돌아오지 않는다 (좌표·주소는 유지)

### 목록
- 대시보드 "제거된 매장"과 달리 근무기록이 없는 매장도 포함하고 기간 제한이 없다
- `deletedAt`은 KST `YYYY-MM-DD`. `deletedAt` 도입 전에 삭제된 매장은 `null` → "삭제일 기록 없음", 목록 맨 뒤
- `hasActiveDuplicate`: 이름·주소(앞뒤 공백 무시)가 같은 활성 매장 존재 여부
- `reason`/`reasonDetail`/`deletedByName`: 현재 삭제분(복구 안 된 이력) 기준. `reason = null`은 "기록 없음"(기능 도입 전 삭제)
- `deletionCount`: 삭제 이력 수, `pastDeletions[]`: 현재 삭제분을 뺀 지난 이력(최신순, KST 날짜)
- 검색은 클라이언트 필터 (목록을 한 번에 받음)

### 캐시
- 쿼리 키 `["admin", "deleted-stores"]`
- 복구 후 `["admin"]`(삭제 매장 목록 + 대시보드), `["stores"]`, `["store-templates"]` 무효화. 실패(이미 복구됨 404 등)해도 무효화해 목록을 맞춘다
- 매장 삭제(`useDeleteStore`) 시에도 `["admin"]`을 무효화한다
- 코스 삭제(`useDeleteStoreTemplate`) 시에도 코스 수가 바뀌므로 `["admin"]`을 무효화한다 (성공·실패 모두)

## 파일 구조

```
deleted-stores/
├── page.tsx
├── components/
│   ├── deleted-stores-content.tsx  # 목록 + 검색 + 복구 흐름
│   ├── deleted-store-card.tsx      # 매장 카드 (복구 버튼)
│   ├── restore-store-modal.tsx     # 복구 재확인 모달 (next/dynamic + MountOnFirstOpen)
│   └── index.ts
└── hooks/
    └── use-deleted-stores.ts       # useDeletedStores, useRestoreStore
```

## 관련 API

- `GET /api/admin/deleted-stores` - 삭제된 매장 목록
- `POST /api/admin/deleted-stores/[id]/restore` - 매장 복구 (삭제 상태가 아니면 404). 응답 `{ id, name, restoredTemplateCount }`

## 관련 페이지

- `/admin/deleted-stores` - 삭제 매장 (하단 관리자 메뉴 "삭제 매장", 대시보드 "제거된 매장" 카드의 "복구 관리" 링크)
