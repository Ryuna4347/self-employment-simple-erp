# Analytics 도메인 (지역·직원 분석)

## 개요

관리자(ADMIN)·열람자(VIEWER)용 읽기 전용 분석 화면. 수도권 지도(경기 시·군 + 서울·인천은 전체 합산 한 칸씩 → 누르면 구·군 지도로 확대)로 지역별 매장 수·매출을 보고, 직원별 근무 지역과 요일별 근무 패턴을 본다.

### 핵심 기능
- 필터: 월별/연간 + 연·월, 직원(방문 직원 기준, VIEWER 계정 제외)
- 요약 카드: 매출, 방문, 방문 매장 / 활성(직원 필터 시 담당) 매장, 근무일(연인원)
- 지역별 매장·매출: 단계 구분도 + 지표 전환(매출/방문/매장 수) + 목록 + 선택 지역 상세(직원별 방문, 방문 많은 매장 5)
  - 처음은 수도권 지도: 경기 31개 시·군, 서울·인천은 각각 한 칸(전체 합산, API `metroTotals`)
  - 서울·인천을 지도나 목록에서 누르면 그 도시 구·군 지도(서울 25, 인천 11)로 확대 + 상세에 도시 전체 합산. "← 수도권"으로 복귀(그 도시 칸 선택 유지)
  - 옹진군 서해5도(백령·대청·연평)는 수도권·인천 지도에서 생략 (옹진군은 가까운 섬으로 표시·선택)
  - 지도 밖 지역 칩: 수도권 구·군·시 미분류 → 수도권 밖 시도(값 있을 때만) → 판별 실패(UNKNOWN)
  - 전국 지도는 두지 않는다 (매장이 수도권에 몰려 있어 사용자 결정으로 제외, 2026-12-06)
- 직원별 근무 지역: 직원 카드마다 지역별 방문 비중·근무일·매출 (상위 5 + 더 보기)
- 요일별 근무 히트맵: 직원 × 요일(월~일). 지표(방문/근무일/매출) × 합계/요일 1회당. 색은 행마다 최댓값 기준
- 매장 삭제 추이: 화면에는 사유별(폐업/매장사유/양도/기타/기록 없음) 월별 누적 막대 + 한 줄 요약만. "자세히 보기" → 상세 모달(요약 카드·사유별 증감 표·이번 기간 삭제 매장 목록·"삭제 매장 관리" 링크). "복구 포함/복구 제외" 토글은 차트와 모달이 공유

---

## 비즈니스 규칙

### 지역 판별 (`src/lib/region.ts`)
- 방문 지역 = `WorkRecord.storeAddressSnapshot`(방문 당시 주소). 스냅샷으로 구·시까지 판별되지 않으면 현재 `Store.address`로 보완
- 매장 수 = 활성 `Store`(`isDeleted: false`)의 `address`. 직원 필터가 있으면 그 직원 담당(`assignedUserId`) 매장
- 시도 표기 통일: 서울특별시/서울시/서울, 경기도/경기, 기타 시도 정식명·약칭, 강원·전북 특별자치도
- 경기 일반구(분당구 등)는 시로 병합 (화성시 4개 구 2026 신설, 부천시 3개 구 2024 부활 반영)
- 인천 11개 구·군 (2026-07-01 개편 후). 개편 전 이름으로 쓴 주소: 동구 → 제물포구, 중구 → 영종 일대 키워드(영종·운서·용유·공항 등)면 영종구 아니면 제물포구, 서구 → 검단 일대 키워드(검단·마전·당하·원당·불로·오류·왕길·아라 등)면 검단구 아니면 서해구, 남구 → 미추홀구. 도로명만 있는 옛 주소는 키워드가 없을 수 있어 중구·서구는 근사 판별
- 광주광역시·전라남도는 2026-07-01 전남광주통합특별시로 통합 → "전남광주" 한 시도로 집계 (광주광역시/전라남도/전남/전남광주통합특별시 표기 모두)
- 광주: "광주 ○구"/"광주광역시" → 전남광주, "광주시"/"경기 광주시"/"광주 ○읍·면" → 경기 광주시
- 시도 생략 주소: 경기 시·군명(전국 고유) → 경기, 경기 일반구명 → 해당 시, 인천 구·군명(전국 고유) → 인천, 서울 자치구 중 고유한 이름 → 서울
  - 중구·강서구(다른 시도에도 있음) 등은 시도 없이 쓰면 "미분류"
- **판별 실패 건도 버리지 않고 "미분류"로 집계** → 매출 합계가 대시보드 총매출과 일치해야 함
- 좌표(latitude/longitude) 기반 보완은 미구현

### 집계
- 매출: 대시보드와 같은 식 (`src/lib/reports/sales-sql.ts`의 `salesAmountExpr`: 기준일 이후 salesAmount, 이전 amount)
- 직원: `WorkRecord.userId` (실제 방문자). 삭제 직원의 과거 기록도 포함(이름 뒤 "(삭제)")
- 근무일: 직원별 KST 날짜 중복 제거. 전체/지역 값은 연인원(직원별 근무일의 합)
  - 직원의 지역별 근무일은 그 지역에 간 날짜 수라, 하루에 여러 지역을 돌면 지역 합이 직원 근무일보다 클 수 있음
- 요일: KST 기준 (`EXTRACT(ISODOW FROM date AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Seoul')`). UTC로 뽑으면 하루 밀림
- 요일 1회당 = 값 ÷ 조회 범위 중 **오늘(KST)까지** 그 요일이 나온 횟수(`weekdays.occurrences`). 아직 없는 요일은 "-"
  - 근무일 1회당: 직원 행은 근무 비율(%), 전체 행은 평균 근무 인원(명)
- 방문 매장: `storeId`, 매장 삭제로 비워진 기록은 스냅샷 이름+주소로 구분
- 서울·인천 전체 합산(`metroTotals`)은 구별 누적과 별도로 집계: 근무일·방문 매장은 구별 값의 합이 아니라 도시 전체에서 중복 제거 (하루에 두 구를 돌면 1일). 구 미분류 포함

### 매장 삭제 추이 (`store-deletion-section.tsx` + `store-deletion-detail-modal.tsx`, 별도 API)
- 섹션: 한 줄 요약(선택 기간 삭제 건수, 이전 기간 대비) + 범례 + 누적 막대. 막대에 마우스를 올리거나 탭·포커스하면 툴팁(그 달 사유별 건수, 복구 건수)
- 상세 모달: "자세히 보기" → `next/dynamic` + `MountOnFirstOpen` + `preloadOnIdle`(차트 표시 후)로 지연 로드. 조회는 따로 하지 않고 섹션이 받은 데이터를 prop으로 받음
- 색·집계·증감 표기는 `store-deletion-shared.ts`에서 섹션·모달 공용
- 기준: 삭제 이력 `StoreDeletionLog` (삭제 1번 = 1줄, 복구해도 줄이 남음). 삭제 → 복구 → 재삭제는 삭제 2건
  - 복구 포함(기본): 기간 내 모든 삭제. 복구 제외: 그중 나중에 복구된 삭제(`restoredAt` 있음)를 뺌
  - 요약 "복구"는 기간 내 일어난 복구 건수(삭제 시점 무관), "순감소" = 기간 내 전체 삭제 − 복구
- 월 구분은 삭제 시각의 KST 날짜. 추이 범위: 월별 모드는 선택 월까지 최근 12개월, 연간 모드는 선택 연도 1~12월(아직 오지 않은 달은 `isFuture`)
- 비교 기간: 월별은 전월, 연간은 전년
- **직원 필터 미적용** (매장 단위 지표). 직원 필터 사용 중이면 섹션 설명에 안내
- `deletedAt`이 없는 이력(기능 도입 전, 삭제일 기록 없이 삭제된 매장 백필분)은 추이에서 빠지고 `undatedCount`로 안내
- 사유 `null`(백필분)은 "기록 없음"(`UNSPECIFIED`)으로 집계, 값이 있을 때만 범례·표에 표시
- 이번 기간 삭제 목록(모달)은 최대 100건(`entriesTotal`로 잘림 표시)
- 막대는 div로 그림 (recharts 미사용). 툴팁은 양 끝 3칸에서 막대 쪽 가장자리에 맞춰 화면 밖으로 나가지 않게 함
- 색: 범주형 4색 고정 순서(폐업 `#257de0`, 매장사유 `#f47230`, 양도 `#00b894`, 기타 `#f2a600`, 인접 쌍 색각 이상 구분 검증) + 기록 없음 중립 회색 `#a1a1aa`. 흰 배경 대비 3:1 미만 색이 있어 숫자는 툴팁·모달 사유별 표로 함께 보여 준다
- 쿼리 키 `["admin", "analytics", "store-deletions", {...}]` → 매장 삭제·복구 시 `["admin"]` 무효화로 갱신

### 지도 데이터
- `components/map-data/capital-map.ts`(수도권 33칸: 서울 1, 인천 1, 경기 31)·`seoul-map.ts`(25)·`incheon-map.ts`(11): 미리 변환한 SVG path (자동 생성, 직접 수정 금지). 지도 라이브러리 없음
  - 각 칸의 `key`는 API 지역 키와 같다 (`SEOUL:*`, `INCHEON:*`, `GYEONGGI:성남시`, `SEOUL:강남구`, `INCHEON:부평구` …)
- 출처: 통계청 SGIS 행정동 경계(공공누리 제1유형) 기반 vuski/admdongkor ver20261001 (CC BY 4.0) — **출처 표기 의무**(지도 아래 문구 유지)
- 가공: 지역 키 단위 병합(경기 일반구 → 시), 횡단 메르카토르(EPSG:5179 동등) 투영, 폭 600 viewBox
  - 수도권: 서울·인천·경기를 경도 125.98~127.95·위도 36.85~38.35로 잘라(서해5도 제외) 0.3km² 미만 섬 제거, 150m 간격 단순화
  - 서울: 40m 간격. 인천: 경도 125.98~126.85·위도 36.95~37.85로 잘라(서해5도 제외) 0.15km² 미만 섬 제거, 50m 간격
- 행정구역이 바뀌면(시·군 신설/통합) 데이터 재생성 + `src/lib/region.ts` 목록 동시 갱신
  - 재생성 절차: admdongkor 최신 geojson → mapshaper `-each`(key = API 지역 키) `-dissolve2 key` `-proj` (`-filter-islands`/`-clip`) `-simplify interval=… keep-shapes` `-points inner` → path 변환(key·name·d·label)

### 색
- 단계 구분도·히트맵: 파랑 한 가지 색 5단계(`components/scale.ts`, 최댓값 기준 균등 구간), 0은 중립 회색
- 범례는 "적음 → 많음 (최대 N)" 형태 (작은 정수에서 구간 경계가 겹치는 문제 회피)

### 성능
- 지도(`region-map.tsx` + path 약 100KB, 세 장)는 `next/dynamic`(ssr: false)으로 분리, 섹션 마운트 직후 미리 받음
- recharts 미사용 (표·div 막대·SVG)
- 필터 전환 중 이전 결과 유지 (`placeholderData: keepPreviousData`)

---

## 파일 구조

```
analytics/
├── page.tsx
├── components/
│   ├── analytics-content.tsx     # 필터 + 요약 카드 + 섹션 조립
│   ├── region-section.tsx        # 지역별 매장·매출 (수도권 ↔ 서울·인천 확대, 지표/목록/상세/지도 밖 지역)
│   ├── region-map.tsx            # SVG 단계 구분도 (수도권/서울/인천, 지연 로드, 라벨 겹침 제거)
│   ├── staff-region-section.tsx  # 직원별 근무 지역
│   ├── weekday-heatmap.tsx       # 직원 × 요일 히트맵
│   ├── store-deletion-section.tsx  # 매장 삭제 추이 (사유별 누적 막대 + 툴팁 + "자세히 보기")
│   ├── store-deletion-detail-modal.tsx  # 매장 삭제 상세 (요약·사유별 증감·삭제 매장 목록, 지연 로드)
│   ├── store-deletion-shared.ts  # 삭제 추이 색·집계·증감 표기 (섹션·모달 공용)
│   ├── segmented-control.tsx     # 작은 토글
│   ├── scale.ts                  # 색 단계·금액 표기
│   └── map-data/                 # 경계 path (자동 생성) + 타입
└── hooks/
    ├── use-analytics.ts          # TanStack Query
    └── use-store-deletions.ts    # 매장 삭제 추이 조회
```

## 관련 API

- `GET /api/admin/analytics?period=month|year&year=&month=&userId=` (`requireAdminRead`)
  - 응답 타입: `src/types/analytics.ts` (`AnalyticsData`) — API와 훅이 같은 타입을 import
  - `regions[]`: 서울 25·인천 11·경기 31은 0이어도 항상 포함, 기타 시도·미분류는 값이 있을 때만. `key` 형식 `SEOUL:강남구` / `INCHEON:부평구` / `GYEONGGI:성남시` / `OTHER:부산` / `SEOUL:`(구 미분류) / `UNKNOWN:`
  - `metroTotals[]`: `SEOUL:*` / `INCHEON:*` 도시 전체 합산 (수도권 지도의 서울·인천 칸)
  - `staff[]`, `weekdays.staff[]`: 방문 건수 내림차순. 요일 배열은 길이 7, 0=월 … 6=일
- `GET /api/admin/analytics/store-deletions?period=month|year&year=&month=` (`requireAdminRead`, 직원 필터 없음)
  - 응답 타입: `StoreDeletionAnalytics` (`src/types/analytics.ts`)
  - `trend[]`(12칸, 사유별 `deleted`·`restored`), `current`/`previous`(사유별 `deleted`·`restoredOfDeleted`, `restorations`, `label`/`shortLabel`), `entries[]`, `entriesTotal`, `undatedCount`
