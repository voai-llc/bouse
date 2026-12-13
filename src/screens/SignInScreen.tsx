import * as WebBrowser from 'expo-web-browser'
import { useEffect, useRef, useState } from 'react'
import { KeyboardAvoidingView, Linking, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as api from '../api'
import type { User } from '../api'
import { Mascot } from '../components/Mascot'
import { Appear } from '../components/motion'
import { Button, T } from '../components/ui'
import { colors, fonts, themed } from '../theme'

const SITE = 'https://www.voai.im'
type Step = 'welcome' | 'login' | 'signup' | 'code'

function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.faint} style={styles.field} cursorColor={colors.mine} accessibilityLabel={props.placeholder} autoCorrect={false} {...props} />
}

export function SignInScreen({ step, onStep, notice, onSignedIn }: { step: Step; onStep: (step: Step) => void; notice: string; onSignedIn: (token: string, user: User) => Promise<void> }) {
  const insets = useSafeAreaInsets()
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

  const googleButton = <Button kind="quiet" label={busy === 'google' ? 'Waiting for Google...' : 'Continue with Google'} disabled={Boolean(busy)} onPress={google}
    icon={<T weight="bold" style={styles.g}>G</T>} />

  return <View style={styles.screen}>
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]} keyboardShouldPersistTaps="handled">
        {step === 'welcome' ? <>
          <Appear offset={28} style={styles.hero}>
            <Mascot size={140} />
            <T weight="bold" style={styles.brand}>Bouse</T>
            <T weight="medium" style={styles.headline}>Things done, in a chat</T>
            <T style={styles.lead}>Message Bouse like a friend. It reads your mail, calendar and files in the apps you connect, and makes documents and images.</T>
          </Appear>
          <Appear delay={140} style={styles.actions}>
            {notice || error ? <T style={styles.error}>{error || notice}</T> : null}
            {googleButton}
            <Button label="Log in with VOAI" onPress={() => onStep('login')} />
            <T style={styles.small}>Bouse uses your VOAI account. One account works in both apps.</T>
            <T style={styles.switch}>New here? <T weight="bold" style={styles.link} onPress={() => onStep('signup')}>Create an account</T></T>
          </Appear>
        </> : <>
          <Appear key={`head-${step}`} style={styles.formHead}>
            <Mascot size={72} working={Boolean(busy)} />
            <T weight="medium" style={styles.headline}>{step === 'login' ? 'Log in with VOAI' : step === 'signup' ? 'Create a VOAI account' : 'Check your email'}</T>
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
            {step === 'signup' && <T style={styles.small}>Use at least 6 characters. By creating an account you accept the <T style={[styles.small, styles.link]} onPress={() => Linking.openURL(`${SITE}/terms`)}>Terms</T> and <T style={[styles.small, styles.link]} onPress={() => Linking.openURL(`${SITE}/privacy`)}>Privacy Policy</T>.</T>}
            {step === 'code' && <Button label="Create account" busy={busy === 'form'} disabled={code.trim().length < 4 || Boolean(busy)} onPress={create} />}
            {step === 'login' && <T style={styles.switch} onPress={() => Linking.openURL(`${SITE}/login`)}>Forgot your password? <T weight="bold" style={styles.link}>Reset it on voai.im</T></T>}
            {step !== 'code' && googleButton}
            <Button kind="quiet" label="Back" onPress={() => { attempt.current++; setBusy(''); onStep(step === 'code' ? 'signup' : 'welcome') }} />
          </Appear>
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </View>
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24, gap: 24 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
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
