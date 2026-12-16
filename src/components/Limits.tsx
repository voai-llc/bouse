// What the account's plan allows and how much of it is used, with the way to a bigger plan.
import { useEffect, useState } from 'react'
import { ActivityIndicator, AppState, Linking, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import * as api from '../api'
import { colors, themed } from '../theme'
import { Springy } from './motion'
import { Button, Icon, T } from './ui'

export const PRICING = 'https://www.voai.im/pricing'
export const upgrade = () => Linking.openURL(PRICING).catch(() => {})
export const PLANS: Record<string, string> = { free: 'Free', plus: 'Plus', pro: 'PRO', galaxy: 'Galaxy' }

const count = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

function Meter({ label, allowance }: { label: string; allowance: api.Allowances }) {
  // The month can run out before the day does.
  const out = allowance.remaining <= 0 || allowance.monthly.remaining <= 0
  const share = out ? 1 : Math.min(1, allowance.limit ? allowance.used / allowance.limit : 1)
  return <View style={styles.meter} accessible accessibilityLabel={`${label}: ${allowance.used} of ${allowance.limit} today, ${allowance.monthly.used} of ${allowance.monthly.limit} this month`}>
    <View style={styles.line}>
      <T weight="medium" style={styles.fill}>{label}</T>
      <T style={[styles.today, out && styles.out]}>{count(allowance.used)} of {count(allowance.limit)} today</T>
    </View>
    <View style={styles.track}><View style={[styles.done, { width: `${Math.round(share * 100)}%` }, out && styles.doneOut]} /></View>
    <T style={styles.small}>{count(allowance.monthly.used)} of {count(allowance.monthly.limit)} this month</T>
  </View>
}

export function Limits({ onBack }: { onBack: () => void }) {
  const { height } = useWindowDimensions()
  const [limits, setLimits] = useState<api.Limits | null>(null)
  const [problem, setProblem] = useState('')
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let current = true
    setProblem('')
    api.getLimits().then((found) => { if (current) setLimits(found) }).catch((failure) => { if (current) setProblem(failure.message) })
    return () => { current = false }
  }, [tries])
  // Coming back from paying, the new plan is read again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') setTries((n) => n + 1) })
    return () => subscription.remove()
  }, [])

  return <>
    <View style={styles.head}>
      <Springy accessibilityRole="button" accessibilityLabel="Back to your account" onPress={onBack} style={styles.back}><Icon name="back" size={22} /></Springy>
      <T weight="bold" style={[styles.fill, styles.title]}>Plan and limits</T>
      {limits ? <View style={styles.plan}><T weight="medium" style={styles.planText}>{PLANS[limits.plan] || limits.plan}</T></View> : null}
    </View>
    {limits ? <ScrollView style={{ maxHeight: height * 0.55 }} contentContainerStyle={styles.meters}>
      <Meter label="Messages" allowance={{ ...limits.daily, monthly: limits.monthly }} />
      <Meter label="Images Bouse makes" allowance={limits.images} />
      <Meter label="Photos you send" allowance={limits.pictures} />
      <Meter label="Documents you send" allowance={limits.documents} />
      <Meter label="Files Bouse makes" allowance={limits.files} />
      <T style={styles.small}>Daily limits reset at midnight UTC, monthly ones on the 1st.</T>
    </ScrollView> : problem
      ? <><T style={styles.problem}>{problem}</T><Button kind="quiet" label="Try again" onPress={() => setTries(tries + 1)} /></>
      : <ActivityIndicator style={styles.wait} color={colors.mine} />}
    {limits && limits.plan !== 'galaxy' ? <>
      <Button label="Upgrade plan" onPress={upgrade} />
      <T style={[styles.small, styles.center]}>Opens voai.im. Sign in there with this same account.</T>
    </> : null}
  </>
}

const styles = themed(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.theirs },
  title: { fontSize: 18 },
  plan: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: colors.theirs },
  planText: { fontSize: 14 },
  meters: { gap: 18, paddingVertical: 8 },
  meter: { gap: 7 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  fill: { flex: 1 },
  today: { fontSize: 14, color: colors.muted },
  out: { color: colors.danger },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.theirs, overflow: 'hidden' },
  done: { height: 8, borderRadius: 4, backgroundColor: colors.mine },
  doneOut: { backgroundColor: colors.danger },
  small: { fontSize: 13, color: colors.muted },
  center: { textAlign: 'center' },
  problem: { color: colors.danger, fontSize: 14 },
  wait: { paddingVertical: 40 },
}))
