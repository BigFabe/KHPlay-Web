import { useEffect, useRef } from 'preact/hooks'
import {
  Play,
  Pause,
  Shuffle,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  Maximize2,
  X,
  LoaderCircle,
} from 'lucide-preact'
import { tr, format, panel, toast, openAlbum } from './store'
import {
  playing,
  current,
  queue,
  status,
  position,
  duration,
  toggle,
  step,
  seek,
  volume,
  shuffle,
  toggleShuffle,
  repeat,
  actual,
} from './player'
import { clock } from './library'
import { Button, Cover, Like, TrackList } from './components'
import { Preferences } from './settings'
import { Lake } from './lake'
function Transport() {
  return (
    <div class="controls row">
      <Button
        active={shuffle.value}
        icon={Shuffle}
        label={tr('Zufallswiedergabe', 'Shuffle')}
        size={18}
        action={toggleShuffle}
      />
      <Button label={tr('Vorheriger Titel', 'Previous track')} action={() => step(-1)}>
        <SkipBack fill="currentColor" size={21} />
      </Button>
      <PlayButton />
      <Button label={tr('Nächster Titel', 'Next track')} action={() => step(1)}>
        <SkipForward fill="currentColor" size={21} />
      </Button>
      <Button
        icon={repeat.value === 2 ? Repeat1 : Repeat}
        label={
          [
            tr('Wiederholen', 'Repeat'),
            tr('Alle wiederholen', 'Repeat all'),
            tr('Titel wiederholen', 'Repeat one'),
          ][repeat.value]
        }
        active={!!repeat.value}
        size={18}
        action={() => (repeat.value = (repeat.value + 1) % 3)}
      />
    </div>
  )
}
function PlayButton() {
  return (
    <Button
      extra="play"
      label={
        playing.value
          ? 'Pause'
          : status.value === 'loading'
            ? tr('Abbrechen', 'Cancel')
            : tr('Abspielen', 'Play')
      }
      action={toggle}
    >
      {status.value === 'loading' ? (
        <LoaderCircle class="spin" />
      ) : playing.value ? (
        <Pause fill="currentColor" size={21} />
      ) : (
        <Play fill="currentColor" size={21} />
      )}
    </Button>
  )
}
function Slider({ value, max, onInput, label }) {
  return (
    <input
      type="range"
      min="0"
      max={max || 1}
      step="any"
      aria-label={label}
      value={value}
      onInput={(e) => onInput(+e.target.value)}
      style={{ '--progress': (100 * value) / (max || 1) + '%' }}
    />
  )
}
function Progress() {
  const length = duration.value || current.value.seconds
  return (
    <div class="progress">
      <span>{clock(position.value)}</span>
      <Slider label={tr('Position', 'Position')} max={length} value={position.value} onInput={seek} />
      <span>{clock(length || 0)}</span>
    </div>
  )
}
export function Player() {
  const t = current.value,
    a = t.album,
    last = useRef(0.7)
  return (
    <footer>
      <div class="wrap player">
        <div class="now row">
          <button
            class="artbtn"
            onClick={() => openAlbum(a)}
            aria-label={tr('Album öffnen', 'Open album')}
          >
            <Cover album={a} />
          </button>
          <button class="info" onClick={() => (panel.value = 'now')}>
            <strong>{t.name}</strong>
            <small>
              {status.value === 'error' ? tr('Stream nicht verfügbar', 'Stream unavailable') : a.name}
            </small>
          </button>
          <Like a={a} />
        </div>
        <div class="center">
          <Transport />
          <Progress />
        </div>
        <div class="right row">
          <button
            class="quality"
            title={tr('Audioformat', 'Audio format')}
            onClick={() => (panel.value = 'settings')}
          >
            {(actual.value || format.value).toUpperCase()}
          </button>
          <Button
            icon={ListMusic}
            label={tr('Warteschlange', 'Queue')}
            action={() => (panel.value = 'queue')}
          />
          <div class="volume row">
            <Button
              icon={volume.value ? Volume2 : VolumeX}
              size={20}
              label={tr('Ton umschalten', 'Mute / unmute')}
              action={() => {
                if (volume.value) {
                  last.current = volume.value
                  volume.value = 0
                } else volume.value = last.current
              }}
            />
            <Slider
              value={volume.value}
              max={1}
              label={tr('Lautstärke', 'Volume')}
              onInput={(n) => (volume.value = n)}
            />
          </div>
          <Button
            icon={Maximize2}
            size={18}
            label={tr('Player vergrößern', 'Expand player')}
            action={() => (panel.value = 'now')}
          />
        </div>
      </div>
    </footer>
  )
}
export function Dialog() {
  const ref = useRef(),
    name = panel.value
  useEffect(() => ref.current.scrollTo(0, 0), [name])
  useEffect(() => {
    ref.current.showModal()
    document.body.classList.add('locked')
    return () => document.body.classList.remove('locked')
  }, [])
  const closeButton = (
    <Button extra="close" icon={X} label={tr('Schließen', 'Close')} action={() => (panel.value = '')} />
  )
  return (
    <dialog
      ref={ref}
      class={name === 'now' ? 'expanded' : name}
      onCancel={() => (panel.value = '')}
      onClick={(e) => {
        if (e.target === ref.current) panel.value = ''
      }}
    >
      <div class="dialogBody">
        {name === 'settings' ? (
          <div class="settingsHeader">
            <h2>{tr('Einstellungen', 'Settings')}</h2>
            {closeButton}
          </div>
        ) : (
          closeButton
        )}
        {name === 'queue' ? (
          <>
            <h2>{tr('Warteschlange', 'Queue')}</h2>
            <TrackList inQueue tracks={queue.value} />
          </>
        ) : ['now', 'lake'].includes(name) ? (
          <div class="largePlayer">
            {name === 'now' ? (
              <button
                class="artbtn"
                aria-label={tr('Album öffnen', 'Open album')}
                onClick={() => openAlbum(current.value.album)}
              >
                <img
                  class="listener"
                  src={'/art/bg-' + (playing.value ? 'listening' : 'napping') + '.png'}
                  alt=""
                />
                <Cover album={current.value.album} large />
              </button>
            ) : (
              <Lake />
            )}
            <h2>{current.value.name}</h2>
            <p>{current.value.album.name}</p>
            <Progress />
            <Transport />
            <button class="text" onClick={() => (panel.value = 'queue')}>
              <ListMusic />
              {tr('Warteschlange', 'Queue')}
            </button>
          </div>
        ) : (
          <Preferences />
        )}
        {toast.value && (
          <div class="toast" role="status">
            {toast.value}
          </div>
        )}
      </div>
    </dialog>
  )
}
