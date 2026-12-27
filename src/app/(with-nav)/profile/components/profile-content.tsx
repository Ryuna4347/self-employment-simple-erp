"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { broadcastSignOut } from "@/hooks/use-session-sync";
import { ChangePasswordModal } from "./change-password-modal";
import { AddressActionSetting } from "./address-action-setting";
import type { Role } from "@/generated/prisma/client";
import { getRoleLabel } from "@/lib/role-utils";

interface ProfileContentProps {
  user: {
    id: string;
    name: string;
    loginId: string;
    role: Role;
  };
}

export function ProfileContent({ user }: ProfileContentProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    // 쿠키가 지워진 뒤에 다른 탭에 알려야 하므로 signOut의 자동 이동을 끄고 직접 이동한다
    await signOut({ redirect: false });
    broadcastSignOut();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 이전 사용자의 화면·조회 캐시를 비우기 위한 의도적인 전체 이동
    window.location.assign("/");
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-4 pb-24">
      {/* 페이지 제목 */}
      <h1 className="mb-6 text-xl font-bold text-gray-900">내 정보</h1>

      {/* 사용자 정보 카드 */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
        {/* 프로필 헤더 */}
        <div className="px-4 py-5 flex items-center gap-3 border-b border-gray-100">
          <div className="size-12 rounded-full bg-gray-100 flex items-center justify-center">
            <User className="size-6 text-gray-500" />
          </div>
          <div>
            <p className="font-semibold text-gray-900">{user.name}</p>
            <p className="text-sm text-gray-500">
              {getRoleLabel(user.role)}
            </p>
          </div>
        </div>

        {/* 정보 행 */}
        <div className="divide-y divide-gray-100">
          <div className="px-4 py-3 flex justify-between items-center">
            <span className="text-sm text-gray-500">이름</span>
            <span className="text-sm font-medium text-gray-900">
              {user.name}
            </span>
          </div>
          <div className="px-4 py-3 flex justify-between items-center">
            <span className="text-sm text-gray-500">아이디</span>
            <span className="text-sm font-medium text-gray-900">
              {user.loginId}
            </span>
          </div>
          <div className="px-4 py-3 flex justify-between items-center">
            <span className="text-sm text-gray-500">비밀번호</span>
            <Button
              variant="outline"
              size="sm"
              className="h-auto px-3 py-1 text-sm font-medium"
              onClick={() => setIsPasswordModalOpen(true)}
            >
              비밀번호 변경
            </Button>
          </div>
        </div>
      </div>

      {/* 기기 설정 (localStorage 저장 — 다른 기기에는 적용되지 않음) */}
      <div className="mt-6 bg-white rounded-lg border border-gray-200 shadow-sm">
        <div className="px-4 py-3 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">이 기기 설정</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            현재 사용 중인 기기(브라우저)에만 저장됩니다
          </p>
        </div>
        <AddressActionSetting />
      </div>

      {/* 로그아웃 버튼 */}
      <div className="mt-8">
        <Button
          className="w-full bg-red-400 text-white hover:bg-red-300"
          onClick={handleLogout}
          disabled={isLoggingOut}
        >
          <LogOut className="size-4" />
          {isLoggingOut ? "로그아웃 중..." : "로그아웃"}
        </Button>
      </div>

      {/* 비밀번호 변경 모달 */}
      <ChangePasswordModal
        open={isPasswordModalOpen}
        onOpenChange={setIsPasswordModalOpen}
      />
    </div>
  );
}
