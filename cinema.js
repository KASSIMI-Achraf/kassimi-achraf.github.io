// Projected dust is generated once. Only transforms and opacity change per frame.
const hero = document.querySelector('.hero');
const reel = document.querySelector('#reel');
for (const field of document.querySelectorAll('.dust')) {
  for (let n = 0; n < 45; n++) {
    const speck = document.createElement('i');
    speck.style.cssText = `left:${Math.random()*100}%;top:${Math.random()*110}%;
      animation-delay:-${Math.random()*14}s;animation-duration:${6+Math.random()*8}s`;
    field.append(speck);
  }
}

// Tilt the print and track the light independently of the cursor.
hero.addEventListener('pointermove', event => {
  if (paused || event.pointerType !== 'mouse') return;
  const bounds = hero.getBoundingClientRect();
  hero.style.setProperty('--x', event.clientX / bounds.width - .5);
  hero.style.setProperty('--y', (event.clientY - bounds.top) / bounds.height - .5);
});
hero.addEventListener('pointerleave', () => {
  hero.style.removeProperty('--x');
  hero.style.removeProperty('--y');
});
const prints = hero.querySelector('.portraits');
let touch;
prints.addEventListener('touchstart', e => { touch = e.touches[0]; }, {passive:true});
prints.addEventListener('touchend', e => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.clientX;
  const dy = e.changedTouches[0].clientY - touch.clientY;
  if (Math.abs(dx) > Math.max(45, Math.abs(dy))) changeStill(dx < 0 ? 1 : -1);
  touch = null;
});

const arrival = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    arrival.unobserve(entry.target);
    if (!paused) entry.target.classList.add('arriving');
  }
}, {threshold: .08});
document.querySelectorAll('.job,.poem-link,blockquote')
  .forEach(el => arrival.observe(el));

// Run the camera from the viewport, without trapping wheel or touch gestures.
const scenes = [...document.querySelectorAll('.hero,.panorama,#poemes,#about,footer,.card,.strip a')];
const unit = n => Math.max(0, Math.min(1, n));
let pendingFrame = false;
function projectScenes() {
  pendingFrame = false;
  if (paused) return;
  const height = innerHeight;
  const bounds = scenes.map(scene => scene.getBoundingClientRect());
  scenes.forEach((scene, i) => {
    const {top, bottom, height: size} = bounds[i];
    if (!size || top > height + 60 || bottom < -60) return;
    const travel = scene.matches('.panorama,#poemes,#about')
      ? height * .69
      : Math.min(height * .53, size * .88);
    const t = unit((height - top - 24) / travel);
    const leave = unit((height * .65 - bottom) / Math.min(size, height * .65));
    // Smooth both ends so the title rests still while it is being read.
    scene.style.setProperty('--enter', (1 - t*t*(3 - 2*t)).toFixed(4));
    scene.style.setProperty('--leave', leave.toFixed(4));
  });
}
function cueScenes() {
  if (pendingFrame || paused) return;
  pendingFrame = true;
  requestAnimationFrame(projectScenes);
}
window.addEventListener('scroll', cueScenes, {passive:true});
window.addEventListener('resize', cueScenes);
window.addEventListener('pageshow', cueScenes);
motion.addEventListener('click', cueScenes);
reduced.addEventListener('change', cueScenes);
new ResizeObserver(cueScenes).observe(document.body);
projectScenes();

// All shots share a single timeline so seeking, pausing and stepping stay in sync.
const launch = document.querySelector('.screening');
const shots = [...reel.querySelectorAll('.shot')];
const scrub = reel.querySelector('input');
const playButton = reel.querySelector('.playing');
const readout = reel.querySelector('.transport span');
const duration = Number(scrub.max);
const cut = duration / shots.length;
let position = 0;
let lastTick;
let animation;
let playing = false;
let current = -1;

function paintFilm(seconds) {
  position = Math.max(0, Math.min(seconds, duration));
  const index = Math.min(Math.floor(position / cut), shots.length - 1);
  if (index !== current) {
    shots.forEach((shot, i) => { shot.hidden = i !== index; });
    current = index;
  }
  const frame = (position - current * cut) / cut;
  const shot = shots[current];
  shot.style.setProperty('--progress', frame);
  shot.style.setProperty('--light', Math.min(1, frame * 12, index === shots.length - 1 ? 1 : (1 - frame) * 12));
  scrub.value = position;
  readout.textContent = '00:' + twoDigits(Math.floor(position));
}
function tick(now) {
  paintFilm(position + Math.max(0, now - lastTick) / 1000);
  lastTick = now;
  if (position >= duration) setPlayback(false);
  else animation = requestAnimationFrame(tick);
}
function setPlayback(run) {
  cancelAnimationFrame(animation);
  playing = run;
  reel.classList.toggle('running', playing);
  playButton.textContent = playing ? 'Ⅱ' : '▶';
  playButton.setAttribute('aria-label', playing ? 'Pause reel' : 'Play reel');
  if (playing) {
    if (position >= duration) paintFilm(0);
    lastTick = performance.now();
    animation = requestAnimationFrame(tick);
  }
}
launch.hidden = false;
launch.addEventListener('click', () => {
  paintFilm(0);
  reel.showModal();
  setPlayback(true);
});
reel.addEventListener('close', () => setPlayback(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && reel.open) setPlayback(false);
});
playButton.addEventListener('click', () => setPlayback(!playing));
reel.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.repeat) return;
  event.preventDefault();
  setPlayback(!playing);
});
scrub.addEventListener('input', () => {
  paintFilm(Number(scrub.value));
  lastTick = performance.now();
});
scrub.addEventListener('keydown', e => e.stopPropagation());
setupDialog(reel, step => {
  const index = (current + step + shots.length) % shots.length;
  paintFilm(index * cut + .45);
  lastTick = performance.now();
});
