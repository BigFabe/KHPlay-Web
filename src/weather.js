import { signal, effect, computed } from '@preact/signals'
import { saved, weather, currentDate, tr } from './store'

export const report = saved('report', null),
  fetching = signal(false),
  unavailable = signal(false)
const fresh = computed(() =>
  report.value && currentDate.value.getTime() - report.value.at < 3 * 3600000 ? report.value : null,
)
export const sky = computed(() =>
  weather.value === 'local' ? fresh.value?.sky || 'clear' : weather.value,
)
export const south = computed(() => weather.value === 'local' && fresh.value?.south)
export function summary() {
  const data = fresh.value
  if (fetching.value) return tr('Wetter wird geladen …', 'Loading weather …')
  if (unavailable.value)
    return tr(
      'Wetter nicht erreichbar. Prüfe die Standortfreigabe.',
      'Weather unavailable. Check location permission.',
    )
  if (!data) return tr('Noch keine Wetterdaten.', 'No weather data yet.')
  const names = {
    clear: tr('Klar', 'Clear'),
    clouds: tr('Bewölkt', 'Cloudy'),
    fog: tr('Nebel', 'Fog'),
    rain: tr('Regen', 'Rain'),
    snow: tr('Schnee', 'Snow'),
  }
  return [
    data.temp + ' °C',
    names[data.sky],
    new Date(data.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  ].join(' · ')
}
let last = 0
export async function refreshWeather() {
  if (fetching.value) return
  last = Date.now()
  fetching.value = true
  unavailable.value = false
  try {
    const { coords } = await new Promise((ok, fail) =>
      navigator.geolocation.getCurrentPosition(ok, fail, { maximumAge: 3600000, timeout: 14000 }),
    )
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.search = new URLSearchParams({
      latitude: coords.latitude.toFixed(1),
      longitude: coords.longitude.toFixed(1),
      current: 'weather_code,temperature_2m',
    })
    const response = await fetch(url, { signal: AbortSignal.timeout(12000) })
    const {
      current: { weather_code: code, temperature_2m: temp },
    } = await response.json()
    const sky =
      code < 2
        ? 'clear'
        : code <= 3
          ? 'clouds'
          : code <= 48
            ? 'fog'
            : (code >= 71 && code <= 77) || code === 85 || code === 86
              ? 'snow'
              : 'rain'
    if (weather.value === 'local')
      report.value = { at: Date.now(), temp: Math.round(temp), sky, south: coords.latitude < 0 }
  } catch {
    unavailable.value = true
  } finally {
    fetching.value = false
  }
}
effect(() => {
  if (
    weather.value === 'local' &&
    currentDate.value.getTime() - Math.max(last, report.value?.at || 0) > 3600000 &&
    !document.hidden
  )
    refreshWeather()
})
