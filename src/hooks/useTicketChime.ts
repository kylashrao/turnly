import { useEffect, useRef, useState } from 'react'

function playChime(context: AudioContext) {
  const start = context.currentTime + 0.02
  for (const [frequency, offset] of [[523.25, 0], [659.25, 0.16]]) {
    const note = context.createOscillator()
    const volume = context.createGain()
    const time = start + offset
    note.frequency.value = frequency
    volume.gain.setValueAtTime(0, time)
    volume.gain.linearRampToValueAtTime(0.09, time + 0.025)
    volume.gain.exponentialRampToValueAtTime(0.001, time + 0.25)
    note.connect(volume)
    volume.connect(context.destination)
    note.onended = () => {
      note.disconnect()
      volume.disconnect()
    }
    note.start(time)
    note.stop(time + 0.26)
  }
}

export function useTicketChime(called: boolean) {
  const audio = useRef<AudioContext | null>(null)
  const pending = useRef(false)
  const [sound, setSound] = useState<'locked' | 'enabled' | 'unavailable'>(
    () => typeof AudioContext === 'undefined' ? 'unavailable' : 'locked',
  )

  useEffect(() => {
    pending.current = called
  }, [called])

  useEffect(() => {
    if (typeof AudioContext === 'undefined') return

    function syncState() {
      const context = audio.current
      if (context) setSound(context.state === 'running' ? 'enabled' : 'locked')
    }

    function unlock() {
      try {
        if (!audio.current) {
          audio.current = new AudioContext()
          audio.current.addEventListener('statechange', syncState)
        }
        syncState()
        if (audio.current.state !== 'running') {
          void audio.current.resume().then(syncState, syncState)
        }
      } catch {
        setSound('unavailable')
      }
    }

    // A click covers mouse, touch and keyboard activation of the sound button.
    window.addEventListener('click', unlock, true)
    return () => {
      window.removeEventListener('click', unlock, true)
      const context = audio.current
      audio.current = null
      if (context) {
        context.removeEventListener('statechange', syncState)
        void context.close().catch(() => undefined)
      }
    }
  }, [])

  useEffect(() => {
    const context = audio.current
    if (!called || !pending.current || context?.state !== 'running') return
    pending.current = false
    playChime(context)
  }, [called, sound])

  return sound
}
