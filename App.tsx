// Bouse: an assistant in a messaging app, on the VOAI server and VOAI accounts,
// that works in the person's own apps through Composio.
import { Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold, useFonts } from '@expo-google-fonts/geist'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react'
import { Animated, AppState, BackHandler, Easing, Keyboard, Pressable, StyleSheet, Switch, useWindowDimensions, View } from 'react-native'
import { BlurTargetView } from 'expo-blur'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import * as api from './src/api'
import type { User } from './src/api'
import { AppsProvider } from './src/apps'
import { Fade } from './src/components/Fade'
import { HoldMenu, type Held } from './src/components/HoldMenu'
import { Appear, reducedMotion, Springy } from './src/components/motion'
import { Button, Icon, Sheet, T } from './src/components/ui'
import { clearDownloads } from './src/files'
import { setVibration } from './src/haptics'
import { AppsScreen } from './src/screens/AppsScreen'
import { ChatScreen } from './src/screens/ChatScreen'
import { FilesScreen } from './src/screens/FilesScreen'
import { SideMenu, TABS, type Tab } from './src/screens/SideMenu'
import { SignInScreen } from './src/screens/SignInScreen'
import { clearSession, loadChatId, loadDrafts, loadSession, loadSettings, saveChatId, saveSession, saveSettings, saveUser, type Settings } from './src/storage'
import { colors, fonts, themed } from './src/theme'
import { useChat } from './src/useChat'

SplashScreen.preventAutoHideAsync().catch(() => {})

const PLANS: Record<string, string> = { free: 'Free', plus: 'Plus', pro: 'PRO', galaxy: 'Galaxy' }

/** Everything for a signed-in person. It starts afresh for each sign-in. */
function Home({ user, settings, onSettings, onSignOut }: { user: User | null; settings: Settings; onSettings: (settings: Settings) => void; onSignOut: () => void }) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [tab, setTab] = useState<Tab>('chat')
  const [menu, setMenu] = useState(false)
  const [account, setAccount] = useState(false)

  // Everything is one chat. The server knows which it is, so it follows the person to a new phone;
  // the id kept on the phone is only for when the server cannot be reached.
  const chat = useChat(() => {}, () => { saveChatId(null) })
  const restored = useRef(false)
  useEffect(() => {
    api.bouseChat()
      .then(async (found) => {
        restored.current = true
        await saveChatId(found?.id || null)
        if (found && !chat.chatId) await chat.openChat(found.id)
        // Bouse may have something to say first.
        setTimeout(chat.hello, 1200)
      })
      .catch(() => loadChatId().then((id) => {
        restored.current = true
        if (id && !chat.chatId) chat.openChat(id)
      }))
  }, [])
  useEffect(() => { if (restored.current && chat.chatId) saveChatId(chat.chatId) }, [chat.chatId])
  // Coming back to the app, Bouse may write first.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active' && restored.current) setTimeout(chat.hello, 1500) })
    return () => subscription.remove()
  }, [chat.hello])
  // A held message, with the chat blurred behind it.
  const [held, setHeld] = useState<Held | null>(null)
  const blurTarget = useRef<ComponentRef<typeof View>>(null)
  const deleteChat = async () => {
    const id = chat.chatId
    if (chat.busy) chat.stop()
    if (id) await api.deleteChat(id)
    await saveChatId(null)
    chat.newChat()
  }

  // The menu slides in from the left and pushes the app aside.
  const drawerWidth = Math.min(width * 0.8, 360)
  const slide = useRef(new Animated.Value(0)).current
  useEffect(() => {
    if (menu) Keyboard.dismiss()
    Animated.timing(slide, { toValue: menu ? 1 : 0, duration: reducedMotion() ? 0 : 260, easing: Easing.bezier(0.2, 0.75, 0.25, 1), useNativeDriver: true }).start()
  }, [menu])

  const show = (next: Tab) => { Keyboard.dismiss(); setTab(next); setMenu(false) }

  // The phone's back button closes the menu, then returns to the chat, then leaves.
  const back = useRef<() => boolean>(() => false)
  back.current = () => {
    if (held) { setHeld(null); return true }
    if (account) { setAccount(false); return true }
    if (menu) { setMenu(false); return true }
    if (tab !== 'chat') { setTab('chat'); return true }
    return false
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => back.current())
    return () => subscription.remove()
  }, [])

  const plan = PLANS[String(user?.plan || 'free').toLowerCase()] || user?.plan || 'Free'

  // Connecting an app from the Apps tab asks Bouse for the app's sign-in link in the chat.
  const askInChat = (text: string) => { setTab('chat'); setMenu(false); chat.ask(text) }

  return <AppsProvider onAsk={askInChat}><View style={styles.app}>
    {/* What blurs behind a held message. */}
    <BlurTargetView ref={blurTarget} style={styles.fill}>
    <Animated.View style={[styles.drawer, { width: drawerWidth, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-drawerWidth * 0.3, 0] }) }] }]}>
      <SideMenu tab={tab} name={user?.name} hasChat={Boolean(chat.chatId || chat.messages.length)} onTab={show}
        onDeleteChat={async () => { await deleteChat(); show('chat') }} onAccount={() => setAccount(true)} />
    </Animated.View>

    <Animated.View style={[styles.main, {
      borderRadius: slide.interpolate({ inputRange: [0, 1], outputRange: [0, 34] }),
      transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, drawerWidth] }) }],
    }]}>
      <View style={styles.page}>
        {/* Each tab stays mounted, so it keeps its place. */}
        <View style={[styles.fill, tab !== 'chat' && styles.hidden]}>
          <ChatScreen chat={chat} onMenu={() => setMenu(true)} onApps={() => show('apps')} onHold={(message, layout) => { Keyboard.dismiss(); setHeld({ message, layout }) }} />
        </View>
        {tab === 'apps' ? <Appear offset={8} style={styles.fill}><AppsScreen /></Appear> : null}
        {tab === 'files' ? <Appear offset={8} style={styles.fill}><FilesScreen /></Appear> : null}
        {tab !== 'chat' ? <><Fade from="top" height={insets.top + 26} /><Fade from="bottom" height={30} /></> : null}
      </View>
      <View style={[styles.tabs, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {TABS.map(([key, icon, label]) => <Springy key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: tab === key }} onPress={() => show(key)} style={styles.tab}>
          <Icon name={icon} size={28} color={tab === key ? colors.text : colors.faint} filled={key === 'chat' && tab === key} />
        </Springy>)}
      </View>
      {menu ? <Pressable accessibilityLabel="Close the menu" onPress={() => setMenu(false)} style={StyleSheet.absoluteFill} /> : null}
    </Animated.View>
    </BlurTargetView>
    <HoldMenu held={held} blurTarget={blurTarget} onClose={() => setHeld(null)} onReact={chat.react} onReport={(message) => chat.rate(message, 'down')} />

    <Sheet visible={account} onClose={() => setAccount(false)}>
      <View style={styles.accountHead}>
        <View style={styles.initial}><T weight="bold" style={styles.initialText}>{(user?.name || user?.email || '?').slice(0, 1).toUpperCase()}</T></View>
        <View style={styles.fill}>
          <T weight="bold" numberOfLines={1}>{user?.name || 'Your account'}</T>
          <T numberOfLines={1} style={styles.muted}>{user?.email}</T>
        </View>
        <View style={styles.plan}><T weight="medium" style={styles.planText}>{plan}</T></View>
      </View>
      <View style={styles.setting}>
        <T style={styles.fill}>Vibrate while Bouse writes</T>
        <Switch value={settings.vibrate !== false} onValueChange={(value) => onSettings({ ...settings, vibrate: value })} trackColor={{ true: colors.mine, false: '#3a3a3c' }} thumbColor="#ffffff" />
      </View>
      <T style={styles.muted}>Bouse uses your VOAI account, its plan and its limits.</T>
      <Button kind="danger" label="Sign out" onPress={() => { setAccount(false); onSignOut() }} />
    </Sheet>
  </View></AppsProvider>
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold })
  const [ready, setReady] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [settings, setSettings] = useState<Settings>({})
  const [notice, setNotice] = useState('')
  const [step, setStep] = useState<'welcome' | 'login' | 'signup' | 'code'>('welcome')

  const signOut = useCallback(async (message = '') => {
    api.setToken(null)
    setNotice(message)
    setStep('welcome')
    setSignedIn(false)
    setUser(null)
    clearDownloads()
    await clearSession()
  }, [])

  useEffect(() => {
    api.onSessionEnded(() => { signOut('Your session has ended. Sign in again.') })
    ;(async () => {
      const [session, saved] = await Promise.all([loadSession(), loadSettings(), loadDrafts()])
      setSettings(saved)
      if (session) {
        api.setToken(session.token)
        setUser(session.user)
        setSignedIn(true)
        // The name or plan may have changed since last time.
        api.getAccount().then((account) => { setUser(account); saveUser(account) }).catch(() => {})
      }
      setReady(true)
    })()
  }, [signOut])

  useEffect(() => { setVibration(settings.vibrate !== false) }, [settings.vibrate])

  const shown = ready && (fontsLoaded || Boolean(fontError))
  useEffect(() => { if (shown) SplashScreen.hideAsync().catch(() => {}) }, [shown])

  const back = useRef<() => boolean>(() => false)
  back.current = () => {
    if (signedIn || step === 'welcome') return false
    setStep(step === 'code' ? 'signup' : 'welcome')
    return true
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => back.current())
    return () => subscription.remove()
  }, [])

  if (!shown) return null

  return <SafeAreaProvider>
    <StatusBar style="light" />
    <View style={styles.app}>
      <Appear key={signedIn ? 'in' : 'out'} offset={10} style={styles.app}>{signedIn
        ? <Home key={String(user?.id)} user={user} settings={settings} onSettings={(next) => { setSettings(next); saveSettings(next) }} onSignOut={() => signOut()} />
        : <SignInScreen step={step} onStep={setStep} notice={notice} onSignedIn={async (token, account) => {
          await saveSession(token, account)
          api.setToken(token)
          setUser(account)
          setNotice('')
          setSignedIn(true)
        }} />}</Appear>
    </View>
  </SafeAreaProvider>
}

const styles = themed(() => StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  drawer: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  main: { flex: 1, backgroundColor: colors.background, overflow: 'hidden' },
  page: { flex: 1 },
  tabs: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 10, backgroundColor: colors.bar },
  tab: { width: 72, height: 46, alignItems: 'center', justifyContent: 'center' },
  accountHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  initial: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.bouse, alignItems: 'center', justifyContent: 'center' },
  initialText: { color: '#2a1a10', fontSize: 20 },
  muted: { color: colors.muted, fontSize: 14 },
  plan: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: colors.theirs },
  planText: { fontSize: 13.5, fontFamily: fonts.medium },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
}))
