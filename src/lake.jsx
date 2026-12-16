import { useEffect, useRef } from 'preact/hooks'
import { season, motion, currentDate, tr } from './store'

import { scene, sky as weather, south, fresh } from './weather'
function image(name) {
  const img = new Image()
  img.src = '/art/' + name + '.png'
  return img.decode().then(() => img)
}
async function layers(phase, ground) {
  const names = [
    'bg-' + phase + '_sky',
    'bg-' + phase + '_clouds',
    'bg-' + phase + '_peaks',
    'bg-' + phase + ground,
    phase,
    'bg-' + (phase === 'night' ? 'moon' : 'sun'),
    'bg-mist',
    'bg-aurora',
  ]
  return Promise.all([...names.map(image), fetch('/art/' + phase + '.json').then((r) => r.json())])
}
function shore(peaks, land, w, h, night) {
  const bitmap = new OffscreenCanvas(w, h)
  const ctx = bitmap.getContext('2d')
  ctx.imageSmoothingEnabled = false
  for (let x = 0; x < w; x += 288) {
    ctx.save()
    if (x % 576) {
      ctx.translate(2 * x + 288, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(peaks, x, 0)
    ctx.restore()
  }
  ctx.fillStyle = '#271930'
  ctx.fillRect(0, 118, w, h)
  if (w <= 315) {
    ctx.drawImage(land, 0, 0)
    ctx.drawImage(land, 223, 0, 65, 176, w - 65, 0, 65, 176)
    return bitmap
  }
  // Sample small strips of lake at their native pixel size for the wider panorama.
  for (let y = 118; y < h; y++) {
    const sourceY = y > 150 ? 144 + (y % 7) : y
    for (let x = 218; x < w; x += 12) {
      const offset = 171 + Math.floor((1 + Math.sin(y * 7 + x * 3)) * 5)
      ctx.drawImage(land, offset, sourceY, 12, 1, x, y, 12, 1)
    }
  }
  ctx.drawImage(land, 0, 0, 220, 176, 0, 0, 220, 176)
  const start = Math.min(293, w - 60)
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i ? '#24192f' : '#392343'
    for (let x = 207; x < w + 10; x++) {
      const slope = Math.min(1, Math.max(0, (x - start + 32) / 160))
      const y = Math.round(162 - 45 * slope + Math.sin(x * 0.11) * 2 + i * 9)
      ctx.fillRect(x, y, 1, 176 - y)
      if (x % 13 === i * 5 && x > start - 24) {
        const height = Math.round(
          (5 + Math.sin(x * 13) * 6 + (24 + Math.cos(x * 7) * 9) * slope) * (i ? 1.55 : 1),
        )
        for (let k = 0; k < height; k++) {
          const r = Math.floor(k * 0.21 * (1 - (k % 7) / 18))
          ctx.fillRect(x - r, y - height + k, 2 * r + 1, 1)
        }
      }
    }
  }
  if (night) {
    // The owl's branch ends at (280, 119). The panorama crops away its original tree.
    ctx.fillStyle = '#17152e'
    ctx.fillRect(279, 97, 5, h - 97)
    for (let y = 0; y < 57; y++) {
      const r = Math.floor(y * 0.23 + (y % 12) * 0.36)
      const x = 281 + Math.round(Math.sin(y * 0.68))
      ctx.fillRect(x - r, 91 + y, r * 2 + 1, 1)
      if (y % 12 === 11) ctx.fillRect(x - r - 2, 91 + y, 2 * r + 5, 1)
    }
  }
  return bitmap
}

// Keep the source pixel grid. Extend the far shore to the left on wide screens.
function frame(ctx, assets, phase, climate, sky, tick) {
  const [skyline, clouds, peaks, land, sheet, sun, mist, lights, { sprites, frames }] = assets
  const w = ctx.canvas.width,
    h = ctx.canvas.height,
    night = phase === 'night'
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#271930'
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w, 0)
  ctx.scale(-1, 1)
  const draw = (img, x = 0, y = 0, opacity = 1) => {
    ctx.globalAlpha = opacity
    ctx.drawImage(img, x, y)
    ctx.globalAlpha = 1
  }
  const cloudy = sky !== 'clear' && sky !== 'wind'
  const windy = sky === 'wind' || sky === 'storm'
  const cold = climate === 'winter' || sky === 'snow' || fresh.value?.temp <= 3
  for (let x = 0; x < w; x += 288) {
    draw(skyline, x)
    if (night && !cloudy) {
      ctx.globalCompositeOperation = 'screen'
      draw(lights, x, 0, 0.7 + Math.sin(tick / 30) * 0.15)
      ctx.globalCompositeOperation = 'source-over'
    }
  }
  const offset = Math.max(0, Math.min(20, Math.round((w - 320) / 8)))
  draw(sun, 157 + offset, night ? 13 : 26, cloudy ? 0.46 : 1)
  const drift = windy ? (tick * 2) % 576 : Math.round(25 * Math.sin(tick / 210))
  for (let x = drift - 288; x < w; x += 288) {
    ctx.save()
    if ((x - drift) % 576) {
      ctx.translate(2 * x + 288, 0)
      ctx.scale(-1, 1)
    }
    draw(clouds, x, 0, night ? 0.35 : 0.83)
    ctx.restore()
  }
  // The stationary shore is composed once, even while the sky and sprites move.
  if (assets.shore?.width !== w) assets.shore = shore(peaks, land, w, h, night)
  draw(assets.shore)
  const frame = frames[tick % frames.length]
  for (let i = 0; i < frame.length; i += 3) {
    const [x, y, b, d, group] = sprites[frame[i]]
    if (
      (group === 'inside' && phase !== 'dusk') ||
      (group === 'coat' && !cold) ||
      (group === 'fishing' && climate !== 'summer') ||
      (group === 'boat' && climate === 'summer') ||
      (['boat', 'fishing', 'fair', 'stars'].includes(group) && (cloudy || windy))
    )
      continue
    // Both blinking frames include the perch. Follow the translated shore on narrow screens.
    const owl = night && (frame[i] === 27 || frame[i] === 134)
    const narrowPerch = owl && w <= 315
    const left = frame[i + 1] + (narrowPerch ? w - 292 : 0)
    const top = frame[i + 2] - (narrowPerch ? 34 : 0)
    ctx.drawImage(sheet, x, y, b, d, left, top, b, d)
  }
  if (phase === 'dusk' && w > 340) {
    for (const [x, y, size] of [
      [292, 40, 12],
      [344, 74, 8],
      [280, 92, 6],
      [373, 29, 6],
      [465, 36, 9],
    ]) {
      const offset = Math.round(2 * Math.sin(tick / 14 + x))
      ctx.drawImage(sheet, 90, 127, 13, 15, x, y + offset, size, size + 2)
    }
  }
  if (sky === 'fog' || sky === 'clouds')
    for (let x = -(tick % 288); x < w; x += 288) draw(mist, x, sky === 'fog' ? 95 : 36, 0.85)
  if (cloudy) {
    ctx.fillStyle = '#504c7990'
    ctx.fillRect(0, 0, w, h)
    if (sky === 'rain' || sky === 'snow' || sky === 'storm') {
      const rain = sky !== 'snow'
      ctx.fillStyle = '#f9ebffb8'
      for (let j = 0; j < w / (windy ? 1 : 2); j++)
        ctx.fillRect(
          (j * 151 + Math.floor(tick * (windy ? 3 : rain ? 1 : 0.25))) % w,
          (j * j * 17 + tick * (rain ? 6 : 1)) % h,
          1,
          windy ? 6 : rain ? 4 : 1,
        )
    }
  }
  if (sky === 'wind') {
    ctx.fillStyle = '#ffeed888'
    for (let i = 0; i < w / 20; i++) {
      const x = (i * 67 + tick * (3 + (i % 3))) % w
      const y = 25 + ((i * 29) % 110) + Math.round(Math.sin(tick / 5 + i) * 3)
      ctx.fillRect(x, y, 5 + (i % 9), 1)
    }
  }
  if (sky === 'storm') {
    ctx.fillStyle = '#221d4550'
    ctx.fillRect(0, 0, w, h)
    // A soft glow in the clouds, without rapid flashes.
    const glow = Math.max(0, 1 - Math.abs((tick % 87) - 43) / 5)
    ctx.globalAlpha = glow * 0.23
    ctx.fillStyle = '#e3d4ff'
    ctx.fillRect(0, 0, w, 70)
  }
  ctx.restore()
}
export function Lake() {
  const ref = useRef(),
    phase = scene.value,
    sky = weather.value,
    animate = motion.value
  const climate =
    season.value === 'auto'
      ? ['winter', 'spring', 'summer', 'autumn'][
          (Math.floor(((currentDate.value.getMonth() + 1) % 12) / 3) + (south.value ? 2 : 0)) % 4
        ]
      : season.value
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas.getContext('2d', { alpha: false })
    let gone = false,
      assets,
      tick = 0,
      timer,
      visible = false
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    function paint() {
      if (assets) frame(ctx, assets, phase, climate, sky, tick)
    }
    function run() {
      clearInterval(timer)
      paint()
      if (assets && visible && animate && !document.hidden && !reduce.matches)
        timer = setInterval(() => {
          tick++
          paint()
        }, 140)
    }
    const size = new ResizeObserver(() => {
      if (!canvas.clientHeight) return
      canvas.width = Math.max(
        256,
        Math.round((canvas.clientWidth * canvas.height) / canvas.clientHeight),
      )
      paint()
    })
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      run()
    })
    size.observe(canvas)
    observer.observe(canvas)
    document.addEventListener('visibilitychange', run)
    reduce.addEventListener('change', run)
    layers(phase, sky === 'snow' ? '_snow' : climate === 'summer' ? '' : '_' + climate)
      .then((data) => {
        if (!gone) {
          assets = data
          run()
        }
      })
      .catch(() => {})
    return () => {
      gone = true
      clearInterval(timer)
      size.disconnect()
      observer.disconnect()
      document.removeEventListener('visibilitychange', run)
      reduce.removeEventListener('change', run)
    }
  }, [phase, climate, sky, animate])
  return (
    <canvas
      ref={ref}
      height="165"
      role="img"
      aria-label={tr(
        'Pixel-See mit Katze, Berghütte und Steg',
        'Pixel lake with a cat, cabin and jetty',
      )}
    />
  )
}
