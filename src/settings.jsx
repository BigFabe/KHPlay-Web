import { useState, useEffect } from 'preact/hooks'
import { Download, ExternalLink, ChevronRight, Trash2, ArrowLeft } from 'lucide-preact'
import {
  tr,
  lang,
  saved,
  format,
  minimum,
  phase,
  season,
  weather,
  motion,
  install,
  panel,
  notify,
  connected,
  account,
  accountError,
  go,
  sync,
  syncFavorites,
  syncing,
  accountFavorites,
} from './store'
import { changeFormat, cacheSize, cacheMessage, reorder, lastUser, lastResult, scrobble } from './player'
import { summary, report, refreshWeather } from './weather'
import { base } from './library'
const pending = saved('pending', '')
function Options({ label, state, choices, onChange }) {
  return (
    <div class="setting">
      <strong>{label}</strong>
      <div class="options">
        {Object.entries(choices).map(([v, name]) => (
          <button
            aria-pressed={state.value === v}
            onClick={() => (onChange ? onChange(v) : (state.value = v))}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}
function Select({ label, state, choices, onChange }) {
  return (
    <label class="setting line">
      <strong>{label}</strong>
      <select
        value={state.value}
        onChange={(e) => {
          if (onChange) onChange(e.target.value)
          else state.value = e.target.value
          e.target.value = state.value
        }}
      >
        {Object.entries(choices).map(([val, title]) => (
          <option value={val}>{title}</option>
        ))}
      </select>
    </label>
  )
}
function Switch({ state, label }) {
  return (
    <label class="setting line">
      <strong>{label}</strong>
      <input
        type="checkbox"
        role="switch"
        checked={state.value}
        onChange={() => (state.value = !state.value)}
      />
    </label>
  )
}
function LastFM() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const inputs = new FormData(e.target)
    setBusy(true)
    setError(false)
    try {
      const api = await import('./lastfm')
      if (!pending.value) {
        pending.value = await api.begin(inputs.get('key').trim(), inputs.get('secret').trim())
        window.open(pending.value, '_blank', 'noopener,noreferrer')
      } else {
        lastUser.value = await api.finish()
        scrobble.value = true
        pending.value = ''
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  async function clear() {
    await (await import('./lastfm')).disconnect()
    lastUser.value = ''
    pending.value = ''
    lastResult.value = ''
    scrobble.value = false
    setError(false)
  }
  return (
    <form onSubmit={submit}>
      {lastUser.value ? (
        <>
          <p>{lastUser.value}</p>
          <Switch state={scrobble} label={tr('Hörverlauf teilen', 'Scrobbling')} />
          {lastResult.value && (
            <p>
              {lastResult.value === '!'
                ? tr('Übertragung fehlgeschlagen.', 'Scrobbling failed.')
                : tr('Zuletzt übertragen · ', 'Last sent · ') + lastResult.value}
            </p>
          )}
          <p>
            {tr(
              'Fehlt der Künstler, wird der Albumname verwendet.',
              'If the artist is missing, the album name is used.',
            )}
          </p>
        </>
      ) : (
        <>
          {pending.value ? (
            <>
              <p>
                {tr(
                  'Gib KHPlay auf Last.fm frei und bestätige anschließend hier die Verbindung.',
                  'Allow access on Last.fm, then confirm here.',
                )}
              </p>
              <a class="text" href={pending.value} target="_blank" rel="noreferrer">
                Last.fm <ExternalLink size={16} />
              </a>
            </>
          ) : (
            <>
              <p>
                {tr(
                  'Deine API-Daten werden verschlüsselt in diesem Browser gespeichert.',
                  'Your API credentials are stored encrypted in this browser.',
                )}
              </p>
              <a
                class="text"
                href="https://www.last.fm/api/account/create"
                target="_blank"
                rel="noreferrer"
              >
                {tr('API-Konto erstellen', 'Get an API key')}
                <ExternalLink size={16} />
              </a>
              <input
                required
                class="field"
                placeholder={tr('API-Schlüssel', 'API key')}
                name="key"
                pattern="[a-zA-Z0-9]{32}"
                autoComplete="off"
              />
              <input
                required
                class="field"
                placeholder="Shared Secret"
                type="password"
                autoComplete="off"
                name="secret"
              />
            </>
          )}
          <button class="primary" disabled={busy}>
            {pending.value
              ? tr('Verbindung bestätigen', 'Confirm connection')
              : tr('Auf Last.fm freigeben', 'Authorize on Last.fm')}
          </button>
          {error && (
            <p>
              {tr(
                'Prüfe die API-Daten und die Freigabe auf Last.fm.',
                'Check your API details and Last.fm approval.',
              )}
            </p>
          )}
        </>
      )}
      {(lastUser.value || pending.value) && (
        <button type="button" class="text" disabled={busy} onClick={clear}>
          {lastUser.value ? tr('Verbindung trennen', 'Disconnect') : tr('Abbrechen', 'Cancel')}
        </button>
      )}
    </form>
  )
}
function Connect() {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  const allowed = location.protocol === 'https:' || local
  function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    form.reset()
    account('login', { username: data.get('username').trim(), password: data.get('password') })
  }
  return (
    <>
      {!connected.value &&
        (allowed ? (
          <form method="post" onSubmit={submit}>
            <p>
              {tr(
                'Melde dich nur auf deinem eigenen KHPlay-Server an. Er übermittelt deine Zugangsdaten an KHInsider und hält die Sitzung bis zu 24 Stunden im Arbeitsspeicher. Dein Passwort wird nicht gespeichert.',
                'Only sign in on a KHPlay server you trust. It sends your credentials to KHInsider and keeps the session in memory for up to 24 hours. Your password is not saved.',
              )}
            </p>
            <label>
              {tr('Benutzername oder E-Mail', 'Username or email')}
              <input class="field" name="username" autoComplete="username" required maxLength={254} />
            </label>
            <label>
              {tr('Passwort', 'Password')}
              <input
                class="field"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={512}
              />
            </label>
            <button class="primary" type="submit" disabled={syncing.value}>
              {syncing.value
                ? tr('Bitte warten …', 'Please wait…')
                : tr('Bei KHInsider anmelden', 'Sign in to KHInsider')}
            </button>
          </form>
        ) : (
          <p>
            {tr(
              'Anmeldung nur über HTTPS oder localhost möglich.',
              'Sign-in requires HTTPS or localhost.',
            )}
          </p>
        ))}
      {accountError.value && <p role="alert">{accountError.value}</p>}
      {connected.value && (
        <>
          <p>
            {accountFavorites.value.length} {tr('Lieblinge bei KHInsider', 'favorites on KHInsider')}
          </p>
          <p>
            {tr(
              'Mit aktivem Abgleich ändert das Herz deine KHInsider-Liste. Aktualisieren lädt Änderungen von KHInsider. Deine lokale Liste bleibt separat erhalten.',
              'While syncing, the heart updates your KHInsider list. Refresh to load changes from KHInsider. Your local list stays separate.',
            )}
          </p>
          {sync.value ? (
            <button class="secondary" disabled={syncing.value} onClick={syncFavorites}>
              {tr('Lieblinge aktualisieren', 'Refresh favorites')}
            </button>
          ) : (
            <button
              class="primary"
              disabled={syncing.value}
              onClick={() => {
                sync.value = true
                go('favorites')
              }}
            >
              {tr('Abgleich aktivieren', 'Enable sync')}
            </button>
          )}
        </>
      )}
      {sync.value && !connected.value && (
        <p>
          {tr(
            'Deine zuletzt geladenen Lieblinge bleiben bis zur Abmeldung sichtbar.',
            'Your last synced favorites remain visible until you sign out.',
          )}
        </p>
      )}
      {(sync.value || connected.value) && (
        <button class="text" disabled={syncing.value} onClick={() => account('logout')}>
          {tr('Abmelden und lokale Liste verwenden', 'Sign out and use local favorites')}
        </button>
      )}
      <a class="text" href={base + '/cp/favorites'} target="_blank" rel="noreferrer">
        {tr('Auf KHInsider öffnen', 'Open on KHInsider')} <ExternalLink size={16} />
      </a>
    </>
  )
}
function AudioCache() {
  const [used, setUsed] = useState(null)
  useEffect(() => {
    const handler = (e) => {
      if (typeof e.data?.bytes === 'number') setUsed(e.data.bytes)
    }
    navigator.serviceWorker?.addEventListener('message', handler)
    cacheMessage('usage')
    return () => navigator.serviceWorker?.removeEventListener('message', handler)
  }, [])
  return (
    <>
      <Select
        state={cacheSize}
        label={tr('Audio-Cache', 'Audio cache')}
        choices={Object.fromEntries(
          [0, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768].map((n) => [
            n,
            n === 0 ? tr('Aus', 'Off') : n >= 1024 ? n / 1024 + ' GB' : n + ' MB',
          ]),
        )}
        onChange={(v) => (cacheSize.value = Number(v))}
      />
      <div class="line cacheUsage">
        <small>
          {used === null
            ? tr('Speicherlimit auf dem Gerät', 'On-device storage limit')
            : (used / 1048576).toFixed(1) + ' MB ' + tr('belegt', 'used')}
        </small>
        <button class="text" disabled={!used} onClick={() => cacheMessage('clear')}>
          <Trash2 size={15} />
          {tr('Leeren', 'Clear')}
        </button>
      </div>
    </>
  )
}
export function Preferences() {
  const name = panel.value
  if (name !== 'settings')
    return (
      <>
        <button class="text back" onClick={() => (panel.value = 'settings')}>
          <ArrowLeft size={17} />
          {tr('Einstellungen', 'Settings')}
        </button>
        <h2>{name === 'connect' ? 'KHInsider' : 'Last.fm'}</h2>
        {name === 'connect' ? <Connect /> : <LastFM />}
      </>
    )
  return (
    <>
      <Options
        state={lang}
        label={tr('Sprache', 'Language')}
        choices={{ system: 'System', de: 'Deutsch', en: 'English' }}
      />
      <Options
        state={format}
        label={tr('Audioformat', 'Audio format')}
        choices={{ flac: 'FLAC', mp3: 'MP3' }}
        onChange={changeFormat}
      />
      <p>
        {tr(
          'Falls das gewählte Format fehlt, spielt KHPlay das andere ab.',
          'If the selected format is missing, KHPlay plays the other one.',
        )}
      </p>
      <label class="setting line">
        <strong>{tr('Mindestlänge', 'Minimum length')}</strong>
        <span class="row">
          <input
            type="number"
            min="0"
            max="99999"
            class="field seconds"
            value={minimum.value}
            onInput={(e) => {
              minimum.value = Math.max(0, Math.min(99999, Math.floor(+e.target.value || 0)))
              reorder()
            }}
          />
          {tr('Sek.', 'sec')}
        </span>
      </label>
      <p>
        {tr(
          'Kürzere Titel werden nur bei automatischer Wiedergabe übersprungen.',
          'Shorter tracks are skipped only during automatic playback.',
        )}
      </p>
      <AudioCache />
      <hr />
      <Select
        label={tr('Tageszeit', 'Time of day')}
        state={phase}
        choices={{
          auto: tr('Automatisch', 'Automatic'),
          dawn: tr('Morgen', 'Morning'),
          day: tr('Tag', 'Day'),
          dusk: tr('Abend', 'Evening'),
          night: tr('Nacht', 'Night'),
        }}
      />
      <Select
        label={tr('Jahreszeit', 'Season')}
        state={season}
        choices={{
          auto: tr('Automatisch', 'Automatic'),
          spring: tr('Frühling', 'Spring'),
          summer: tr('Sommer', 'Summer'),
          autumn: tr('Herbst', 'Autumn'),
          winter: 'Winter',
        }}
      />
      <Select
        label={tr('Wetter am See', 'Lake weather')}
        state={weather}
        onChange={(v) => {
          if (
            v === 'local' &&
            !confirm(
              tr(
                'Für das Wetter sendet dein Browser den auf 0,1° gerundeten Standort an Open-Meteo. KHPlay speichert keine Koordinaten. Fortfahren?',
                'For local weather your browser sends coordinates rounded to 0.1° to Open-Meteo. KHPlay does not store coordinates. Continue?',
              ),
            )
          )
            return
          weather.value = v
          if (v !== 'local') report.value = null
          else refreshWeather()
        }}
        choices={{
          local: tr('Mein Standort', 'My location'),
          clear: tr('Klar', 'Clear'),
          clouds: tr('Bewölkt', 'Cloudy'),
          fog: tr('Nebel', 'Fog'),
          rain: tr('Regen', 'Rain'),
          snow: tr('Schnee', 'Snow'),
        }}
      />
      {weather.value === 'local' && (
        <>
          <p>
            {summary()} ·{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>
          </p>
          <button class="text" onClick={refreshWeather}>
            {tr('Aktualisieren', 'Refresh')}
          </button>
        </>
      )}
      <Switch label={tr('Animationen', 'Animations')} state={motion} />
      <hr />
      {['connect', 'last'].map((v) => (
        <button class="setting line" onClick={() => (panel.value = v)}>
          <strong>
            {v === 'connect' ? tr('KHInsider-Lieblinge', 'KHInsider favorites') : 'Last.fm'}
          </strong>
          <span class="text">
            {v === 'connect'
              ? !connected.value && sync.value
                ? tr('Anmelden', 'Sign in')
                : connected.value
                  ? tr('Verbunden', 'Connected')
                  : tr('Verbinden', 'Connect')
              : lastUser.value || tr('Einrichten', 'Set up')}
            <ChevronRight size={17} />
          </span>
        </button>
      ))}
      {!matchMedia('(display-mode: standalone)').matches && (
        <>
          <hr />
          {install.value ? (
            <button
              class="secondary"
              onClick={async () => {
                await install.value.prompt()
                install.value = null
              }}
            >
              <Download size={18} />
              {tr('KHPlay installieren', 'Install KHPlay')}
            </button>
          ) : (
            <p>
              {tr(
                'Zum Installieren in Chrome im Menü „KHPlay installieren“ wählen.',
                'To install, choose “Install KHPlay” in the Chrome menu.',
              )}
            </p>
          )}
        </>
      )}
    </>
  )
}
