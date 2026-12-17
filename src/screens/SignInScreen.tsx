import * as WebBrowser from 'expo-web-browser'
import { useEffect, useRef, useState } from 'react'
import { Image, KeyboardAvoidingView, Linking, useWindowDimensions, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as api from '../api'
import type { User } from '../api'
import { FULL_BODY, Mascot } from '../components/Mascot'
import { Appear } from '../components/motion'
import { Button, Icon, T } from '../components/ui'
import { colors, fonts, themed } from '../theme'
import { cleanBaseUrl, PROVIDERS, type OwnSettings } from '../own'

const SITE = 'https://www.voai.im'
export type Step = 'welcome' | 'login' | 'signup' | 'code' | 'own'

// The full-body picture is 668 × 900.
const BODY_RATIO = 900 / 668

function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.faint} style={styles.field} cursorColor={colors.mine} accessibilityLabel={props.placeholder} autoCorrect={false} {...props} />
}

export function SignInScreen({ step, onStep, notice, onSignedIn, onOwnKey }: { step: Step; onStep: (step: Step) => void; notice: string; onSignedIn: (token: string, user: User) => Promise<void>; onOwnKey: (settings: OwnSettings) => Promise<void> }) {
  const insets = useSafeAreaInsets()
  // Bouse fills the room the name and the two buttons leave, and never more than the screen is wide.
  const screen = useWindowDimensions()
  const room = screen.height - insets.top - insets.bottom - 420
  const bodyWidth = Math.max(120, Math.min(screen.width * 0.62, 300, room / BODY_RATIO))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<'' | 'form' | 'google'>('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const attempt = useRef(0)

  useEffect(() => () => { attempt.current++ }, [])
  useEffect(() => { setError('') }, [step])

  const run = async (kind: 'form' | 'google', work: () => Promise<void>) => {
    const mine = ++attempt.current
    setBusy(kind)
    setError('')
    try {
      await work()
    } catch (failure: any) {
      if (attempt.current === mine) setError(failure.message || 'Something went wrong. Try again.')
    }
    if (attempt.current === mine) setBusy('')
  }

  const google = () => run('google', async () => {
    const mine = attempt.current
    const request = await api.startGoogle()
    await WebBrowser.openBrowserAsync(request.authorizationUrl)
    // The browser tells the server; the app asks until the answer arrives.
    while (attempt.current === mine && Date.now() < request.expiresAt) {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      let result
      try {
        result = await api.pollGoogle(request.sessionId, request.pollToken)
      } catch (failure: any) {
        if (!failure.status) continue // the phone was offline for a moment
        throw failure
      }
      if (result.status === 'denied') throw new Error('Google sign-in was cancelled.')
      if (result.status === 'approved' && result.token && result.user) {
        if (attempt.current === mine) await onSignedIn(result.token, result.user)
        return
      }
    }
    if (attempt.current === mine) throw new Error('Google sign-in took too long. Try again.')
  })

  const stopWaiting = () => { attempt.current++; setBusy('') }
  const terms = (by: string) => <T style={styles.small}>{by} you accept the <T style={[styles.small, styles.link]} onPress={() => Linking.openURL(`${SITE}/terms`)}>Terms</T> and <T style={[styles.small, styles.link]} onPress={() => Linking.openURL(`${SITE}/privacy`)}>Privacy Policy</T>.</T>

  const valid = /^\S+@\S+\.\S+$/.test(email.trim())
  const logIn = () => run('form', async () => {
    const session = await api.login(email.trim(), password)
    await onSignedIn(session.token, session.user)
  })
  const sendCode = () => run('form', async () => {
    const result = await api.requestSignupCode(email.trim())
    if (!result.emailSent) throw new Error(result.message)
    setInfo(result.message)
    onStep('code')
  })
  const create = () => run('form', async () => {
    const session = await api.signup({ name: name.trim(), email: email.trim(), password, otp: code.trim() })
    await onSignedIn(session.token, session.user)
  })

  const googleButton = (kind: 'primary' | 'quiet') => <Button kind={kind} label={busy === 'google' ? 'Waiting for Google...' : 'Continue with Google'} disabled={Boolean(busy)} onPress={google}
    icon={<T weight="bold" style={[styles.g, kind === 'primary' && { color: colors.onStrong }]}>G</T>} />

  return <View style={styles.screen}>
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]} keyboardShouldPersistTaps="handled">
        {step === 'own' ? <OwnKeyForm onDone={onOwnKey} onBack={() => onStep('welcome')} /> : step === 'welcome' ? <>
          <Appear offset={28} style={styles.hero}>
            <Image source={FULL_BODY} style={{ width: bodyWidth, height: bodyWidth * BODY_RATIO }} resizeMode="contain" accessibilityIgnoresInvertColors />
            <T weight="bold" style={styles.brand}>Bouse</T>
            <T style={styles.lead}>An assistant that gets things done for you.</T>
          </Appear>
          <Appear delay={140} style={styles.actions}>
            {notice || error ? <T style={styles.error}>{error || notice}</T> : null}
            {googleButton('primary')}
            <Button kind="quiet" label="Continue with email" onPress={() => { stopWaiting(); onStep('login') }}
              icon={<Image source={require('../../assets/voai-logo.png')} style={[styles.logo, { tintColor: colors.text }]} />} />
            {busy === 'google'
              ? <T style={styles.switch} onPress={stopWaiting}>Stop waiting for Google</T>
              : <T style={styles.switch} onPress={() => onStep('own')}>Or <T weight="bold" style={styles.link}>use your own API key</T></T>}
            {terms('By continuing')}
          </Appear>
        </> : <>
          <Appear key={`head-${step}`} style={styles.formHead}>
            <Mascot size={72} working={Boolean(busy)} />
            <T weight="medium" style={styles.headline}>{step === 'login' ? 'Continue with VOAI' : step === 'signup' ? 'Create a VOAI account' : 'Check your email'}</T>
            {step === 'code' ? <T style={styles.lead}>{info}</T> : null}
          </Appear>
          <Appear key={`form-${step}`} delay={80} style={styles.actions}>
            {step === 'signup' && <Field placeholder="Name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" autoComplete="name" />}
            {step !== 'code' && <>
              <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
              <Field placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={step === 'login' ? 'password' : 'new-password'} onSubmitEditing={step === 'login' && valid && password ? logIn : undefined} />
            </>}
            {step === 'code' && <Field placeholder="Verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={8} autoComplete="one-time-code" />}
            {error ? <T style={styles.error}>{error}</T> : null}
            {step === 'login' && <Button label="Log in" busy={busy === 'form'} disabled={!valid || !password || Boolean(busy)} onPress={logIn} />}
            {step === 'signup' && <Button label="Send code" busy={busy === 'form'} disabled={!valid || password.length < 6 || Boolean(busy)} onPress={sendCode} />}
            {step === 'signup' && terms('Use at least 6 characters. By creating an account')}
            {step === 'code' && <Button label="Create account" busy={busy === 'form'} disabled={code.trim().length < 4 || Boolean(busy)} onPress={create} />}
            {step === 'login' && <T style={styles.switch}>New here? <T weight="bold" style={styles.link} onPress={() => onStep('signup')}>Create an account</T></T>}
            {step === 'login' && <T style={styles.switch} onPress={() => Linking.openURL(`${SITE}/login`)}>Forgot your password? <T weight="bold" style={styles.link}>Reset it</T></T>}
            {step !== 'code' && googleButton('quiet')}
            <Button kind="quiet" label="Back" onPress={() => { attempt.current++; setBusy(''); onStep(step === 'code' ? 'signup' : step === 'signup' ? 'login' : 'welcome') }} />
          </Appear>
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </View>
}

/** Bouse on the phone with the person's own AI provider: no VOAI account. */
function OwnKeyForm({ onDone, onBack }: { onDone: (settings: OwnSettings) => Promise<void>; onBack: () => void }) {
  const [provider, setProvider] = useState(PROVIDERS[0])
  const [baseUrl, setBaseUrl] = useState(PROVIDERS[0].baseUrl)
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pick = (next: typeof PROVIDERS[number]) => { setProvider(next); setBaseUrl(next.baseUrl); setModels([]); setModel('') }

  // The key is checked by listing the provider's models, which costs nothing.
  async function check() {
    setError('')
    let url: string
    try { url = cleanBaseUrl(baseUrl) } catch (failure: any) { setError(failure.message); return }
    if (!apiKey.trim()) { setError('Paste your API key.'); return }
    setBusy(true)
    try {
      const response = await fetch(`${url}/models`, { headers: { Authorization: `Bearer ${apiKey.trim()}` } })
      if (response.status === 401 || response.status === 403) throw new Error('Your provider did not accept this key.')
      const data: any = response.ok ? await response.json().catch(() => null) : null
      const found: string[] = Array.isArray(data?.data) ? data.data.map((item: any) => String(item.id)).filter(Boolean).slice(0, 200) : []
      if (!model.trim()) {
        if (!found.length) { setModels([]); throw new Error('Type the name of the model to use.') }
        setModels(found)
        if (found.length === 1) setModel(found[0])
        else { setBusy(false); return }
      }
      const chosen = model.trim() || found[0]
      await onDone({ baseUrl: url, apiKey: apiKey.trim(), model: chosen, provider: PROVIDERS.find((item) => item.baseUrl === url)?.name || new URL(url).hostname, ...(name.trim() ? { name: name.trim() } : {}) })
    } catch (failure: any) {
      setError(failure.message === 'Network request failed' ? 'Could not reach that address.' : failure.message)
    }
    setBusy(false)
  }

  return <>
    <Appear style={styles.formHead}>
      <Mascot size={72} working={busy} />
      <T weight="medium" style={styles.headline}>Use your own API key</T>
      <T style={styles.lead}>Your key, chat and memory stay on this phone.</T>
    </Appear>
    <Appear delay={80} style={styles.actions}>
      <View style={styles.chips}>
        {PROVIDERS.map((item) => <T key={item.name} weight={item === provider ? 'bold' : 'regular'} onPress={() => pick(item)} style={[styles.chip, item === provider && styles.chipOn]}>{item.name}</T>)}
        <T weight={!PROVIDERS.includes(provider) ? 'bold' : 'regular'} onPress={() => { setProvider({ name: 'Other', baseUrl: '', keys: '' }); setBaseUrl(''); setModels([]) }} style={[styles.chip, !PROVIDERS.includes(provider) && styles.chipOn]}>Other</T>
      </View>
      {!PROVIDERS.includes(provider) && <Field placeholder="https://your-provider.com/v1" value={baseUrl} onChangeText={setBaseUrl} autoCapitalize="none" keyboardType="url" />}
      <Field placeholder="API key" value={apiKey} onChangeText={setApiKey} secureTextEntry autoCapitalize="none" autoCorrect={false} />
      {provider.keys ? <T style={styles.switch} onPress={() => Linking.openURL(provider.keys)}>Get a key from <T weight="bold" style={styles.link}>{provider.name}</T></T> : null}
      <Field placeholder="Model (blank to choose from a list)" value={model} onChangeText={setModel} autoCapitalize="none" autoCorrect={false} />
      {models.length > 1 && !model ? <ScrollView style={styles.models} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {models.map((item) => <T key={item} onPress={() => setModel(item)} style={styles.model} numberOfLines={1}>{item}</T>)}
      </ScrollView> : null}
      <Field placeholder="Your name (optional)" value={name} onChangeText={setName} autoCapitalize="words" />
      {error ? <T style={styles.error}>{error}</T> : null}
      <Button label={models.length > 1 && !model ? 'Choose a model above' : 'Start'} busy={busy} disabled={busy || (models.length > 1 && !model)} onPress={check} />
      <Button kind="quiet" label="Back" onPress={onBack} />
    </Appear>
  </>
}

const styles = themed(() => StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.theirs, overflow: 'hidden', color: colors.muted },
  chipOn: { color: colors.text, borderWidth: 1, borderColor: colors.bouse },
  models: { maxHeight: 220, borderRadius: 18, backgroundColor: colors.theirs },
  model: { paddingHorizontal: 18, paddingVertical: 12, color: colors.text },
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24, gap: 24 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  logo: { width: 20, height: 20, resizeMode: 'contain' },
  brand: { fontSize: 44, fontFamily: fonts.heading, letterSpacing: -1.5, color: colors.bouse },
  headline: { fontSize: 26, fontFamily: fonts.heading, letterSpacing: -0.8, textAlign: 'center' },
  lead: { color: colors.muted, textAlign: 'center', lineHeight: 22, maxWidth: 320 },
  formHead: { alignItems: 'center', gap: 14 },
  actions: { gap: 12 },
  field: { minHeight: 54, borderRadius: 27, borderWidth: 0, backgroundColor: colors.theirs, color: colors.text, fontFamily: fonts.regular, fontSize: 16, paddingHorizontal: 18 },
  error: { color: colors.danger, textAlign: 'center', fontSize: 13.5 },
  switch: { textAlign: 'center', color: colors.muted, paddingVertical: 6 },
  small: { textAlign: 'center', color: colors.faint, fontSize: 12.5 },
  link: { color: colors.text, textDecorationLine: 'underline' },
  g: { fontSize: 18 },
}))
