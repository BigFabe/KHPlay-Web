import test from 'node:test'
import assert from 'node:assert/strict'
import { conditions, daylight } from '../src/conditions.js'

function sample(code, wind = 0, clouds = 0) {
  return conditions(
    {
      latitude: 52.5,
      longitude: 13.4,
      current: { weather_code: code, temperature_2m: 8.6, wind_speed_10m: wind, cloud_cover: clouds },
      daily: { sunrise: [1000], sunset: [2000] },
    },
    false,
    123,
  )
}

test('Precipitation and fog take priority over wind and clouds', () => {
  for (const [code, sky] of [
    [95, 'storm'],
    [99, 'storm'],
    [86, 'snow'],
    [73, 'snow'],
    [45, 'fog'],
    [61, 'rain'],
    [82, 'rain'],
    [0, 'wind'],
  ])
    assert.equal(sample(code, 35, 100).sky, sky)
  assert.equal(sample(0, 0, 40).sky, 'clouds')
  assert.equal(sample(2).sky, 'clouds')
})
test('Keep daylight times and weather without coordinates', () => {
  assert.deepEqual(sample(0), {
    at: 123,
    temp: 9,
    sky: 'clear',
    south: false,
    wind: 0,
    rise: 1000000,
    set: 2000000,
  })
  assert.throws(() => sample(null))
})
test('Automatic daylight uses local sunrise and sunset, falling back by hemisphere', () => {
  const time = (h, m = 0) => new Date(2026, 11, 16, h, m)
  const report = { rise: +time(6), set: +time(19) }
  for (const [h, phase] of [
    [4, 'night'],
    [6, 'dawn'],
    [12, 'day'],
    [18, 'dusk'],
    [20, 'night'],
  ])
    assert.equal(daylight(time(h), report), phase)
  assert.equal(daylight(time(6)), 'night')
  assert.equal(daylight(time(6), { south: true }), 'day')
  assert.equal(daylight(time(6), { rise: 1, set: 2 }), 'night')
})
