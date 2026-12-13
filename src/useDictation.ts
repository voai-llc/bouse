// Voice typing: the microphone is recorded and the recording is turned into text
// by ElevenLabs on the VOAI server. Nothing is recognised on the phone.
import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio'
import { File } from 'expo-file-system'
import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { transcribe } from './api'
import { join } from './dictation'
import { tap } from './haptics'

// Speech needs little: mono, 16 kHz, small files that upload quickly.
export const SPEECH_RECORDING: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac', extension: '.m4a', sampleRate: 16000 },
  ios: { outputFormat: 'aac ', audioQuality: 96, extension: '.m4a', sampleRate: 16000 },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
}
// A recording longer than this is stopped and sent.
const LONGEST_MS = 5 * 60 * 1000
const NOTHING = 'I did not hear anything. Check your microphone and try again.'
const BLOCKED = 'Allow the microphone in your phone settings to type with your voice.'

type Run = { base: string; language: string; onDone: (text: string) => void; stopping: boolean; asking: boolean; timer?: ReturnType<typeof setTimeout>; abort?: AbortController }

export function useDictation(onProblem: (message: string) => void) {
  const recorder = useAudioRecorder(SPEECH_RECORDING)
  const [listening, setListening] = useState(false)
  const [words, setWords] = useState({ settled: '', interim: '' })
  const [level, setLevel] = useState(0)
  const run = useRef<Run | null>(null)
  const report = useRef(onProblem)
  report.current = onProblem

  const end = (current: Run, text: string, problem?: string) => {
    if (run.current !== current) return
    run.current = null
    clearTimeout(current.timer)
    setListening(false)
    setLevel(0)
    current.onDone(text)
    if (problem) report.current(problem)
  }

  const release = async () => {
    try { if (recorder.isRecording) await recorder.stop() } catch {}
    try { await setAudioModeAsync({ allowsRecording: false }) } catch {}
  }

  const start = async (base: string, language: string, onDone: (text: string) => void) => {
    if (run.current) return
    const current: Run = { base, language, onDone, stopping: false, asking: true }
    run.current = current
    setWords({ settled: base, interim: '' })
    setListening(true)
    try {
      const permission = await requestRecordingPermissionsAsync()
      if (run.current !== current) return
      if (!permission.granted) return end(current, base, BLOCKED)
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      if (run.current !== current) { await release(); return }
      recorder.record()
    } catch {
      await release()
      return end(current, base, 'Voice typing could not start on this phone.')
    }
    current.asking = false
    tap('start')
    current.timer = setTimeout(() => stop(), LONGEST_MS)
  }

  /** Done: the recording is sent and the words are added to the box. */
  const stop = async () => {
    const current = run.current
    if (!current || current.stopping) return
    current.stopping = true
    tap('done')
    clearTimeout(current.timer)
    if (current.asking) return end(current, current.base)
    setWords({ settled: current.base, interim: 'Writing it down…' })
    setLevel(0)
    try {
      await release()
      const uri = recorder.uri
      if (!uri) return end(current, current.base, NOTHING)
      const audio = await new File(uri).base64()
      if (run.current !== current) return
      current.abort = new AbortController()
      const { text } = await transcribe(audio, 'audio/mp4', current.language, current.abort.signal)
      if (run.current !== current) return
      if (!text) return end(current, current.base, NOTHING)
      end(current, join(current.base, text))
    } catch (failure: any) {
      if (run.current !== current) return
      end(current, current.base, failure?.message || 'Voice typing could not read that. Try again.')
    }
  }

  /** Throws away what was said. */
  const cancel = () => {
    const current = run.current
    if (!current) return
    current.abort?.abort()
    end(current, current.base)
    release()
  }

  /** The language is used when the recording is sent. */
  const change = (language: string) => { if (run.current) run.current.language = language }

  // The loudness of the voice, about 10 times a second while recording.
  useEffect(() => {
    if (!listening) return
    const timer = setInterval(() => {
      const current = run.current
      if (!current || current.asking || current.stopping) return
      try {
        // Metering is in decibels, from about -60 (quiet) to 0 (loud).
        const db = recorder.getStatus().metering
        if (typeof db === 'number') setLevel(Math.min(1, Math.max(0, (db + 55) / 45)))
      } catch {}
    }, 100)
    return () => clearInterval(timer)
  }, [listening])

  useEffect(() => {
    // The microphone is let go when the app is put away; what was said is sent on.
    // Android's permission question also puts the app away for a moment, which does not count.
    const away = AppState.addEventListener('change', (state) => { if (state === 'background' && run.current && !run.current.asking) stop() })
    return () => {
      away.remove()
      const current = run.current
      if (current) { clearTimeout(current.timer); current.abort?.abort(); run.current = null; release() }
    }
  }, [])

  return { listening, words, level, start, stop, cancel, change }
}
