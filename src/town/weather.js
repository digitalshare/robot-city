// Times are outdoor simulation seconds. Rain changes faster than the road surface.
const forecast = ['clear', 'mist', 'rain', 'storm', 'rain', 'clear'];
const profiles = {
  clear: [0, 0, 0],
  mist: [0, 1, 0],
  rain: [0.62, 0.24, 0],
  storm: [1, 0.58, 1],
};
export function createWeather() {
  return {
    mode: 'clear',
    condition: 'clear',
    elapsed: 0,
    rain: 0,
    fog: 0,
    storm: 0,
    wet: 0,
    light: 0,
    flash: 0,
    strike: 0,
    nextStrike: 5,
  };
}
export const weatherState = createWeather();
export function updateWeather(w, mode, dt, night) {
  if (mode !== w.mode) {
    w.mode = mode;
    w.elapsed = 0;
  }
  w.elapsed += dt;
  const condition = mode === 'auto' ? forecast[Math.floor(w.elapsed / 45) % forecast.length] : mode;
  const [rain, fog, storm] = profiles[condition];
  const mix = 1 - Math.exp(-dt * (mode === 'auto' ? 0.38 : 2.5));
  w.rain += (rain - w.rain) * mix;
  w.fog += (fog - w.fog) * mix;
  w.storm += (storm - w.storm) * mix;
  const target = Math.min(1, w.rain * 1.32);
  w.wet += (target - w.wet) * (1 - Math.exp(-dt / (target > w.wet ? 3 : 18)));
  w.light = Math.max(night, w.fog * 0.9, w.rain);
  if (condition !== 'storm') {
    w.flash = 0;
    w.nextStrike = 5;
  } else {
    w.nextStrike -= dt;
    w.flash *= Math.exp(-dt * 5);
    if (w.nextStrike <= 0) {
      w.strike++;
      w.flash = 1;
      w.nextStrike = 10 + ((w.strike * 7) % 9);
    }
  }
  w.condition = condition;
  return w;
}
export function roadConditions(w) {
  return { grip: 1 - 0.4 * w.wet, speed: 1 - 0.24 * w.wet - 0.15 * w.fog };
}
