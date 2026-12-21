-- 매장 삭제 이력 (StoreDeletionLog) + 삭제 사유 enum
-- 삭제할 때마다 1줄 추가, 복구 시 restoredAt/restoredByUserId만 채운다 (줄은 지우지 않음)

-- CreateEnum
CREATE TYPE "StoreDeletionReason" AS ENUM ('CLOSED', 'STORE_REASON', 'TRANSFERRED', 'OTHER');

-- CreateTable
CREATE TABLE "StoreDeletionLog" (
    "id" TEXT NOT NULL,
    "storeId" TEXT,
    "storeNameSnapshot" TEXT NOT NULL,
    "storeAddressSnapshot" TEXT NOT NULL,
    "reason" "StoreDeletionReason",
    "reasonDetail" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedByUserId" TEXT,
    "restoredAt" TIMESTAMP(3),
    "restoredByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreDeletionLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreDeletionLog_storeId_restoredAt_idx" ON "StoreDeletionLog"("storeId", "restoredAt");

-- CreateIndex
CREATE INDEX "StoreDeletionLog_deletedAt_idx" ON "StoreDeletionLog"("deletedAt");

-- CreateIndex
CREATE INDEX "StoreDeletionLog_restoredAt_idx" ON "StoreDeletionLog"("restoredAt");

-- AddForeignKey
ALTER TABLE "StoreDeletionLog" ADD CONSTRAINT "StoreDeletionLog_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreDeletionLog" ADD CONSTRAINT "StoreDeletionLog_deletedByUserId_fkey" FOREIGN KEY ("deletedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreDeletionLog" ADD CONSTRAINT "StoreDeletionLog_restoredByUserId_fkey" FOREIGN KEY ("restoredByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 백필: 현재 삭제 상태인 매장마다 이력 1줄 (사유 없음 = "기록 없음", 삭제 시각은 Store.deletedAt 그대로)
-- 기능 도입 전의 복구 이력은 남아 있지 않아 되살리지 않는다
INSERT INTO "StoreDeletionLog" ("id", "storeId", "storeNameSnapshot", "storeAddressSnapshot", "deletedAt")
SELECT gen_random_uuid()::text, "id", "name", "address", "deletedAt"
FROM "Store"
WHERE "isDeleted" = true;
