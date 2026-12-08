import { useEffect, useState } from 'react'
import { languages, messagesFor, type Language } from '../lib/localization'

export const themes = ['dark', 'light', 'system'] as const
type Theme = (typeof themes)[number]
const storageKey = 'turnly.preferences'
const defaults = { theme: 'dark' as Theme, language: 'en' as Language, brandColor: '#D97706' }

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    return {
      theme: themes.includes(saved.theme) ? saved.theme as Theme : defaults.theme,
      language: Object.hasOwn(languages, saved.language) ? saved.language as Language : defaults.language,
      brandColor: /^#[a-f\d]{6}$/i.test(saved.brandColor) ? String(saved.brandColor) : defaults.brandColor,
    }
  } catch {
    return defaults
  }
}

function brandForeground(color: string) {
  const channels = [1, 3, 5].map(offset => {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
  return luminance > 0.179 ? '#000' : '#fff'
}

export function usePreferences() {
  const [preferences, setPreferences] = useState(readPreferences)
  const { theme, language, brandColor } = preferences

  useEffect(() => {
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const root = document.documentElement
    const applyTheme = () => {
      root.dataset.theme = theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
      root.style.colorScheme = root.dataset.theme
    }
    applyTheme()
    if (theme !== 'system') return
    system.addEventListener('change', applyTheme)
    return () => system.removeEventListener('change', applyTheme)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.style.setProperty('--brand', brandColor)
    document.documentElement.style.setProperty('--brand-foreground', brandForeground(brandColor))
    try {
      localStorage.setItem(storageKey, JSON.stringify(preferences))
    } catch {
      // Preferences still apply for the current session.
    }
  }, [brandColor, language, preferences])

  function update(change: Partial<typeof preferences>) {
    setPreferences(current => ({ ...current, ...change }))
  }

  return { ...preferences, update, messages: messagesFor(language) }
}

export type Preferences = ReturnType<typeof usePreferences>
