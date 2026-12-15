import { useRef, useState, useEffect } from 'preact/hooks'
import { Disc3, Heart, ChevronRight, ChevronLeft, AudioLines } from 'lucide-preact'
import { tr, openAlbum, liked, like, syncing } from './store'
import { current, playing, status, toggle, start, jump } from './player'
import { clock, key, coverSources } from './library'
export function Button({ icon: Icon, label, active, size = 21, extra = '', action, children, ...rest }) {
  return (
    <button
      type="button"
      class={'icon ' + extra + (active ? ' active' : '')}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={action}
      {...rest}
    >
      {Icon && <Icon size={size} />}
      {children}
    </button>
  )
}
export function Cover({ album, large = false }) {
  const ref = useRef()
  const [visible, show] = useState(false)
  const [failed, fail] = useState([])
  const remote = large && album.cover?.startsWith('https://')
  useEffect(() => {
    if (!remote) return
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
      rootMargin: '80px',
    })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [remote])
  const sources = coverSources(album, remote && visible).filter((src) => !failed.includes(src))
  const src = sources[0]
  return (
    <span ref={ref} class="cover">
      {src ? (
        <img
          loading="lazy"
          decoding="async"
          src={src}
          onError={() => fail((old) => [...old, src])}
          alt=""
        />
      ) : (
        <Disc3 size={36} />
      )}
    </span>
  )
}
export function Like({ a }) {
  const active = liked(a)
  return (
    <Button
      active={active}
      disabled={syncing.value}
      label={
        active
          ? tr('Aus Lieblingen entfernen', 'Remove from favorites')
          : tr('Album merken', 'Save album')
      }
      action={() => like(a)}
    >
      <Heart size={20} fill={active ? 'currentColor' : 'none'} />
    </Button>
  )
}
export function ArtCard({ a }) {
  return (
    <button class="album" onClick={() => openAlbum(a)}>
      <Cover album={a} large />
      <strong title={a.name}>{a.shortName || a.name}</strong>
      <small>{a.artist || a.year || 'KHInsider'}</small>
    </button>
  )
}
export function Shelf({ title, list, action, icon: Icon }) {
  const ref = useRef()
  function scroll(d) {
    const row = ref.current
    if (d === 1 && row.scrollWidth - row.scrollLeft <= row.clientWidth + 2)
      row.scrollTo({ left: 0, behavior: 'smooth' })
    else if (d === -1 && row.scrollLeft < 2) row.scrollTo({ left: row.scrollWidth, behavior: 'smooth' })
    else row.scrollBy({ left: d * (row.clientWidth * 0.8), behavior: 'smooth' })
  }
  return (
    <section>
      <div class="heading">
        <h2>
          {Icon && <Icon />}
          {title}
        </h2>
        {action ? (
          <button class="text" onClick={action}>
            {tr('Alle', 'All')} <ChevronRight size={17} />
          </button>
        ) : (
          list.length > 6 && (
            <div class="row arrows">
              {[-1, 1].map((d) => (
                <Button
                  label={d === 1 ? tr('Weiter', 'Next') : tr('Zurück', 'Back')}
                  icon={d === 1 ? ChevronRight : ChevronLeft}
                  size={18}
                  action={() => scroll(d)}
                />
              ))}
            </div>
          )
        )}
      </div>
      <div class="shelf" ref={ref}>
        {list.map((a) => (
          <ArtCard key={a.id} a={a} />
        ))}
      </div>
    </section>
  )
}
export function TrackList({ tracks, album = false, inQueue = false, source = tracks }) {
  const [limit, more] = useState(60)
  return (
    <div class="tracks">
      {tracks.slice(0, limit).map((t, i) => {
        const selected = key(t) === key(current.value) && status.value !== 'idle'
        return (
          <div key={key(t)} class={'track' + (selected ? ' current' : '')}>
            <button
              class="trackmain"
              onClick={() => (inQueue ? jump(t) : selected ? toggle() : start(source, t))}
            >
              <span class="number">
                {selected && playing.value ? <AudioLines size={19} /> : String(i + 1).padStart(2, '0')}
              </span>
              {!album && <Cover album={t.album} />}
              <span class="info">
                <strong>{t.name}</strong>
                {!album && <small>{t.album.artist || t.album.name}</small>}
              </span>
            </button>
            {!album && (
              <button class="albumlink" onClick={() => openAlbum(t.album)}>
                {t.album.name}
              </button>
            )}
            <span class="length">{t.seconds ? clock(t.seconds) : '–'}</span>
            {!album && <Like a={t.album} />}
          </div>
        )
      })}
      {limit < tracks.length && (
        <button class="secondary" onClick={() => more(limit + 80)}>
          {tr('Mehr laden', 'Show more')}
        </button>
      )}
    </div>
  )
}
