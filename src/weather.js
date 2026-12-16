import { signal, computed } from '@preact/signals'
import { currentDate } from './store'
import { conditions, daylight } from './conditions'

export const fresh = signal(null)
export const sky = computed(() => fresh.value?.sky || 'clear')
export const south = computed(() => fresh.value?.south)
export const scene = computed(() => daylight(currentDate.value, fresh.value))

let last = 0
let pending = false
let permission
async function refreshWeather() {
  if (document.hidden || pending || permission?.state === 'denied') return
  if (Date.now() - last < 3600000 || (last && permission?.state === 'prompt')) return
  last = Date.now()
  pending = true
  try {
    const { coords } = await new Promise((ok, fail) =>
      navigator.geolocation.getCurrentPosition(ok, fail, { maximumAge: 3600000, timeout: 14000 }),
    )
    if (permission?.state === 'denied') return
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.search = new URLSearchParams({
      latitude: coords.latitude.toFixed(1),
      longitude: coords.longitude.toFixed(1),
      current: 'weather_code,temperature_2m,wind_speed_10m,cloud_cover',
      daily: 'sunrise,sunset',
      timeformat: 'unixtime',
      forecast_days: '1',
      timezone: 'auto',
    })
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) })
    if (!response.ok) throw Error()
    const result = conditions(await response.json(), coords.latitude < 0, Date.now())
    if (!permission || permission.state === 'granted') fresh.value = result
  } catch {
    fresh.value = null
  } finally {
    pending = false
  }
}

async function startWeather() {
  if (!navigator.geolocation) return
  try {
    permission = await navigator.permissions.query({ name: 'geolocation' })
    permission.onchange = () => {
      if (permission.state !== 'granted') fresh.value = null
      else if (!pending) {
        last = 0
        refreshWeather()
      }
    }
  } catch {
    // Browsers without the Permissions API still prompt through geolocation.
  }
  refreshWeather()
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      currentDate.value = new Date()
      refreshWeather()
    }
  })
  setInterval(refreshWeather, 60000)
}
startWeather()
