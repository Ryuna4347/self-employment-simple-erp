# StoreTemplate 도메인 (순회 코스 템플릿)

## 개요

자주 방문하는 매장 그룹을 관리하여 근무기록 생성을 간소화하는 도메인입니다.

### 핵심 기능
- 매장 그룹 템플릿 CRUD
- 방문 순서 관리
- 근무기록 일괄 생성

---

## 데이터 모델

### StoreTemplate
- `name`: 템플릿 이름 (예: "월요일 서초 코스")
- `description`: 템플릿 설명
- `userId`: 생성자
- `isDeleted` / `deletedAt` / `deletedById`: 소프트 삭제 여부·시점·삭제한 사용자 (복구 시 모두 초기화)

### StoreTemplateMember
- `templateId`: 소속 템플릿
- `storeId`: 참조 매장 (Live Reference)
- `order`: 방문 순서

---

## 비즈니스 규칙

### Live Reference
- 매장 정보 변경 시 템플릿에 실시간 반영

### 접근 권한
- 모든 사용자가 코스 조회/사용 가능
- 수정: 관리자 또는 코스 담당자(`userId`) 본인 / 삭제: 관리자 전용

### 삭제 (soft delete)
- `DELETE /api/store-templates/[id]`는 행을 지우지 않고 `isDeleted: true`, `deletedAt`, `deletedById`(삭제한 관리자)만 기록한다. 멤버(`StoreTemplateMember`)도 보존
- 이미 삭제된 코스를 다시 삭제하면 404 (조건부 `updateMany`). 프론트 삭제 훅은 성공·실패 모두 코스 목록과 `["admin"]`(삭제 매장 화면 코스 수)을 무효화
- 동시 삭제 대비: 수정(PUT)과 매장 등록 시 코스 추가는 트랜잭션 안에서 `isDeleted: false` 조건부 갱신으로 다시 확인하고 행 잠금을 잡는다. 그 사이 삭제됐으면 전체 롤백 후 404
- 삭제된 코스는 없는 코스로 취급: 목록(GET, 페이지네이션·전체 모드)에서 제외, 상세 GET·수정 PUT·적용 apply·매장 등록 시 코스 추가(`POST /api/stores`의 `templateId`)는 404
- 복구는 관리자 API(`/api/admin/deleted-store-templates`)로만 가능 (화면 미구현). 플래그만 되돌리므로 삭제 전 매장·순서 그대로 돌아옴
- 2026-12-21 이전에 삭제한 코스는 하드 삭제되어 복구 불가

### 담당자 이전
- 코스 수정 모달의 "코스 담당자" 선택으로 다른 직원에게 코스를 이전 (`PUT /api/store-templates/[id]`의 `ownerId`)
- 권한은 수정과 동일 (관리자 또는 본인). 현재 담당자를 다시 고르면 이전하지 않음
- 이전 대상: 활성 직원만 (삭제·초대 미완료(`password` null)·VIEWER 제외). 서버에서도 동일하게 검증
- 이전 시 매장 담당자 함께 이전 여부를 모달 안 확인 단계에서 선택 (`돌아가기` / `코스만 이전` / `매장도 함께 이전`)
  - 함께 이전 범위: 코스 내 활성 매장 중 **담당자가 기존 코스 담당자이거나 미지정**인 매장만. 다른 직원 담당 매장은 유지
  - 해당 매장이 0개면 확인 없이 코스만 이전
- 이전된 코스는 본인 필터 목록에서 빠짐 (새 담당자 필터에서 조회)

### 삭제된 매장의 멤버
- 조회(GET)와 수정 응답(PUT)에서는 삭제된 매장의 멤버를 제외한다
- 코스 수정(PUT)은 멤버를 지우고 다시 만들지만 **삭제된 매장의 멤버는 지우지 않고 보존**한다 (화면에 안 보여 요청에 빠지므로). 관리자가 매장을 복구하면 삭제 전 `order` 그대로 코스에 다시 나타난다

### 일괄 생성
- 템플릿 적용 시 모든 매장의 WorkRecord 일괄 생성
- 소프트 삭제된 매장은 자동 제외 (에러 메시지 표시, 나머지 정상 처리)
- 동일 날짜 + 동일 매장 중복 레코드 건너뛰기
- 생성된 WorkRecord의 `sortOrder`에 멤버 `order` 값 반영

### 유저 필터
- 코스 목록에서 생성자 기준 필터링 가능
- 공통 `UserFilter` 컴포넌트 사용 (`src/components/common/user-filter.tsx`)

---

## 파일 구조

```
store-templates/
├── page.tsx
├── components/
│   ├── store-templates-client.tsx  # 메인 클라이언트 컴포넌트
│   ├── store-template-card.tsx     # 템플릿 카드
│   ├── store-template-modal.tsx    # 템플릿 추가/수정 모달
│   └── index.ts
└── hooks/
    └── use-store-templates.ts      # 템플릿 CRUD
```

---

## 관련 API

- `GET/POST /api/store-templates` - 템플릿 목록/생성
- `GET/PUT/DELETE /api/store-templates/[id]` - 템플릿 CRUD
- `POST /api/store-templates/[id]/apply` - 템플릿 적용 (일괄 생성)
- `GET /api/admin/deleted-store-templates` - 삭제된 코스 목록 (ADMIN/VIEWER)
- `POST /api/admin/deleted-store-templates/[id]/restore` - 삭제된 코스 복구 (ADMIN)

---

## 관련 페이지

- `/store-templates` - 템플릿 목록
- 템플릿 등록/수정 모달
- 근무기록 페이지의 템플릿 선택 모달
