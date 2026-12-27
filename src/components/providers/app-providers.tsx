"use client";

import { createContext, useContext, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Toaster } from "@/components/ui/sonner";
import { createQueryClient } from "@/lib/query-client";
import { useSessionSync } from "@/hooks/use-session-sync";
import type { Role } from "@/generated/prisma/client";
import { AddressActionProvider } from "./address-action-provider";

// 현재 로그인한 사용자 정보 Context
interface UserContextValue {
  id: string;
  name: string;
  loginId: string;
  role: Role;
}

const UserContext = createContext<UserContextValue | null>(null);

export function useUser(): UserContextValue {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser는 AppProviders 내에서 사용해야 합니다");
  return ctx;
}

interface AppProvidersProps {
  children: React.ReactNode;
  user?: UserContextValue;
}

/**
 * 앱 전역 Provider 조합
 *
 * **Provider 구성**:
 * - QueryClientProvider - react-query (401 전역 처리 포함)
 * - AddressActionProvider - 카드 주소 탭 동작 (복사 / 지도 앱 선택 시트)
 *
 * **세션 처리**:
 * - 서버 컴포넌트(layout.tsx)에서 auth() 호출하여 처리
 * - 세션 에러 시 서버에서 로그인 페이지로 redirect
 * - 다른 탭에서 로그아웃하면 이 탭도 로그인 페이지로 이동 (useSessionSync)
 *
 * **QueryClient 인스턴스 관리**:
 * - useState로 생성하여 SSR 시 클라이언트 간 공유 방지
 */
export function AppProviders({ children, user }: AppProvidersProps) {
  const [queryClient] = useState(() => createQueryClient());
  useSessionSync();

  return (
    <QueryClientProvider client={queryClient}>
      <AddressActionProvider>
        {user ? (
          <UserContext.Provider value={user}>{children}</UserContext.Provider>
        ) : (
          children
        )}
      </AddressActionProvider>
      <Toaster />
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
