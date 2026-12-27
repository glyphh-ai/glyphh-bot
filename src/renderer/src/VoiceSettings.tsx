import { useEffect, useRef, useState } from 'react'
import { localVoices, type VoicePaths } from '../../shared/voice'
import { api, set, setSettings, toast, useStore, why } from './store'
import { mic, speak, stopSpeaking } from './voice'

const paths = { python: 'Python with faster-whisper', model: 'Whisper model folder', library: 'eSpeak NG library' }

export function VoiceSettings(): JSX.Element {
  const s = useStore(state => state.settings)
  const { canSpeak, canListen } = s.voice
  const listening = useStore(state => state.listening)
  const hearing = useStore(state => state.hearing)
  const [heard, setHeard] = useState('')
  const testing = useRef(false)
  useEffect(() => {
    // Never route a Settings mic test into a currently listening chat.
    if (mic.on) mic.stop()
    return () => {
      if (testing.current) mic.stop()
    }
  }, [])

  async function choose(field: keyof VoicePaths | 'reset'): Promise<void> {
    try {
      set({ settings: await api.voice.choose(field) })
    } catch (e) {
      toast(why(e))
    }
  }

  function test(): void {
    if (mic.on) {
      mic.stop()
      testing.current = false
      return
    }
    stopSpeaking()
    setHeard('')
    testing.current = true
    void mic.start(text => {
      testing.current = false
      setHeard(text || 'No speech recognized. Try again.')
    }, true)
  }

  return (
    <>
      <h3>Local voice</h3>
      <small className="dim">Audio stays on this Mac. Chat sends the transcript to your selected AI provider. The mic test stays here.</small>
      <label className="check">
        <input type="checkbox" checked={!s.muted} onChange={() => {
          if (!s.muted) stopSpeaking()
          void setSettings({ muted: !s.muted })
        }} />
        Speak bot replies
      </label>
      <label className="check">
        <input type="checkbox" checked={s.useBotVoices} onChange={e => void setSettings({ useBotVoices: e.target.checked })} />
        Use individual bot voices
      </label>
      <label>
        eSpeak NG · Default voice
        <div className="row">
          <select value={s.speechVoice} onChange={e => void setSettings({ speechVoice: e.target.value })}>
            {localVoices.map(v => <option key={v.id} value={v.id}>{v.name} · {v.desc}</option>)}
          </select>
          <button className="btn" disabled={!canSpeak} onClick={() => void speak('Hello from Glyphh Bot. This is my local voice.', '', true)}>Preview</button>
        </div>
        <small>{canSpeak ? (s.useBotVoices ? 'Choose individual voices in the bot editor.' : 'All bots use this voice.') : 'Select the eSpeak NG library in Local files below.'}</small>
      </label>
      <div className="row">
        <label style={{ flex: 1 }}>Speed
          <select value={s.speechRate} onChange={e => void setSettings({ speechRate: Number(e.target.value) })}>
            {[110, 135, 160, 185, 210, 240].map(n => <option key={n} value={n}>{n} words/min</option>)}
          </select>
        </label>
        <label style={{ flex: 1 }}>Pitch
          <select value={s.speechPitch} onChange={e => void setSettings({ speechPitch: Number(e.target.value) })}>
            {['Low', 'Lower', 'Normal', 'Higher', 'High'].map((name, i) => <option key={name} value={20 + i * 15}>{name}</option>)}
          </select>
        </label>
      </div>
      <label>
        faster-whisper · Spoken language
        <div className="row">
          <select value={s.speechLanguage} onChange={e => void setSettings({ speechLanguage: e.target.value })}>
            <option value="en">English</option>
            <option value="">Auto-detect (multilingual model)</option>
          </select>
          <button className="btn" disabled={!canListen || (listening && !testing.current)} onClick={test}>
            {listening && testing.current ? 'Stop test' : 'Test mic'}
          </button>
        </div>
        <small role="status">{!canListen ? 'Select Python and a model in Local files below.' : testing.current && listening ? hearing ? 'Transcribing…' : 'Say a sentence, then pause.' : heard}</small>
      </label>
      <div className="row">
        <label style={{ flex: 1 }}>Mic sensitivity
          <select value={s.micThreshold} onChange={e => void setSettings({ micThreshold: Number(e.target.value) })}>
            <option value="9">High</option><option value="18">Normal</option><option value="36">Low</option>
          </select>
        </label>
        <label style={{ flex: 1 }}>Pause to finish
          <select value={s.silenceMs} onChange={e => void setSettings({ silenceMs: Number(e.target.value) })}>
            {[600, 900, 1200, 1800, 2400].map(n => <option key={n} value={n}>{n / 1000} seconds</option>)}
          </select>
        </label>
      </div>
      <details>
        <summary>Local files · {canListen && canSpeak ? 'Found both engines' : 'Setup needed'}</summary>
        <p className="dim">Choose only trusted local files. The eSpeak NG library needs an adjacent espeak-ng-data folder.</p>
        {(Object.keys(paths) as (keyof VoicePaths)[]).map(field => (
          <div key={field} className="row" style={{ marginBottom: 12 }}>
            <label style={{ flex: 1, minWidth: 0 }}>{paths[field]}
              <small style={{ overflowWrap: 'anywhere' }}>{s.voice.paths[field] || 'Not found'}</small>
            </label>
            <button className="btn ghost" onClick={() => void choose(field)}>Choose</button>
          </div>
        ))}
        <button className="btn ghost" onClick={() => void choose('reset')}>Reset to detected files</button>
      </details>
    </>
  )
}
