// A distant low-frequency roll. Unlock audio only from the sound checkbox.
export function initThunder(toggle) {
  let audio, noise, source;
  toggle.disabled = !window.AudioContext;
  toggle.onchange = () => {
    if (!toggle.checked) {
      source?.stop();
      return;
    }
    audio ??= new AudioContext();
    audio.resume();
    if (noise) return;
    noise = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  };
  return () => {
    if (!audio || !toggle.checked) return;
    const start = audio.currentTime + 1.2 + Math.random() * 1.5;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, start);
    filter.frequency.exponentialRampToValueAtTime(65, start + 3);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.65, start + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.15, start + 0.65);
    gain.gain.linearRampToValueAtTime(0.35, start + 1.1);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 3.9);
    source = audio.createBufferSource();
    source.buffer = noise;
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start(start);
  };
}
