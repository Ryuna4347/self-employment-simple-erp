-- AlterTable: StoreTemplate(코스) 소프트 삭제 컬럼 추가
-- 기존 코스는 isDeleted=false 기본값으로 채워지므로 백필 불필요
ALTER TABLE "StoreTemplate" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedById" TEXT,
ADD COLUMN     "isDeleted" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex: 코스 목록(담당자 필터 + 삭제 제외) 조회용
CREATE INDEX "StoreTemplate_userId_isDeleted_idx" ON "StoreTemplate"("userId", "isDeleted");

-- AddForeignKey: 삭제한 사용자 (사용자 행이 지워지면 null)
ALTER TABLE "StoreTemplate" ADD CONSTRAINT "StoreTemplate_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
