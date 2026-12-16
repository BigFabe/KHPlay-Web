export function conditions({ current, daily }, south, at) {
  const { weather_code: code, temperature_2m: temp, wind_speed_10m: wind, cloud_cover: clouds } = current
  if (![temp, code, wind, clouds].every(Number.isFinite)) throw Error('Incomplete weather')
  let sky
  if ([95, 96, 99].includes(code)) sky = 'storm'
  else if ([71, 73, 75, 77, 85, 86].includes(code)) sky = 'snow'
  else if ([45, 48].includes(code)) sky = 'fog'
  else if (code >= 51 && code <= 82) sky = 'rain'
  else if (wind >= 30) sky = 'wind'
  else sky = code >= 2 || clouds > 25 ? 'clouds' : 'clear'
  return {
    at,
    sky,
    temp: Math.round(temp),
    wind: Math.round(wind),
    south,
    rise: daily.sunrise[0] * 1000,
    set: daily.sunset[0] * 1000,
  }
}

export function daylight(date, report) {
  const now = date.getTime()
  let { rise, set } = report || {}
  if (!(set > rise && [rise, set].every((t) => new Date(t).toDateString() === date.toDateString()))) {
    const season = (Math.floor(((date.getMonth() + 1) % 12) / 3) + (report?.south ? 2 : 0)) % 4
    const hour = [8, 7, 5, 7][season]
    rise = new Date(now).setHours(hour, 0, 0, 0)
    set = new Date(now).setHours(25 - hour, 0, 0, 0)
  }
  const twilight = Math.min(3600000, (set - rise) / 4)
  if (now < rise - 35 * 60000 || now >= set + 35 * 60000) return 'night'
  if (now < rise + twilight) return 'dawn'
  if (now >= set - twilight) return 'dusk'
  return 'day'
}
