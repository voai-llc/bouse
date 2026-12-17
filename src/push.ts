// Notifications: the server tells this phone when Bouse has finished an answer. While the app is
// open nothing is shown, since the answer is already on the screen.
import * as Notifications from 'expo-notifications'
import { useEffect, useRef } from 'react'
import * as api from './api'
import { loadPushAsked, savePushAsked } from './storage'

// Also the channel the server sends to (bousePush.js).
const CHANNEL = 'replies'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }),
})

/** This phone's token, once the server has it. */
let registered = ''

const makeChannel = () => Notifications.setNotificationChannelAsync(CHANNEL, {
  name: 'Replies', importance: Notifications.AndroidImportance.HIGH,
  lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
})

async function register(token?: string) {
  await makeChannel()
  const current = token || String((await Notifications.getDevicePushTokenAsync()).data)
  await api.addPushToken(current)
  registered = current
}

/**
 * `answered` is true once the person has had an answer from Bouse: the moment to ask whether to
 * tell them about the next ones. Android asks once; a "no" is not asked again.
 */
export function usePush(answered: boolean, onOpen: () => void) {
  const open = useRef(onOpen)
  open.current = onOpen

  useEffect(() => {
    // With an own key there is no server to send anything.
    if (!answered || !api.getToken()) return
    ;(async () => {
      let permission = await Notifications.getPermissionsAsync()
      // Before it is ever asked, Android already reports "denied", so the app remembers asking.
      if (!permission.granted && permission.canAskAgain && !(await loadPushAsked())) {
        await savePushAsked()
        // Android 13 and later only shows the question once a channel exists.
        await makeChannel()
        permission = await Notifications.requestPermissionsAsync()
      }
      if (permission.granted) await register()
    })().catch(() => { /* tried again the next time the app is opened */ })
  }, [answered])

  useEffect(() => {
    const changed = Notifications.addPushTokenListener((next) => { if (registered) register(String(next.data)).catch(() => {}) })
    // A touch on a notification opens the chat.
    const touched = Notifications.addNotificationResponseReceivedListener(() => open.current())
    return () => { changed.remove(); touched.remove() }
  }, [])
}

/** Called while still signed in: this phone is no longer told about this account's answers. */
export function forgetPush() {
  const token = registered
  registered = ''
  if (!token) return
  api.removePushToken(token).catch(() => {})
  Notifications.unregisterForNotificationsAsync().catch(() => {})
}
