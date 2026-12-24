-- 같은 직원·매장·날짜 근무기록 중복 등록 방지
-- (storeId가 null인 레거시 직접입력 기록은 PostgreSQL 기본 규칙에 따라 제약을 받지 않음)
--
-- 주의: 이미 중복된 기록이 있으면 이 마이그레이션은 실패한다. 금액이 걸린 데이터라 자동으로 지우지 않으므로
-- 적용 전에 아래 조회 결과가 0건인지 확인하고, 있으면 화면에서 직접 정리한 뒤 적용할 것.
--
--   SELECT "userId", "storeId", "date", COUNT(*), array_agg("id")
--   FROM "WorkRecord"
--   WHERE "storeId" IS NOT NULL
--   GROUP BY 1, 2, 3
--   HAVING COUNT(*) > 1;

-- CreateIndex
CREATE UNIQUE INDEX "WorkRecord_userId_storeId_date_key" ON "WorkRecord"("userId", "storeId", "date");
