import { api, get, set, toast, why } from './store'
import capture from './capture.js?raw'

let audio: HTMLAudioElement | null = null
let endSpeech: (() => void) | null = null
let generation = 0
type Speaker = NonNullable<ReturnType<typeof get>['speaker']>

function playing(speaker: Speaker | null): void {
  set(s => {
    const status = { ...s.status }
    if (s.speaker) status[s.speaker.botId] = 'idle'
    if (speaker) status[speaker.botId] = 'speaking'
    return { speaker, status }
  })
}

function level(v: number): void {
  document.documentElement.style.setProperty('--level', v.toFixed(3))
}

export async function speak(text: string, voiceId: string, preview = false, speaker?: Speaker): Promise<void> {
  if (preview && (get().checking || Object.values(get().busy).some(Boolean))) {
    toast('Stop the conversation before previewing another voice.')
    return
  }
  if ((!preview && get().settings.muted) || !text.trim()) return
  if (!get().settings.voice.canSpeak) {
    if (preview) toast('Choose eSpeak NG in Voice settings.')
    return
  }
  stopSpeaking()
  const id = generation
  mic.paused = true
  let url = ''
  try {
    const cancelled = new Promise<null>(resolve => { endSpeech = () => resolve(null) })
    const bytes = await Promise.race([api.voice.tts(text, voiceId), cancelled])
    if (id !== generation || !bytes?.length) return
    url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'audio/wav' }))
    await new Promise<void>((resolve, reject) => {
      audio = new Audio(url)
      endSpeech = resolve
      audio.onplaying = () => {
        if (id === generation && speaker) playing(speaker)
      }
      audio.onwaiting = () => {
        if (id === generation && speaker) playing(null)
      }
      audio.onended = () => resolve()
      audio.onerror = () => reject(new Error('Could not play the local speech audio.'))
      void audio.play().catch(reject)
    })
  } catch (e) {
    if (id === generation) toast(why(e))
  } finally {
    if (url) URL.revokeObjectURL(url)
    if (id === generation) stopSpeaking()
  }
}

export function stopSpeaking(): void {
  generation++
  if (get().speaker) playing(null)
  audio?.pause()
  endSpeech?.()
  audio = null
  endSpeech = null
  mic.paused = false
}

class Mic {
  paused = false
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private session = 0
  private active = false

  get on(): boolean {
    return this.active
  }

  async start(onHeard: (text: string) => void, test = false, interrupt?: () => void): Promise<void> {
    if (this.active) return
    if (!get().settings.voice.canListen) {
      toast('Choose a local faster-whisper environment and model in Voice settings.')
      return
    }
    const session = ++this.session
    this.active = true
    const url = URL.createObjectURL(new Blob([capture], { type: 'text/javascript' }))
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      })
      if (session !== this.session) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      this.stream = stream
      const ctx = this.ctx = new AudioContext({ sampleRate: 16000 })
      await ctx.audioWorklet.addModule(url)
      if (session !== this.session) return
      const node = new AudioWorkletNode(ctx, 'glyphh-capture', {
        numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit'
      })
      const frames: Float32Array[] = []
      let voiced = 0
      let quiet = 0
      let pending = false
      let loud = 0
      const reset = (): void => {
        frames.length = voiced = quiet = 0
        level(0)
      }
      node.port.onmessage = async ({ data }: MessageEvent<Float32Array>) => {
        if (session !== this.session) return
        const { micThreshold, silenceMs, autoVoice } = get().settings
        const rms = Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length)
        // Detect a sustained interruption before transcription. Discard the
        // interrupting clip and speaker echo instead of sending a new task.
        if (this.paused || pending || (!test && get().checking)) {
          loud = !test && autoVoice && get().speaker && rms * 1000 >= micThreshold * 1.5 ? loud + 1 : 0
          if (loud >= 3) interrupt?.()
          return reset()
        }
        loud = 0
        level(Math.min(1, rms * 9))
        frames.push(data)
        if (rms * 1000 >= micThreshold) {
          voiced++
          quiet = 0
        } else if (voiced) quiet++
        else if (frames.length > 6) frames.shift() // Retain 300 ms before the first syllable.
        if (quiet * 50 < silenceMs && frames.length < 900) return
        if (voiced < 4) return reset()
        const pcm = new Float32Array(data.length * frames.length)
        frames.forEach((frame, i) => pcm.set(frame, i * data.length))
        reset()
        pending = true
        set({ hearing: true })
        try {
          const text = await api.voice.stt(pcm)
          if (session !== this.session) return
          if (test) this.stop()
          if (test || text.replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim()) onHeard(text)
        } catch (e) {
          if (session === this.session) {
            this.stop()
            toast(why(e))
          }
        } finally {
          pending = false
          if (session === this.session) set({ hearing: false })
        }
      }
      ctx.createMediaStreamSource(stream).connect(node)
      await ctx.resume()
      if (session === this.session) set({ listening: true })
    } catch (e) {
      if (session !== this.session) return
      this.stop()
      toast((e as Error).name === 'NotAllowedError' ? 'Allow microphone access in System Settings.' : why(e))
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  stop(): void {
    this.session++
    this.active = false
    this.stream?.getTracks().forEach(t => t.stop())
    void this.ctx?.close()
    this.stream = null
    this.ctx = null
    level(0)
    set({ listening: false, hearing: false })
  }
}

export const mic = new Mic()
