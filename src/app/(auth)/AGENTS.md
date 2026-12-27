# Auth 도메인 (인증/회원 관리)

## 개요

사용자 인증, 회원 관리, 초대 시스템을 담당하는 도메인입니다.

### 핵심 기능
- Auth.js v5 기반 ID/PW 인증 (Credentials Provider + JWT 세션)
- 로그인 상태 유지 (Remember Me): JWT 만료·쿠키 정책으로 구분 (`src/lib/session-policy.ts`)
- 권한 분리: 관리자(ADMIN) / 일반 사원(USER) / 열람자(VIEWER)
- 초대 시스템: 관리자가 생성한 초대 링크로 회원가입

---

## 데이터 모델

### User
- `loginId`: 로그인 아이디 (최소 4자)
- `name`: 사용자 이름
- `password`: 비밀번호 (null이면 초대 대기 상태)
- `role`: 권한 (ADMIN / USER / VIEWER)
- `inviteCode`: 초대 코드 (등록 완료 시 null)
- `isDeleted`: 퇴사자 여부 (soft delete)

---

## 비즈니스 규칙

### 인증
- password가 null이거나 isDeleted가 true면 로그인 불가
- 비밀번호는 bcrypt로 해싱

### 로그인 상태 유지 (Remember Me)
- **체크 시**: 7일 쿠키·토큰. 접속하면 그 시점부터 7일로 연장, 7일 미접속 시 로그아웃
- **미체크 시**: 세션 쿠키 + 토큰 12시간. 브라우저를 닫으면 로그아웃, 접속 시 남은 시간이 1시간 이하이면 1시간 연장
- 브라우저의 "이전 세션 이어하기"나 모바일에서는 세션 쿠키가 남을 수 있어 토큰 만료로 한 번 더 제한한다

### 초대 시스템
1. 관리자가 직원 이름으로 초대 생성
2. 직원이 초대 URL로 접속하여 회원가입
3. loginId, password 설정 후 등록 완료

### 권한
- **ADMIN**: 모든 기능 접근 (읽기/쓰기)
- **USER**: 근무기록, 매장조회, 템플릿 관리
- **VIEWER**: 읽기 전용 계정, 관리자 대시보드만 접근 가능 (쓰기 UI 숨김)

---

## 관련 페이지

- `/` - 로그인 페이지
- `/register?code=...` - 회원가입 페이지
- `/admin/staff` - 직원 관리 (Admin)
