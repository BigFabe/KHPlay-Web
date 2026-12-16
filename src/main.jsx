import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import {
  Compass,
  Heart,
  History,
  Search,
  Settings,
  Play,
  ListMusic,
  ChevronRight,
  ArrowLeft,
  X,
  Dices,
  RefreshCw,
  LoaderCircle,
  Disc3,
  Trophy,
  Sparkles,
  Expand,
  ExternalLink,
} from 'lucide-preact'
import {
  page,
  go,
  tr,
  query,
  panel,
  toast,
  mix,
  remix,
  openAlbum,
  recommendations,
  recents,
  favorites,
  searches,
  sort,
  albums,
  remember,
  getAlbum,
  catalog,
  albumURL,
  notify,
  minimum,
  sync,
  connected,
  syncFavorites,
} from './store'
import { shuffled, eligible } from './library'
import { toggle, start, cacheMessage } from './player'
import { Button, Like, Cover, ArtCard, Shelf, TrackList } from './components'
import { Lake } from './lake'
import { Dialog, Player } from './controls'
import './styles.css'

function Header() {
  const pages = [
    ['home', Compass, tr('Entdecken', 'Discover')],
    ['favorites', Heart, tr('Lieblinge', 'Favorites')],
    ['history', History, tr('Verlauf', 'History')],
  ]
  const active = page.value
  const [compact, resize] = useState(innerWidth <= 580)
  useEffect(() => {
    const update = () => resize(innerWidth <= 580)
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return (
    <header>
      <div class="wrap header">
        <button class="logo" onClick={() => go('home')}>
          <img src="/cat.png" alt="" />
          KHPlay
        </button>
        <nav>
          {pages.map(([id, Icon, label]) => (
            <button key={id} class={active === id ? 'selected' : ''} onClick={() => go(id)}>
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>
        <form
          class="search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            rememberSearch(query.value)
          }}
        >
          <Search size={19} />
          <input
            aria-label={tr('Suche', 'Search')}
            type="text"
            placeholder={
              compact
                ? tr('Suchen …', 'Search …')
                : tr('Spiel oder Soundtrack suchen', 'Find a game or soundtrack')
            }
            value={active === 'search' ? query.value : ''}
            onFocus={() => go('search')}
            onInput={(e) => {
              query.value = e.target.value
              if (page.value !== 'search') go('search')
            }}
          />
          {active === 'search' ? (
            <Button
              icon={X}
              size={17}
              label={tr('Suche schließen', 'Close search')}
              action={() => {
                if (query.value) query.value = ''
                else go('home')
              }}
            />
          ) : (
            <kbd>/</kbd>
          )}
        </form>
        <Button
          label={tr('Einstellungen', 'Settings')}
          icon={Settings}
          size={23}
          action={() => (panel.value = 'settings')}
        />
      </div>
    </header>
  )
}
function Hero() {
  const tracks = mix.value,
    minutes = Math.round(tracks.reduce((n, t) => n + t.seconds, 0) / 60)
  return (
    <div class="hero">
      <Lake />
      <div class="intro">
        <h1>{tr('Dein Mix', 'Your mix')}</h1>
        <button class="mixinfo" onClick={() => go('mix')}>
          {tracks.length} {tr('Titel', 'tracks')}
          <i /> {minutes > 59 ? Math.floor(minutes / 60) + tr(' Std. ', ' hr ') : ''}
          {minutes % 60} {tr('Min.', 'min')}
          <ChevronRight size={16} />
        </button>
        <div class="row">
          <button
            class="primary"
            onClick={() =>
              start(
                tracks,
                tracks.find((t) => eligible(t, minimum.value)),
              )
            }
          >
            <Play size={19} fill="currentColor" />
            {tr('Abspielen', 'Play')}
          </button>
          <Button
            label={tr('Neu mischen', 'New mix')}
            extra="glass"
            icon={RefreshCw}
            size={19}
            action={() => {
              remix()
              notify(tr('Neu gemischt · ', 'New mix · ') + mix.value[0].name)
            }}
          />
        </div>
      </div>
      <Button
        label={tr('See vergrößern', 'Expand lake')}
        extra="glass expand"
        icon={Expand}
        size={18}
        action={() => (panel.value = 'lake')}
      />
    </div>
  )
}
function Home() {
  const list = recommendations()
  return (
    <>
      <Hero />
      <Shelf title={tr('Für dich entdeckt', 'Picked for you')} list={list} icon={Sparkles} />
      {recents.value.length > 0 && (
        <Shelf
          list={recents.value}
          title={tr('Zuletzt gehört', 'Recently played')}
          action={() => go('history')}
        />
      )}
      <section>
        <div class="heading">
          <h2>
            <ListMusic />
            {tr('Dein Mix', 'Your mix')}
          </h2>
          <button class="text" onClick={() => go('mix')}>
            {tr('Alle Titel', 'All tracks')} <ChevronRight size={17} />
          </button>
        </div>
        <TrackList tracks={mix.value.slice(0, 5)} source={mix.value} />
      </section>
      <div class="feeds">
        {[
          ['latest', Disc3, tr('Neu hinzugefügt', 'New albums')],
          ['charts', Trophy, 'Top 100'],
        ].map(([id, Icon, name]) => (
          <button class="secondary" onClick={() => go(id)}>
            <Icon size={21} />
            {name}
            <ChevronRight size={20} />
          </button>
        ))}
      </div>
    </>
  )
}
function rememberSearch(s) {
  const text = s.trim()
  if (text)
    searches.value = [
      text,
      ...searches.value.filter((x) => x.toLowerCase() !== text.toLowerCase()),
    ].slice(0, 8)
}
function Grid({ list }) {
  return (
    <div class="grid">
      {list.map((a) => (
        <ArtCard key={a.id} a={a} />
      ))}
    </div>
  )
}
function Access() {
  return (
    <button class="text" onClick={() => (panel.value = 'connect')}>
      {tr('Lieblinge mit KHInsider abgleichen', 'Sync favorites with KHInsider')}{' '}
      <ChevronRight size={16} />
    </button>
  )
}
function AlbumResults({ list, ranked = false }) {
  const [limit, more] = useState(60)
  return (
    <div class="results">
      {list.slice(0, limit).map((a, i) => (
        <div class="result" key={a.id}>
          <button onClick={() => openAlbum(a)}>
            {ranked && <span class="number">{i + 1}</span>}
            <Cover album={a} />
            <span class="info">
              <strong>{a.name}</strong>
              {!ranked && (
                <small>{[a.artist, a.kind, a.year].filter(Boolean).join(' · ') || 'KHInsider'}</small>
              )}
            </span>
          </button>
          <Like a={a} />
        </div>
      ))}
      {limit < list.length && (
        <button class="secondary" onClick={() => more(limit + 80)}>
          {tr('Mehr laden', 'Show more')} · {limit} / {list.length}
        </button>
      )}
    </div>
  )
}
function SearchPage() {
  const q = query.value.trim(),
    [result, set] = useState(null),
    [rev, retry] = useState(0),
    [roll, reroll] = useState(recommendations)
  useEffect(() => {
    set(null)
    if (!q) return
    let stale = false
    const handle = setTimeout(
      () =>
        catalog('search', q)
          .then((data) => {
            if (!stale) set({ ...data, items: remember(data.items) })
          })
          .catch(() => {
            if (!stale) set({ items: [], error: true })
          }),
      450,
    )
    return () => {
      clearTimeout(handle)
      stale = true
    }
  }, [q, rev])
  const list = result?.items || []
  if (!q)
    return (
      <>
        {!!searches.value.length && (
          <section>
            <div class="heading">
              <h2>{tr('Zuletzt gesucht', 'Recent searches')}</h2>
              <button class="text" onClick={() => (searches.value = [])}>
                {tr('Löschen', 'Clear')}
              </button>
            </div>
            <div class="chips">
              {searches.value.map((s) => (
                <button class="secondary" onClick={() => (query.value = s)}>
                  {s}
                </button>
              ))}
            </div>
          </section>
        )}
        <div class="heading">
          <h2>{tr('Stöbern', 'Browse')}</h2>
          <button class="text" onClick={() => openAlbum(roll[Math.floor(Math.random() * roll.length)])}>
            <Dices size={20} />
            {tr('Zufallsalbum', 'Random album')}
          </button>
        </div>
        <Grid list={roll} />
        <button class="secondary" onClick={() => reroll(shuffled(roll))}>
          <RefreshCw size={18} />
          {tr('Neu mischen', 'Shuffle')}
        </button>
      </>
    )
  return (
    <section onClick={() => rememberSearch(q)}>
      <div class="heading">
        <h2>{tr('Suchergebnisse', 'Search results')}</h2>
        {!result && <LoaderCircle class="spin" />}
      </div>
      {result?.error && (
        <div class="notice">
          {tr('KHInsider ist gerade nicht erreichbar.', 'KHInsider is currently unavailable.')}{' '}
          <button class="text" onClick={() => retry(rev + 1)}>
            {tr('Erneut versuchen', 'Retry')}
          </button>
        </div>
      )}
      {!list.length && result && !result.error && (
        <p>{tr('Keine Alben gefunden.', 'No albums found.')}</p>
      )}
      <AlbumResults key={q} list={list} />
    </section>
  )
}
function AlbumPage({ id }) {
  const [data, set] = useState(null),
    [error, fail] = useState(false),
    [loading, setLoading] = useState(true),
    [revision, retry] = useState(0)
  useEffect(() => {
    let stale = false
    fail(false)
    setLoading(true)
    getAlbum(id, revision > 0)
      .then((d) => {
        if (!stale) set(d)
      })
      .catch(() => {
        if (!stale) fail(true)
      })
      .finally(() => {
        if (!stale) setLoading(false)
      })
    return () => (stale = true)
  }, [id, revision])
  const a = data?.album || albums.get(id) || { id, name: id },
    tracks = data?.tracks || []
  return (
    <>
      <Back />
      <div class="detail">
        <Cover album={a} large />
        <div>
          <div class="eyebrow">Album</div>
          <h1>{a.name}</h1>
          <p>
            {[a.artist, a.year, tracks.length && tracks.length + tr(' Titel', ' tracks')]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <div class="row">
            <button disabled={!tracks.length} class="primary" onClick={() => start(tracks)}>
              <Play size={18} fill="currentColor" />
              {tr('Abspielen', 'Play')}
            </button>
            <Like a={a} />
            <Button
              icon={loading ? LoaderCircle : RefreshCw}
              extra={loading ? 'spin' : ''}
              size={19}
              label={tr('Album aktualisieren', 'Refresh album')}
              disabled={loading}
              action={() => retry(revision + 1)}
            />
            <a class="icon" title="KHInsider" href={albumURL(a)} target="_blank" rel="noreferrer">
              <ExternalLink size={20} />
            </a>
          </div>
        </div>
      </div>
      {error ? (
        <div class="notice">
          {tr('Album gerade nicht verfügbar.', 'Album currently unavailable.')}{' '}
          <button class="text" onClick={() => retry(revision + 1)}>
            {tr('Erneut versuchen', 'Retry')}
          </button>
        </div>
      ) : !tracks.length ? (
        <LoaderCircle class="spin" />
      ) : null}
      {data?.offline && (
        <div class="notice">
          {tr(
            'Aktualisierung fehlgeschlagen · Gespeicherte Titelliste',
            'Refresh failed · Saved track list',
          )}
        </div>
      )}
      <TrackList tracks={tracks} album />
      <Shelf
        title={
          data?.related.length
            ? tr('Ähnliche Alben', 'Related albums')
            : tr('Weitere Alben', 'More albums')
        }
        list={data?.related.length ? data.related : recommendations().filter((x) => x.id !== id)}
      />
    </>
  )
}
function Back() {
  return (
    <button class="back text" onClick={() => (history.state?.kh ? history.back() : go('home'))}>
      <ArrowLeft size={18} />
      {tr('Zurück', 'Back')}
    </button>
  )
}
function Collection({ route }) {
  const fav = route === 'favorites'
  const list = (fav ? favorites.value : recents.value).slice()
  if (fav && sort.value !== 'added')
    list.sort(
      (a, b) =>
        (sort.value === 'year'
          ? (Number(b.year) || 0) - (Number(a.year) || 0)
          : sort.value === 'catalog'
            ? (Number(b.catalog) || 0) - (Number(a.catalog) || 0)
            : 0) || a.name.localeCompare(b.name),
    )
  return (
    <>
      <div class="heading">
        <h2>{fav ? tr('Lieblinge', 'Favorites') : tr('Verlauf', 'History')}</h2>
        {fav ? (
          <div class="row">
            {sync.value && connected.value && (
              <Button icon={RefreshCw} label={tr('Aktualisieren', 'Refresh')} action={syncFavorites} />
            )}
            <select
              aria-label={tr('Sortieren', 'Sort')}
              value={sort.value}
              onChange={(e) => (sort.value = e.target.value)}
            >
              <option value="added">{tr('Zuletzt gemerkt', 'Recently saved')}</option>
              <option value="name">A–Z</option>
              <option value="year">{tr('Erscheinungsjahr', 'Release year')}</option>
              {sync.value && connected.value && (
                <option value="catalog">{tr('Neu auf KHInsider', 'New on KHInsider')}</option>
              )}
            </select>
          </div>
        ) : (
          !!list.length && (
            <button
              class="text"
              onClick={() => {
                if (confirm(tr('Verlauf löschen?', 'Clear history?'))) {
                  recents.value = []
                  heard.value = []
                }
              }}
            >
              {tr('Löschen', 'Clear')}
            </button>
          )
        )}
      </div>
      {list.length ? (
        <Grid list={list} />
      ) : (
        <div class="empty">
          <img src="/art/bg-napping.png" alt="" />
          <p>
            {fav
              ? tr('Tippe auf das Herz, um ein Album zu merken.', 'Tap the heart to save an album.')
              : tr('Hier findest du deine letzten 50 Alben.', 'Your last 50 albums will appear here.')}
          </p>
          <button class="secondary" onClick={() => go('home')}>
            {tr('Entdecken', 'Discover')}
          </button>
        </div>
      )}
      {fav && (!sync.value || !connected.value) && <Access />}
    </>
  )
}
function Feed({ route }) {
  const [data, set] = useState(),
    [rev, retry] = useState(0)
  useEffect(() => {
    let stale = false
    set(null)
    catalog(route)
      .then(({ items }) => {
        if (!stale) set(remember(items))
      })
      .catch(() => {
        if (!stale) set([])
      })
    return () => (stale = true)
  }, [route, rev])
  return (
    <>
      <Back />
      <div class="heading">
        <h2>{route === 'latest' ? tr('Neu hinzugefügt', 'New albums') : 'Top 100'}</h2>
        {route !== 'latest' && (
          <select value={route} onChange={(e) => go(e.target.value)}>
            <option value="charts">{tr('Letzte 6 Monate', 'Last 6 months')}</option>
            <option value="fresh">{tr('Neu hinzugefügt', 'Newly added')}</option>
          </select>
        )}
      </div>
      {!data ? (
        <LoaderCircle class="spin" />
      ) : !data.length ? (
        <div class="notice">
          {tr('KHInsider konnte die Liste nicht laden.', 'KHInsider could not load this list.')}{' '}
          <button class="text" onClick={() => retry(rev + 1)}>
            {tr('Erneut versuchen', 'Retry')}
          </button>
        </div>
      ) : (
        <AlbumResults key={route} list={data} ranked={route !== 'latest'} />
      )}
    </>
  )
}
function decodeId(id) {
  try {
    return decodeURIComponent(id)
  } catch {
    return id
  }
}
function App() {
  const route = page.value
  return (
    <>
      <Header />
      <main class="wrap">
        {route === 'search' ? (
          <SearchPage />
        ) : route.startsWith('album/') ? (
          <AlbumPage key={route} id={decodeId(route.slice(6))} />
        ) : ['favorites', 'history'].includes(route) ? (
          <Collection route={route} />
        ) : route === 'mix' ? (
          <>
            <Back />
            <div class="heading">
              <h2>{tr('Dein Mix', 'Your mix')}</h2>
              <button
                class="primary"
                onClick={() =>
                  start(
                    mix.value,
                    mix.value.find((t) => eligible(t, minimum.value)),
                  )
                }
              >
                <Play size={17} fill="currentColor" />
                {tr('Abspielen', 'Play')}
              </button>
            </div>
            <TrackList tracks={mix.value} />
          </>
        ) : ['charts', 'fresh', 'latest'].includes(route) ? (
          <Feed route={route} />
        ) : (
          <Home />
        )}
      </main>
      <Player />
      {panel.value ? (
        <Dialog />
      ) : (
        toast.value && (
          <div class="toast" role="status">
            {toast.value}
          </div>
        )
      )}
    </>
  )
}
window.addEventListener('keydown', (e) => {
  if (e.target.matches('input,select,textarea') || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === '/' && !panel.value) {
    e.preventDefault()
    document.querySelector('.search input').focus()
  }
  if (e.code === 'Space' && !e.target.matches('button')) {
    e.preventDefault()
    if (!e.repeat) toggle()
  }
})
render(<App />, document.querySelector('#app'))
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => cacheMessage('limit'))
  navigator.serviceWorker.addEventListener('controllerchange', () => cacheMessage('limit'))
}
