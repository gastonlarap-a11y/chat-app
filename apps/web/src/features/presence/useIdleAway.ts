import { useEffect, useRef } from 'react'
import { useAtomValue } from 'jotai'
import { store } from '../../lib/store'
import { updatePresence } from '../../lib/socket'
import { authAtom } from '../auth/atoms'
import { presenceAtomFamily } from './atoms'

const IDLE_AFTER_MS = 5 * 60 * 1000

/**
 * Auto-away: after 5 minutes without input (or when the tab is hidden that long),
 * an 'online' user becomes 'away'; the next interaction flips them back. Explicit
 * statuses (playing / lfg / user-chosen away) are never overridden.
 */
export function useIdleAway(): void {
  const auth = useAtomValue(authAtom)
  const myId = auth.status === 'authed' ? auth.user.id : null
  const autoAway = useRef(false)

  useEffect(() => {
    if (!myId) {
      return
    }
    let timer: ReturnType<typeof setTimeout> | null = null

    const goAway = () => {
      if (store.get(presenceAtomFamily(myId)) === 'online') {
        autoAway.current = true
        store.set(presenceAtomFamily(myId), 'away')
        updatePresence('away')
      }
    }
    const arm = () => {
      if (timer) {
        clearTimeout(timer)
      }
      timer = setTimeout(goAway, IDLE_AFTER_MS)
    }
    const onActivity = () => {
      if (autoAway.current) {
        autoAway.current = false
        store.set(presenceAtomFamily(myId), 'online')
        updatePresence('online')
      }
      arm()
    }

    const events = ['pointerdown', 'keydown', 'pointermove'] as const
    for (const name of events) {
      window.addEventListener(name, onActivity, { passive: true })
    }
    document.addEventListener('visibilitychange', onActivity)
    arm()

    return () => {
      if (timer) {
        clearTimeout(timer)
      }
      for (const name of events) {
        window.removeEventListener(name, onActivity)
      }
      document.removeEventListener('visibilitychange', onActivity)
    }
  }, [myId])
}
