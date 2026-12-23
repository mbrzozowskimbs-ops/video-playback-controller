/* Shared only within the extension's isolated content-script environment. */
(() => {
  'use strict';
  function pickVideo(videos) {
    let best = null;
    let bestArea = 0;
    for (const video of videos) {
      if (video.readyState < 1) continue;
      const { width, height } = video.getBoundingClientRect();
      if (width * height > bestArea) {
        best = video;
        bestArea = width * height;
      }
    }
    return best;
  }

  function seek(video, seconds) {
    if (!Number.isFinite(seconds) || seconds === 0 || Math.abs(seconds) > 900) {
      throw new Error('Nieprawidłowy skok. Wybierz od 1 do 900 sekund.');
    }
    if (!video.seekable.length || !Number.isFinite(video.currentTime)) {
      throw new Error('Materiał nie jest jeszcze dostępny do przewijania.');
    }
    const ranges = Array.from({ length: video.seekable.length }, (_, i) => [
      Math.max(0, video.seekable.start(i)), video.seekable.end(i),
    ]).filter(([start, end]) => Number.isFinite(start) && end >= start);
    if (!ranges.length) throw new Error('Materiał nie jest jeszcze dostępny do przewijania.');
    let target = Math.max(ranges[0][0], Math.min(
      video.currentTime + seconds, ranges[ranges.length - 1][1],
    ));
    // PLAY NOW may use Infinity or Number.MAX_VALUE for a continuing stream.
    if (Number.isFinite(video.duration)) target = Math.min(target, video.duration);
    if (!ranges.some(([start, end]) => target >= start && target <= end)) {
      const boundary = seconds > 0
        ? ranges.find(([start]) => start > target)?.[0]
        : ranges.slice().reverse().find(([, end]) => end < target)?.[1];
      if (boundary !== undefined) target = boundary;
    }
    const before = video.currentTime;
    video.currentTime = target;
    return video.currentTime - before;
  }

  const SPEEDS = Object.freeze([1, 1.25, 1.5, 2]);

  // The player may use a rate outside SPEEDS, so this looks for the nearest one in the given direction.
  function nextSpeed(rate, step, wrap = false) {
    const next = step > 0 ? SPEEDS.find(s => s > rate) : SPEEDS.findLast(s => s < rate);
    if (next !== undefined) return next;
    return (step > 0) === wrap ? SPEEDS[0] : SPEEDS[SPEEDS.length - 1];
  }

  function setSpeed(video, rate) {
    if (!SPEEDS.includes(rate)) throw new Error('Nieprawidłowa prędkość. Wybierz 1×, 1,25×, 1,5× albo 2×.');
    video.playbackRate = rate;
    return video.playbackRate;
  }

  const formatSpeed = rate => `${String(Number(rate.toFixed(2))).replace('.', ',')}×`;

  const api = Object.freeze({ pickVideo, seek, nextSpeed, setSpeed, formatSpeed });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.PlayNowControls = api;
})();
