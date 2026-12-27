"use client"

import { useEffect } from "react"

const CHANNEL_NAME = "auth-session-sync"

// 이 탭의 채널. 보낼 때도 같은 객체를 써야 자기가 보낸 신호를 자기가 받지 않는다
let channel: BroadcastChannel | null = null

/**
 * 같은 브라우저의 다른 탭에서 로그아웃하면 이 탭도 로그인 화면으로 이동시킨다.
 *
 * 여기서 signOut()을 다시 호출하지 않는다. 멈춰 있던 탭이 신호를 늦게 받으면
 * 그사이 새로 로그인한 사용자의 세션을 지우게 된다. 이동만 하면 미들웨어가
 * 현재 쿠키를 보고 로그인 화면 또는 새 사용자의 화면으로 보낸다.
 */
export function useSessionSync() {
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return

    const tabChannel = new BroadcastChannel(CHANNEL_NAME)
    channel = tabChannel

    tabChannel.onmessage = (event) => {
      if (event.data?.type === "SIGN_OUT") {
        window.location.replace("/")
      }
    }

    return () => {
      tabChannel.close()
      if (channel === tabChannel) channel = null
    }
  }, [])
}

/**
 * 다른 탭에 로그아웃을 알린다.
 *
 * 반드시 세션 쿠키가 지워진 뒤에 호출한다. 먼저 알리면 다른 탭이 아직 로그인된
 * 상태로 판단되어 근무기록 화면으로 되돌아간다.
 */
export function broadcastSignOut() {
  channel?.postMessage({ type: "SIGN_OUT" })
}
