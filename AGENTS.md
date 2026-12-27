# Small-Shop ERP

자영업 간단 ERP 시스템 - Next.js 16 App Router 기반

## 개발 명령어

```bash
pnpm dev              # 개발 서버
pnpm build            # 프로덕션 빌드
pnpm lint             # 린트
pnpm prisma studio    # DB GUI
```

## 기술 스택

- **Frontend**: React 19, TypeScript, Tailwind CSS 4, shadcn/ui
- **Backend**: Next.js API routes
- **Database**: PostgreSQL + Prisma 7
- **Auth**: Auth.js v5 (Credentials + JWT)
- **Storage**: Supabase Storage (이미지 업로드)
- **Forms**: react-hook-form + zod
- **Data Fetching**: TanStack Query (react-query) - 401 전역 처리
- **DnD**: @dnd-kit (드래그앤드롭 정렬)
- **Excel**: ExcelJS (엑셀 내보내기)
- **Charts**: Recharts (차트)
- **Toast**: Sonner (토스트 알림)
- **Icons**: Lucide React
- **Date**: date-fns
- **Theme**: next-themes

## 라우트 구조

```
src/app/
├── (auth)/              # 인증 관련 AGENTS.md만 존재 (페이지 없음)
├── (with-nav)/          # 네비게이션 포함 (Header + BottomNav)
│   ├── layout.tsx       # 세션 검증 + AppProviders
│   ├── work-records/    # 근무기록 (캘린더 + 리스트)
│   ├── stores/          # 매장 관리
│   ├── store-templates/ # 순회 코스 템플릿
│   ├── expenses/        # 경비 (미구현, AGENTS.md만 존재)
│   ├── profile/         # 프로필 (비밀번호 변경)
│   └── admin/           # 관리자 전용
│       ├── page.tsx     # 관리자 랜딩 페이지
│       ├── dashboard/   # 대시보드
│       ├── analytics/   # 지역·직원 분석 (수도권 지도 → 서울·인천 확대, 직원별 지역, 요일 히트맵, 매장 삭제 추이)
│       ├── staff/       # 직원 관리
│       ├── outstanding/ # 미수금 관리
│       ├── collections/ # 수금 관리
│       ├── costs/       # 비용 관리
│       ├── notices/     # 공지 관리
│       └── deleted-stores/ # 삭제 매장 복구
├── register/            # 회원가입
├── api/                 # API 라우트
├── maintenance/         # 점검 페이지 (MAINTENANCE_MODE 활성 시 rewrite 대상)
├── layout.tsx           # 루트 레이아웃 (fonts, providers)
└── page.tsx             # 로그인 페이지 (/)
```

## 소스 구조

```
src/
├── auth.ts              # NextAuth.js 메인 설정 (Credentials, JWT, Prisma adapter)
├── auth.config.ts       # NextAuth.js Edge 설정 (authorized 콜백, 리다이렉트)
├── middleware.ts         # Edge 미들웨어 (인증 라우트 보호)
├── components/
│   ├── ui/              # shadcn/ui 컴포넌트 (14개)
│   ├── common/          # 공통 레이아웃 컴포넌트
│   │   ├── header.tsx
│   │   ├── bottom-nav.tsx
│   │   ├── error-view.tsx
│   │   ├── loading-view.tsx
│   │   ├── mount-on-first-open.tsx  # 모달을 처음 열 때 마운트 (지연 로드 모달용)
│   │   ├── searchable-dropdown.tsx
│   │   ├── user-filter.tsx
│   │   ├── address-button.tsx        # 카드 주소 버튼 (모바일 지도 앱 연동 / 데스크톱은 임시로 네이버지도 웹·복사 선택)
│   │   ├── address-action-sheet.tsx  # 주소 동작 선택 시트 (카카오맵/네이버지도/티맵/복사 + 선택 기억하기)
│   │   └── address-search-dialog.tsx  # 주소 검색 (Kakao 우편번호 서비스 임베드)
│   └── providers/
│       ├── app-providers.tsx  # QueryClient, 테마, 401 전역 처리
│       └── address-action-provider.tsx  # 주소 탭 동작 전역 Provider (선택 시트 1개 관리)
├── hooks/               # 전역 커스텀 훅
│   ├── use-dropdown-state.ts
│   ├── use-is-mobile.ts
│   ├── use-is-touch-device.ts            # (pointer: coarse) 터치 기기 판별
│   ├── use-address-action-preference.ts  # 주소 탭 동작 기억값 (localStorage, 기기별)
│   ├── use-session-sync.ts               # 같은 브라우저의 탭 간 로그아웃 동기화 (BroadcastChannel)
│   └── use-users.ts
├── lib/                 # 유틸리티 & 라이브러리
│   ├── api-client.ts        # API fetch 래퍼 (인증 헤더)
│   ├── api-response.ts      # API 응답 헬퍼 (success/error)
│   ├── auth-guard.ts        # 인증 검증 유틸 (requireAuth/Admin/WriteAccess/AdminRead)
│   ├── collection-utils.ts  # 수금 관련 계산
│   ├── session-policy.ts    # 로그인 유지 정책 (일반 12시간·세션 쿠키 / 자동 7일, 토큰 만료·쿠키 후처리. Edge 호환)
│   ├── sales-utils.ts       # 매출 원금(salesAmount) 규칙, 이월 항목 판별, 집계 기준일
│   ├── date-utils.ts        # 날짜 포매팅 (KST)
│   ├── excel/               # 엑셀 내보내기
│   │   ├── monthly-report.ts
│   │   ├── utils.ts
│   │   └── types.ts
│   ├── reports/             # 집계 리포트 빌더
│   │   ├── daily-cash-collection.ts  # 일별 직원 현금 수금 집계
│   │   └── sales-sql.ts     # 집계 SQL 공용 조각 (KST 변환식, 매출 금액식. 대시보드·분석 공유, 서버 전용)
│   ├── get-session.ts       # 서버사이드 세션 조회
│   ├── get-token.ts         # JWT 토큰 조회
│   ├── image-compression.ts # 업로드 전 이미지 리사이즈·JPEG 압축
│   ├── invite.ts            # 초대 코드 유틸
│   ├── ai-crawlers.ts       # AI 크롤러/에이전트 User-Agent 목록·판별 (robots.ts·미들웨어 공유)
│   ├── korean-to-english.ts # 한글 입력 처리
│   ├── map-links.ts         # 주소 → 지도 앱(카카오맵/네이버지도/티맵) 연동 URL, 주소 복사
│   ├── postcode.ts          # Kakao 우편번호 서비스 스크립트 로더, 선택 주소 추출
│   ├── kakao-local.ts       # Kakao 로컬 API 키워드 장소 검색 (서버 전용, KAKAO_REST_API_KEY)
│   ├── store-place.ts       # 매장 kakaoPlaceId 중복 확인 (서버 전용)
│   ├── store-deletion.ts    # 매장 삭제 사유 라벨·zod 스키마·표시 문구 (클라이언트 공용)
│   ├── prisma.ts            # Prisma 클라이언트 싱글톤
│   ├── preload-on-idle.ts   # 유휴 시간에 지연 로드 청크 미리 받기
│   ├── region.ts            # 주소 → 서울 자치구/인천 구·군/경기 시·군/기타 시도/미분류 판별 (표기 통일, 2026-07 인천 개편·전남광주 통합 반영)
│   ├── query-client.ts      # React Query 클라이언트 설정 (staleTime 기본 5초, 4xx 재시도 안 함, 401 전역 처리)
│   ├── role-utils.ts        # 역할 권한 체크 유틸 (VIEWER 등)
│   ├── supabase.ts          # Supabase 클라이언트 설정
│   ├── utils.ts             # 범용 유틸리티
│   └── validations.ts       # Zod 검증 스키마
└── types/
    ├── next-auth.d.ts       # NextAuth 타입 확장
    └── analytics.ts         # 분석 API 응답 타입 (API·훅 공유, 매장 삭제 추이 포함)
```

## API 라우트

```
src/app/api/
├── auth/
│   ├── [...nextauth]/route.ts          # NextAuth 핸들러
│   └── session/route.ts                # GET 세션 조회
├── register/
│   ├── verify/route.ts                 # POST 초대 코드 검증
│   └── complete/route.ts               # POST 회원가입 완료
├── users/route.ts                      # GET 사용자 목록
├── profile/password/route.ts           # PATCH 비밀번호 변경
├── stores/
│   ├── route.ts                        # GET/POST 매장 목록/생성
│   └── [id]/route.ts                   # GET/PUT/DELETE 매장 CRUD (DELETE는 삭제 사유 필수 + 삭제 이력 기록)
├── store-templates/
│   ├── route.ts                        # GET/POST 템플릿 목록/생성
│   └── [id]/
│       ├── route.ts                    # GET/PUT/DELETE 템플릿 CRUD
│       ├── apply/route.ts             # POST 템플릿 적용 (일괄 생성)
│       └── items/route.ts             # GET 챙길 물품 (코스 순서대로 매장별 기본 품목)
├── work-records/
│   ├── route.ts                        # GET/POST 근무기록 목록/생성
│   ├── [id]/
│   │   ├── route.ts                    # GET/PUT/DELETE 근무기록 CRUD
│   │   └── save-store/route.ts        # POST 매장 저장
│   ├── store-visits/route.ts          # GET 매장 방문 이력 (months/status 선택 파라미터)
│   ├── store-uncollected/route.ts     # GET 매장별 미수금
│   ├── batch-collect/route.ts         # PATCH 일괄 수금처리
│   ├── bulk/route.ts                  # POST 일괄 삭제
│   ├── reorder/route.ts               # PATCH 근무기록 순서 변경
│   └── daily-cash-collection/route.ts # GET 일별 직원 현금 수금 집계 (ADMIN)
├── collection-requests/
│   ├── route.ts                        # GET/POST 수금 요청 목록/생성
│   └── [id]/
│       ├── route.ts                    # GET/PUT/DELETE 수금 요청 CRUD
│       ├── approve/route.ts           # POST 승인
│       └── reject/route.ts            # POST 거부
├── expenses/
│   └── daily-cost/route.ts            # POST 일일 비용 기록
├── notices/
│   └── latest/route.ts                # GET 최신 공지 조회
├── cron/
│   └── generate-recurring-costs/route.ts  # POST 고정비용 자동 생성
├── places/search/route.ts              # GET 매장 검색 (Kakao 키워드 장소 검색 프록시, 쓰기 권한, 키 없으면 503)
├── upload/route.ts                     # POST 파일 업로드 (Supabase)
└── admin/
    ├── dashboard/route.ts              # GET 대시보드 데이터 (period/year/month, 일별 모드는 전월·전전월 비교 포함)
    ├── analytics/
    │   ├── route.ts                    # GET 지역·직원·요일 분석 (period=month|year, year, month, userId. ADMIN/VIEWER)
    │   └── store-deletions/route.ts    # GET 매장 삭제 추이·사유별 증감 (period=month|year, year, month. ADMIN/VIEWER)
    ├── staff/
    │   ├── route.ts                    # GET/POST 직원 목록/초대
    │   └── [id]/route.ts              # DELETE 직원 삭제 (soft delete)
    ├── create-invite/route.ts          # POST 초대 코드 생성
    ├── outstanding/
    │   ├── route.ts                    # GET 미수금 목록 (date/store 필터, store는 agedOnly 지원)
    │   └── batch-collect/route.ts     # POST 일괄 수금
    ├── collection-history/route.ts     # GET 수금 이력
    ├── costs/
    │   ├── route.ts                    # GET/POST 비용 목록/생성
    │   └── [id]/route.ts              # PUT/DELETE 비용 수정/삭제
    ├── recurring-costs/
    │   ├── route.ts                    # GET/POST 고정비용 목록/생성
    │   └── [id]/route.ts              # PUT/DELETE 고정비용 수정/삭제
    ├── notices/
    │   ├── route.ts                    # GET/POST 공지 목록/생성
    │   └── [id]/route.ts              # PUT/DELETE 공지 수정/삭제
    ├── deleted-stores/
    │   ├── route.ts                    # GET 삭제된 매장 목록 (ADMIN/VIEWER, 삭제 사유·이력 포함)
    │   └── [id]/restore/route.ts      # POST 매장 복구 (ADMIN, 삭제 이력에 복구 시각 기록)
    ├── deleted-store-templates/
    │   ├── route.ts                    # GET 삭제된 코스 목록 (ADMIN/VIEWER)
    │   └── [id]/restore/route.ts      # POST 코스 복구 (ADMIN)
    └── export/monthly/route.ts         # POST 월간 엑셀 내보내기
```

## 주요 도메인

| 도메인 | 경로 | 설명 |
|--------|------|------|
| 인증 | `/`, `/register` | 로그인, 회원가입 |
| 매장 | `/stores` | 매장 정보 관리 |
| 근무기록 | `/work-records` | 방문 기록, 거래 내역, 수금 요청, 일일 비용 |
| 순회 템플릿 | `/store-templates` | 매장 그룹/코스 관리, 코스별 챙길 물품 |
| 경비 | `/expenses` | 경비 기록 관리 (미구현) |
| 프로필 | `/profile` | 비밀번호 변경, 이 기기 설정(주소 탭 동작) |
| 관리자 | `/admin/*` | 대시보드, 분석(지역·직원·요일·매장 삭제 추이), 직원관리, 미수금, 수금, 비용, 공지, 삭제 매장 복구, 엑셀 내보내기 |

## 데이터 모델 (Prisma)

### 핵심 모델
- **User**: 사용자 (loginId, name, password, role, inviteCode, isDeleted)
- **Store**: 매장 (name, address, managerName, PaymentType, coordinates, receiptType, note, assignedUserId, isDeleted, deletedAt)
- **StoreItem**: 매장 기본 품목 (storeId, name, amount, quantity)
- **StoreDeletionLog**: 매장 삭제 이력 (storeId, storeNameSnapshot, storeAddressSnapshot, reason, reasonDetail, deletedAt, deletedByUserId, restoredAt, restoredByUserId)
  - 삭제 1번 = 1줄, 복구 시 줄은 남기고 `restoredAt`만 채움. `reason = null`은 기능 도입 전 삭제분 백필("기록 없음")
- **WorkRecord**: 방문 기록 (date, storeId, userId, collectionStatus, imageUrl, snapshots, sortOrder, collectedAt, collectedByUserId)
- **RecordItem**: 거래 상세 (workRecordId, name, amount, salesAmount, quantity)
  - `amount`: 현재 잔액(수금 장부). 수금 처리 시 0, 이월 수금 시 마지막 건으로 이동
  - `salesAmount`: 매출 원금. 등록 시점 amount와 동일, 수금 처리로 변하지 않음. 이월 수금 항목은 0. 백필 없이 `SALES_AMOUNT_CUTOVER_DATE`(`src/lib/sales-utils.ts`)부터 수집
- **Expense**: 비용 (date, userId, title, amount, description, isAutoGenerated)
- **StoreTemplate**: 순회 코스 (name, description, userId, isDeleted, deletedAt, deletedById). 삭제는 soft delete, 멤버 보존
- **StoreTemplateMember**: 코스 매장 (templateId, storeId, order)
- **CollectionRequest**: 수금 확인 요청 (storeId, storeNameSnapshot, requesterId, status, reviewerId, reviewedAt)
- **CollectionRequestItem**: 요청 대상 레코드 (collectionRequestId, workRecordId)
- **RecurringCost**: 고정비용 (name, amount, frequency, isActive, userId)
- **Notice**: 공지사항 (title, content, expiresAt, authorId)
- **RefreshToken**: 리프레시 토큰 (userId, tokenHash, expiresAt, rememberMe)

### 실험용 Clone 모델 (FK 없는 self-contained 복제 테이블)
- **StoreClone / WorkRecordClone / RecordItemClone**: 원본 데이터를 안전하게 복제해 실험/수정 작업에 사용. 원본 ID는 `sourceId` 컬럼으로만 추적하고 FK 관계 없음. 운영 화면/API에서는 참조하지 않음.

### Enum
- **Role**: ADMIN, USER, VIEWER
- **PaymentType**: CASH, ACCOUNT, CARD
- **ReceiptType**: NONE, SIMPLE_RECEIPT, TRANSACTION_STATEMENT
- **CollectionStatus**: UNCOLLECTED, COLLECTED, CLOSED
- **RecurringCostFrequency**: WEEKLY, MONTHLY
- **CollectionRequestStatus**: PENDING, APPROVED, REJECTED
- **StoreDeletionReason**: CLOSED(폐업), STORE_REASON(매장사유), TRANSFERRED(양도), OTHER(기타, reasonDetail 직접 입력)

## 인증 시스템

- **JWT 세션**: Auth.js JWT 전략, 토큰의 `rememberMe`로 로그인 방식 구분 (DB 저장 없음)
  - **일반 로그인**: 세션 쿠키(브라우저 종료 시 로그아웃) + 토큰 12시간. 접속 시 남은 시간이 1시간 이하이면 만료 시각을 1시간 연장
  - **자동 로그인**("로그인 상태 유지" 체크): 토큰 7일. 접속하면 그 시점부터 7일로 연장(마지막 연장 후 10분 지났을 때), 7일 미접속 시 로그아웃. 쿠키는 만료 안내를 위해 토큰보다 30일 더 남긴다 (로그인 여부는 토큰으로만 판단)
  - 만료 정책은 `lib/session-policy.ts` + `auth.config.ts`(미들웨어 공용)에 둔다. `auth.ts`에만 두면 미들웨어가 요청마다 Auth.js 기본값 30일로 재발급한다
  - 미들웨어는 만료 시각이 바뀐 경우에만 세션 쿠키를 보낸다 (로그아웃과 동시에 처리되던 응답이 삭제된 쿠키를 되살리는 문제 방지)
  - **만료 안내**: 세션 쿠키가 있는데 인증되지 않으면 만료로 보고 `/?sessionExpired=true`로 보내 로그인 화면에서 토스트 1회 표시. 로그아웃·미로그인·브라우저 종료(일반 로그인)는 쿠키가 없어 안내하지 않는다. 만료된 쿠키는 화면을 여는 요청에서만 지운다 (prefetch·API 요청이 먼저 지우면 안내가 빠짐)
  - **탭 간 로그아웃**: 한 탭에서 로그아웃하면 쿠키가 지워진 뒤 `BroadcastChannel`로 알리고, 같은 브라우저의 다른 탭은 `/`로 이동한다 (`hooks/use-session-sync.ts`, `AppProviders`에서 구독). 신호를 받은 탭은 `signOut()`을 다시 호출하지 않는다 (늦게 받은 탭이 새로 로그인한 사용자를 로그아웃시키는 문제 방지)
- **세션 검증**: 미들웨어(auth 콜백) → layout.tsx(user.id 체크) 2단계

### 세션 처리 흐름 (2단계)

1. **미들웨어 (auth.config.ts)**: `auth?.user` 존재 여부 (비로그인 차단. 페이지는 로그인 화면으로 리다이렉트, API는 401 JSON)
2. **layout.tsx**: `user.id` 체크 (무효 세션 차단)

### 역할 (Role)
- **ADMIN**: 모든 기능 접근 (읽기/쓰기)
- **USER**: 근무기록, 매장, 템플릿 관리
- **VIEWER**: 읽기 전용 계정, 관리자 대시보드만 접근 가능

### 향후 구현 예정 (미구현)
- 기기별 강제 로그아웃 / 비밀번호 변경 시 다른 기기 로그아웃 (`RefreshToken` 테이블은 현재 발급 로직 없음)

## 운영 모드

- **점검 모드**: `MAINTENANCE_MODE=true|1|on` 환경변수로 토글. 미들웨어가 모든 페이지는 `/maintenance` 로 rewrite, 모든 API(`/api/auth`, `/api/cron` 포함)는 503 JSON 응답으로 차단한다. 해제는 변수 제거 또는 `false`.
- **검색·AI 수집 금지**: `app/robots.ts`(전체 Disallow + AI 봇 명시), 루트 메타 `robots`(noindex 등), `next.config.ts` 전 경로 `X-Robots-Tag` 헤더, 미들웨어에서 AI 봇 User-Agent(`lib/ai-crawlers.ts`)는 403. `/robots.txt`는 인증·점검 모드와 무관하게 통과. 새 AI 봇은 `lib/ai-crawlers.ts`에 추가. UA를 위장하는 봇은 막지 못하므로 필요하면 Vercel Firewall의 AI Bots 관리 규칙을 함께 켠다.

## 규칙

- 한글 주석 사용
- shadcn/ui (new-york 스타일)
- zod 유효성 검사
- 작업할 때는 반드시 브랜치를 만들고 작업할 것
- 스키마 변경 시 `prisma db push` 대신 `prisma migrate dev` 사용 (마이그레이션 히스토리 유지)
- React 19 환경: `useEffect` 내 직접 `setState` 호출 금지 — URL/props 파생값은 `useMemo`로, 외부 시스템(matchMedia 등) 구독은 `useSyncExternalStore`로 처리. 외부 prop 트리거 동기화처럼 회피가 어려운 경우만 블록 단위 `eslint-disable`로 정당화 주석과 함께 허용
- TypeScript `any` 캐스팅 회피 — 불가피하면 `as unknown as T` 경유로 명시적 우회
- 프론트 성능 (초기 번들·요청 최소화)
  - 모달은 `next/dynamic`(`ssr: false`)으로 분리하고 `MountOnFirstOpen`으로 감싸 처음 열 때 마운트한다. 로더 함수(`const loadX = () => import("./x")`)를 하나 만들어 `dynamic()`과 `preloadOnIdle()`에 같이 넘긴다 (`import()` 호출 위치가 다르면 같은 파일이라도 청크가 따로 생성됨)
  - 모달 안의 조회는 `enabled: open`으로 열려 있을 때만 실행한다
  - 지연 마운트되는 모달은 `open=true` 상태로 처음 마운트되어도 올바르게 초기화되어야 한다 (마운트 시점에 상태를 지우는 effect 금지 — 예: `work-record-modal`의 휴업&폐업 해제 시 이미지 초기화는 상태 전환 시에만 실행)
  - recharts 등 무거운 라이브러리는 화면 일부를 컴포넌트로 분리해 지연 로드한다 (예: `admin/dashboard/components/dashboard-charts.tsx`)
  - 레이아웃/공용 컴포넌트는 `@/components/common` 배럴 대신 개별 파일에서 import한다 (배럴을 거치면 쓰지 않는 컴포넌트까지 초기 번들에 포함될 수 있음)

## 하네스: Claude × Codex 협업 (MCP 기반)

**목표:** 이 ERP 프로젝트의 모든 코드 변경을 **Claude(오케스트레이터/QA) ↔ Codex(코드 작성) 협업**으로 처리한다. Claude는 도메인 컨텍스트 수집·계획·검증을, 실제 파일 편집은 Codex MCP가 담당한다.

**최우선 트리거 규칙 (필수):**

이 프로젝트의 코드 변경 작업은 **반드시 `erp-feature-builder` 스킬을 먼저 사용한다.** 글로벌 에이전트(api-architect, openapi-docs-expert, ui-design-expert, ui-engineer)보다 항상 우선한다. 이유:

- 이 ERP의 도메인 규칙(스냅샷 필드, KST 타임존, VIEWER 권한, 마이그레이션 정책)을 글로벌 에이전트는 모른다
- 이 프로젝트의 회귀 패턴(API↔프론트 shape 불일치, VIEWER UI 누락)이 빈번하여 incremental QA가 필수
- 한국어 도메인 문서(AGENTS.md/AGENTS.local.md 21개)를 분석하는 컨텍스트 수집 절차가 별도로 정의됨

**트리거 키워드 (이 중 하나라도 해당하면 erp-feature-builder 사용):**
- 도메인: 근무기록, 매장, 거래처, 순회, 템플릿, 미수금, 수금, 비용, 고정비용, 공지, 직원, 관리자, 대시보드, 경비, 프로필, 회원가입, 로그인
- 기술: API 라우트, Prisma, 마이그레이션, 스키마, 페이지, 컴포넌트, 모달, shadcn, TanStack Query, react-hook-form, zod
- 권한: ADMIN, USER, VIEWER, 역할, 권한 가드
- 작업 유형: 추가, 수정, 삭제, 변경, 개선, 버그, 회귀, 리팩터링, 업데이트, 보완, 재실행

**트리거하지 않는 경우:**
- 단순 질문 ("이 함수가 뭐 해?"), 코드 읽기만 요청, 일반 프로그래밍 질문
- 사용자가 명시적으로 글로벌 에이전트 호출 요청 (예: "ui-engineer로 해줘")

**역할 분담:**

| 주체 | 책임 |
|------|------|
| **Claude (오케스트레이터)** | 도메인 분석, 영향 범위 매핑, 작업 분해, Codex 호출용 사양서(brief) 작성, QA 검증, 사용자 보고 |
| **Codex MCP (실행자)** | Prisma 스키마 변경, 마이그레이션 실행, API 라우트 구현, 페이지/컴포넌트 구현, lint/tsc 자체 수정 |

**MCP 호출 규약:**

- Codex는 `.mcp.json`에 정의된 `codex` 서버를 통해 호출한다 (MCP 도구 이름: `mcp__codex__codex` 또는 동등 이름)
- Claude는 직접 `Edit`/`Write`로 코드를 편집하지 않는다 (사양서·계획·QA 보고만 직접 작성)
- 예외: skills/agents 메타 파일, 1줄 단순 수정, 사용자가 명시적으로 Claude 직접 작업을 지시한 경우

**구성:**
- 오케스트레이터 스킬: `erp-feature-builder` (Codex MCP 호출 흐름 정의)
- 컨텍스트/규칙 스킬 5개: `erp-domain-context`, `erp-schema-rules`, `erp-api-patterns`, `erp-ui-patterns`, `erp-qa-checks` — Codex에게 전달할 brief의 출처
- 에이전트 5명(`erp-domain-analyst`, `erp-schema-architect`, `erp-backend-engineer`, `erp-frontend-engineer`, `erp-qa-validator`): **Codex에 보낼 brief의 역할별 템플릿**으로 사용. Claude의 Task agent로 호출하지 않음

**변경 이력:**
| 날짜 | 변경 내용 | 대상 | 사유 |
|------|----------|------|------|
| 2026-04-25 | 초기 구성 — ERP 풀스택 개발 팀 + 오케스트레이터 + 5개 전용 스킬 | 전체 | 도메인 회귀 패턴(권한/타임존/스냅샷/shape 불일치) 사전 차단 |
| 2026-05-05 | 코드 작성을 Codex MCP에 위임. CLAUDE.md → AGENTS.md 통합 | 전체 | 단일 도메인 문서(AGENTS.md)로 Codex와 Claude가 동일 컨텍스트 공유 |
| 2026-05-16 | 현재 구현 반영 — 점검 모드, daily-cash-collection API, Store 소프트 삭제 필드, Clone 모델, `src/lib/reports/` 추가 | 라우트/모델/lib 섹션 | 그동안 추가된 기능(현금 수금 집계, MAINTENANCE_MODE, Sandbox Clone 테이블)을 문서와 일치시킴 |
| 2026-05-29 | 미수금 장기 미수(2달 이상) 필터·알림 배너 반영, batch-collect 메서드 PATCH→POST 정정 | outstanding AGENTS.md, 루트 API 섹션 | 신규 장기 미수 기능 문서화 및 실제 라우트 메서드와 불일치 수정 |
| 2026-09-03 | RecordItem.salesAmount(매출 원금) 추가, 대시보드 매출 집계를 salesAmount 기준으로 전환 + 전월/전년 비교 | 데이터 모델, lib, dashboard AGENTS.md | 일괄 수금 시 amount가 0/이월 처리되어 과거 날짜 매출이 사라지는 문제. 매출 추이용 값을 별도 필드로 고정 보관 |
| 2026-09-03 | 근무기록 수정(PUT) 시 기존 품목의 salesAmount 보존 (`toRecordItemDataPreservingSales`: 품목 단위 매칭 + 기록 단위 합계 보존) | lib/sales-utils, work-records/[id] API, work-records AGENTS.md | 수정은 품목 삭제 후 재생성 구조라, 수금 처리로 amount가 0이 된 기록을 어드민이 고치면 매출 원금이 0으로 덮어써지는 회귀 방지. 최상위 품목 1개에 기록 합계를 적는 현장 관행(품목명 변경/삭제 시 개별 매칭 실패)을 기록 합계 보존으로 반영. 기준일 09-03, 배포 전 생성 기록은 배포 직후 백필(salesAmount = amount)로 보정 |
| 2026-09-03 | 대시보드 전년 비교 제거, 전월 비교를 일별 모드 매출 차트에만 항상 표시, 툴팁 비교 라벨을 `MM/DD`로 (`chart[].compareLabel`), `compare` 쿼리 파라미터·응답 객체 및 총매출 카드 증감률 제거 | dashboard API/훅/컴포넌트, dashboard AGENTS.md | 비교 선택 UI 없이 매출 차트에서만 전월 대비를 제공. 호버 시 월 단위 라벨보다 해당 일자가 직관적 |
| 2026-09-05 | 대시보드 매출 추이 아래 누적 매출 차트 추가 (일별: 당월 누적 + 전월 같은 일자까지 누적 점선, 월별: 당해 연 누적). 현재 기간은 오늘(KST)/이번 달까지만 표시. 가로축은 당월/전월 중 일수가 많은 달 기준(응답 `compareTail[]` 추가) | dashboard API/훅/컴포넌트, dashboard AGENTS.md | 월/연 진행 매출과 전월 대비 누적 추이를 매출 추이와 같은 화면에서 한눈에 보기 위함. 9월(30일) 조회 시 8월 31일 매출이 잘려 전월 월 합계와 어긋나는 문제 해소 |
| 2026-09-29 | 프론트 성능 개선: 모달·대시보드 차트·달력 지연 로드(`next/dynamic` + `MountOnFirstOpen` + `preloadOnIdle`), 모달 조회를 열 때만 실행(`enabled: open`, FAB 열 때 미리 조회), with-nav 레이아웃 배럴 import 제거, Geist Mono 제거, 4xx 재시도 중단, 직원/매장/코스 목록 staleTime(5분/1분), 근무기록 카드 상세 영역을 처음 펼칠 때 렌더링(첨부 이미지 지연 다운로드), 업로드 전 이미지 압축(긴 변 1600px JPEG, 원본 20MB까지 허용), 검색 디바운스 1초→0.5초 + 결과 도착 전 이전 목록 유지, 순서 변경 시 캐시 동기화 | common/mount-on-first-open, lib/preload-on-idle·image-compression·query-client, work-records·stores·store-templates·admin(대시보드/비용/공지/직원/미수금) 컴포넌트·훅, work-records·dashboard AGENTS.md | 주요 페이지의 첫 로드 JS(gzip)를 약 19~125KB 줄이고, 쓰지 않는 모달용 전체 매장/코스/직원 목록 조회와 접힌 카드의 원본 사진 다운로드를 없애 모바일 첫 로드와 업로드 시간을 단축 |
| 2026-09-29 | 매장/근무기록 카드 주소 탭 시 모바일(터치 기기)은 선택 시트(카카오맵/네이버지도/주소 복사) 표시, "선택 기억하기" 시 다음부터 바로 실행. 기억값은 localStorage(기기별, DB 저장 안 함)이며 내 정보 > 이 기기 설정에서 변경/해제. 데스크톱은 기존대로 즉시 복사 | common/address-*, providers/address-action-provider, hooks/use-is-touch-device·use-address-action-preference, lib/map-links, profile AGENTS.md | 현장 순회 중 주소를 복사해 지도 앱에 붙여넣는 번거로움 해소. 직원마다 쓰는 지도 앱이 달라 선택형으로 제공하고 기기별로 기억 |
| 2026-09-30 | [임시] 데스크톱에서도 주소 클릭 시 선택 시트 표시 (네이버지도 웹 새 탭 / 주소 복사, 카카오맵 숨김). 저장값이 kakao여도 데스크톱은 네이버지도 웹. `DESKTOP_ADDRESS_SHEET_ENABLED`(lib/map-links)로 토글 | common/address-*, providers/address-action-provider, lib/map-links, profile AGENTS.md | PC에서도 주소를 바로 지도로 확인하기 위함. 데스크톱엔 지도 앱이 없어 웹 지도로 연결 |
| 2026-09-29 | 매장 모달 주소 칸에 "주소 검색" 버튼 추가 (Kakao 우편번호 서비스 임베드, 모바일 풀스크린). 선택 시 도로명/지번 기본 주소만 채우고 층·호수는 직접 입력, 직접 입력도 계속 허용 | common/address-search-dialog, lib/postcode, stores/store-modal, stores AGENTS.md | 자유 입력 주소의 오타·시군구 누락·설명식 주소로 지도 검색이 실패하는 문제 방지. 키 발급·비용 없이 표준 주소를 저장 |
| 2026-09-29 | 매장 모달 매장명 옆 "매장 검색"(상호 검색) 추가 — Kakao 로컬 키워드 장소 검색을 서버 프록시(`GET /api/places/search`)로 호출, 선택 시 주소·좌표·`kakaoPlaceId` 저장. `KAKAO_REST_API_KEY` 미설정 시 버튼 숨김 + API 503(기존 동작 그대로). 매장 POST/PUT에 `kakaoPlaceId` 중복 확인(활성 매장 중복 409, 삭제 매장 연결은 해제) | lib/kakao-local, lib/store-place, api/places/search, api/stores, stores/place-search-dialog, stores/store-modal, .env.example, stores AGENTS.md | 우편번호 서비스는 상호로 검색되지 않아 상호만 아는 매장을 등록하기 어려움. 키 없이 배포돼도 영향 없도록 기능 플래그를 서버 환경변수로 둠 |
| 2026-09-30 | 주소 탭 선택지에 티맵 추가 (`tmap://search?name=` 통합 검색, Android 패키지 `com.skt.tmap.ku`). 웹 지도가 없어 미설치 시 Android는 Play 스토어, iOS는 App Store 설치 안내 토스트. 데스크톱 시트에서는 숨기고 저장값이 tmap이어도 네이버지도 웹 | lib/map-links, common/address-action-sheet, providers/address-action-provider, profile AGENTS.md | 차량 순회 직원 중 티맵을 쓰는 경우가 있어 선택지로 제공 |
| 2026-10-03 | 매장 코스 담당자 이전 — 코스 수정 모달에 "코스 담당자" 선택 추가(관리자 또는 본인, 현재 담당자·VIEWER·삭제 직원 제외), 이전 시 모달 안 확인 단계에서 코스 내 매장 담당자 함께 이전 여부 선택(기존 코스 담당자 담당·미지정 매장만 변경). PUT `/api/store-templates/[id]`에 `ownerId`·`transferStores`, 응답 `transferredStoreCount` 추가 | api/store-templates, store-templates 모달·클라이언트·훅, hooks/use-users, store-templates AGENTS.md | 직원 간 순회 코스 인수인계 시 코스 재생성과 매장별 담당자 수동 변경을 없애기 위함. 다른 직원 담당 매장을 실수로 가져가지 않도록 이전 범위를 제한 |
| 2026-11-04 | 대시보드 일별 모드 매출 추이·월 누적 매출 차트에 전전월 라인 추가 (전월 청록 파선 / 전전월 분홍 점선으로 색 구분, 범례 "전전월", 툴팁은 `MM/DD`). 응답 `chart[]`·`compareTail[]`에 `compare2Revenue`·`compare2Label` 추가, 누적 차트 가로축은 세 달 중 가장 긴 달 기준 | dashboard API/훅/컴포넌트, dashboard AGENTS.md | 전월뿐 아니라 전전월 매출 흐름도 같은 차트에서 함께 비교하기 위함 |
| 2026-11-04 | 매장 카드 헤더에 "방문일" 버튼 추가 (접힌 상태에서도 보임) → 최근 3개월 수금완료(COLLECTED) 방문일 모달 (KST 날짜 중복 제거, 최신순·월별 묶음, "N일 전"). `GET /api/work-records/store-visits`에 선택 파라미터 `months`(1~12, 기본 6)·`status` 추가 (기존 호출 동작 그대로), `useStoreVisits`에 옵션 인자 추가 | api/work-records/store-visits, work-records/hooks/use-store-visits, stores 카드·클라이언트·방문일 모달, stores·work-records AGENTS.md | 근무기록 카드에서만 볼 수 있던 방문 이력을 매장 목록에서 아무 매장이나 바로 확인하기 위함. 펼침 영역에 다 넣으면 카드가 길어져 버튼 + 모달로 분리 |
| 2026-11-16 | 삭제 매장 복구 — 관리자 "삭제 매장" 화면(`/admin/deleted-stores`) 추가: 삭제된 매장 목록(검색, 같은 이름·주소 활성 매장 경고) + 복구 버튼 → 재확인 모달 → 복구(ADMIN 전용, VIEWER는 조회만). 복구는 `isDeleted`/`deletedAt`만 되돌리며 매장 목록·코스·대시보드 "제거된 매장"에 함께 반영. 코스 수정 시 삭제된 매장의 멤버를 지우지 않고 보존. 대시보드 "제거된 매장" 카드에 "복구 관리" 링크, 매장 삭제 시 `["admin"]` 캐시 무효화 | api/admin/deleted-stores, api/store-templates/[id], admin/deleted-stores, common/bottom-nav, dashboard-content, stores/hooks/use-stores, admin·deleted-stores·stores·store-templates·dashboard AGENTS.md | 실수로 지운 매장을 되살릴 방법이 없어 재등록하면 근무기록·코스 연결이 끊김. 삭제된 사이 코스를 수정하면 멤버가 사라져 복구해도 코스에 돌아오지 않던 문제도 함께 해소 |
| 2026-12-06 | 관리자 "분석" 페이지 추가 — 수도권 지도(경기 시·군 + 서울·인천은 전체 합산 한 칸씩 → 누르면 구·군 지도로 확대. 매출·방문·매장 수 단계 구분도, 선택 지역 직원별 방문·상위 매장), 지도 밖 지역 칩(수도권 밖 시도/구·군·시 미분류/판별 실패), 직원별 근무 지역(방문 비중·근무일·매출), 직원×요일 히트맵(KST, 합계/요일 1회당). `GET /api/admin/analytics`(requireAdminRead), 주소 판별 `lib/region.ts`, 매출 SQL 조각을 `lib/reports/sales-sql.ts`로 추출해 대시보드와 공유, 응답 타입 `types/analytics.ts`. 경계는 SGIS 기반 admdongkor 2026-10 데이터(인천 구 개편·전남광주 통합 반영)를 SVG path로 미리 변환(지연 로드, 출처 표기). 마이그레이션 없음 | admin/analytics, api/admin/analytics, api/admin/dashboard, lib/region·reports/sales-sql, types/analytics, common/bottom-nav, analytics·admin AGENTS.md | 지역별 매장·매출과 직원별 근무 지역·요일 패턴을 한 화면에서 보기 위함. 매장이 수도권에 몰려 있어 전국 지도 없이 수도권만 시·군·구 단위로 보여 줌. 직원 기준은 실제 방문자(userId), 판별 실패 주소도 미분류로 집계해 대시보드 총매출과 일치 |
| 2026-12-21 | 코스 삭제를 soft delete로 전환 — `StoreTemplate`에 `isDeleted`·`deletedAt`·`deletedById`(삭제자, User FK SetNull) 추가, DELETE는 플래그·삭제자만 기록하고 멤버 보존(이미 삭제된 코스는 404). 목록·상세·수정·적용·매장 등록 시 코스 추가에서 삭제 코스 제외(404). 복구 API `GET /api/admin/deleted-store-templates`(ADMIN/VIEWER)·`POST .../[id]/restore`(ADMIN) 추가(화면 미구현). 삭제 매장 화면의 코스 수는 삭제되지 않은 코스만 집계. 수정·매장 등록 시 코스 추가는 트랜잭션 안에서 삭제 여부 재확인(동시 삭제 시 롤백 404), 코스 삭제 시 `["admin"]` 캐시도 무효화. 마이그레이션 `20261221000000_add_store_template_soft_delete` | prisma, api/store-templates, api/stores, api/admin/deleted-store-templates·deleted-stores, store-templates 훅, store-templates·admin·deleted-stores AGENTS.md | 관리자가 실수로 코스를 지우면 되살릴 방법도, 누가 지웠는지 알 방법도 없었음. 매장과 같은 soft delete로 데이터를 보존하고 삭제자를 기록 |
| 2026-12-21 | 매장 삭제 사유·이력 — 삭제 시 사유 선택 모달(폐업/매장사유/양도/기타, 기타는 직접 입력 1~200자) 추가. 삭제 이력 테이블 `StoreDeletionLog` 신설(삭제마다 1줄, 복구 시 `restoredAt`만 채움, 현재 삭제 매장은 마이그레이션에서 사유 없음으로 백필). `DELETE /api/stores/[id]` body `{ reason, detail? }` 필수. 삭제 매장 화면에 사유·삭제자·"삭제 N회"·지난 이력. 관리자 분석에 "매장 삭제 추이"(사유별 월별 누적 막대 12개월, 복구 포함/제외, 이번 vs 전월/전년 사유별 증감, 이번 기간 삭제 목록) + `GET /api/admin/analytics/store-deletions` | prisma(StoreDeletionLog, StoreDeletionReason), api/stores/[id], api/admin/deleted-stores, api/admin/analytics/store-deletions, lib/store-deletion, types/analytics, stores 삭제 모달·카드·훅, admin/deleted-stores, admin/analytics, stores·deleted-stores·analytics AGENTS.md | 매장이 왜 빠지는지(폐업·양도 등) 기록이 없어 거래처 감소 원인을 볼 수 없었음. Store 필드만으로는 삭제 → 복구 → 재삭제 시 이전 기록이 덮어써져 이력 테이블로 분리 |
| 2026-12-21 | 분석 "매장 삭제 추이"를 차트 중심으로 축소 — 화면에는 한 줄 요약 + 사유별 누적 막대(마우스 올림·탭 툴팁)만 두고, 요약 카드·사유별 증감 표·삭제 매장 목록은 "자세히 보기" 상세 모달(지연 로드, "삭제 매장 관리" 링크)로 이동. 복구 포함/제외 토글은 차트·모달 공유 | admin/analytics 컴포넌트(store-deletion-section·detail-modal·shared), analytics AGENTS.md | 분석 페이지가 길어 삭제 추이는 흐름만 보고, 세부 내용은 필요할 때 열어 보도록 |
| 2026-12-21 | 코스 카드 헤더에 "챙길 물품" 버튼 추가 → 코스 매장 순서대로 매장별 기본 품목(품목명 × 수량) 모달 (금액 숨김, 품목 없는 매장도 흐리게 유지, 조회 전용). `GET /api/store-templates/[id]/items`(requireAuth, 삭제 매장 제외), `useStoreTemplateItems` 훅, 모달 지연 로드. 마이그레이션 없음 | api/store-templates/[id]/items, store-templates 카드·클라이언트·훅·챙길 물품 모달, store-templates AGENTS.md | 순회 출발 전 코스에 필요한 매트·걸레 등을 매장별로 매장 화면을 하나씩 열지 않고 한 번에 확인하기 위함 |
| 2026-12-21 | 검색·AI 수집 금지 — `robots.ts`(전체 Disallow + AI 크롤러/에이전트 명시), 루트 메타 robots noindex·noarchive 등, 전 경로 `X-Robots-Tag` 헤더, 미들웨어 AI 봇 User-Agent 403(`lib/ai-crawlers.ts`, `/robots.txt`는 인증·점검 모드 우회). 소스 보호: `productionBrowserSourceMaps: false` 명시, `poweredByHeader: false` | app/robots, app/layout, middleware, next.config, lib/ai-crawlers, AGENTS.md | 사내 ERP 화면·데이터가 검색 색인이나 AI 학습·요약에 수집되지 않도록. robots.txt는 권고라 무시하는 봇을 위해 UA 차단을 함께 둠 |
| 2026-12-24 | 로그인 유지 방식 구분 — 일반 로그인은 세션 쿠키 + 토큰 12시간(접속 시 1시간 이하로 남으면 1시간 연장), "로그인 상태 유지" 체크 시 7일(접속 시 7일로 연장). 만료 설정을 미들웨어 공용 `auth.config.ts`로 이동, 만료 시각이 바뀐 경우에만 세션 쿠키 전송, 미로그인 API 요청은 리다이렉트 대신 401 JSON. 마이그레이션 없음 | lib/session-policy, auth, auth.config, middleware, api/auth/[...nextauth], types/next-auth, AGENTS.md | 체크 값이 쓰이지 않고 미들웨어가 기본값 30일로 재발급해 모든 사용자가 30일간 로그인 유지되던 문제 해소. 동시 요청이 로그아웃을 되돌리는 경합과, 만료 시 API가 로그인 페이지 HTML을 성공으로 받던 문제도 함께 수정 |
| 2026-12-27 | 매장 카드 헤더 배치 변경 — 모바일은 매장명+화살표 / 주소 / 배지+방문일 버튼 3줄, sm 이상은 기존 한 줄 유지. 매장명 단어 단위 줄바꿈, 배지 말줄임, 잘린 주소 왼쪽 정렬. 기능 변경 없음 | stores/store-card, stores AGENTS.md | 방문일 버튼 추가 후 모바일에서 매장명·배지가 한 줄에 몰려 글자 단위로 꺾이는 문제 해소 |
| 2026-12-27 | 세션 만료 안내 토스트 — 만료 후 주소로 접속하거나 새로고침해도(첫 화면 `/` 포함) 로그인 화면에서 "세션이 만료되었습니다" 토스트 표시. API 401 등 기존 만료 안내도 폼 안 문구 대신 같은 토스트로 통일, 표시 후 주소의 `sessionExpired` 제거. 자동 로그인 쿠키는 토큰(7일)보다 30일 더 유지, 만료 쿠키 삭제는 화면을 여는 요청에만 전송. 로그인 성공 시 라우터 이동 대신 페이지를 새로 불러와 만료된 탭의 라우터 캐시를 비움. 마이그레이션 없음 | auth.config, lib/session-policy, app/page, (auth) AGENTS.md | 미들웨어가 만료와 미로그인을 구분하지 않아, 주소 접속·새로고침 때는 이유 없이 로그인 화면만 보이던 문제 해소 |
| 2026-12-27 | 탭 간 로그아웃 동기화 — 한 탭에서 로그아웃하면 같은 브라우저의 다른 탭도 바로 로그인 화면으로 이동(만료 토스트 없음). 만들어져 있었지만 호출되지 않던 `useSessionSync`를 `AppProviders`에 연결하고, 알림을 쿠키 삭제 후로 옮기고, 받은 탭은 재로그아웃 대신 `/`로 이동만 하도록 변경. 마이그레이션 없음 | hooks/use-session-sync, providers/app-providers, profile-content, (auth) AGENTS.md | 로그아웃해도 다른 탭에 이전 사용자의 화면이 남아 공용 PC에서 정보가 보이던 문제 해소 |
| 2026-12-27 | 긴 내용에서 버튼이 화면 밖으로 잘리던 모달 7개 수정 — 일괄 수금 처리/수금 확인 요청(데스크톱), 매장 복구·매장 삭제(모바일 포함), 선택 삭제·주소 열기·주소 검색·매장 검색(가로 화면·낮은 창). 모달 높이를 화면의 90%로 제한하고 본문만 스크롤, 제목·버튼은 고정. 기능 변경 없음 | work-records/collection-request-modal·delete-selected-modal, admin/deleted-stores/restore-store-modal, stores/store-delete-modal·place-search-dialog, common/address-action-sheet·address-search-dialog | 미수 목록이 길면 데스크톱에서 모달이 화면을 넘어 수금 처리 버튼을 누를 수 없던 문제 해소. 최대 높이가 없으면 본문의 `overflow-y-auto`가 동작하지 않으므로, 새 모달도 `max-h-[90vh] overflow-hidden flex flex-col` + 본문 `flex-1 overflow-y-auto`로 만든다 |
