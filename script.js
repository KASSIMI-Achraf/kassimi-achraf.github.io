const menu = document.querySelector('.menu');
const nav = document.querySelector('#navigation');

function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}

menu.addEventListener('click', event => {
  setMenu(!nav.classList.contains('open'));
  if (nav.classList.contains('open') && event.detail === 0) nav.querySelector('a').focus();
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.masthead')) setMenu(false);
});

// Build the index from the case studies so titles and project counts stay in sync.
const toggle = document.querySelector('.switch');
const archive = document.querySelector('#archive');
const featured = document.querySelector('#featured');
const library = document.querySelector('.library');
const articles = new Map([...library.children].map(item => [item.id, item]));
const projects = [...library.querySelectorAll('.study')];
const poems = [...library.querySelectorAll('.poem')];

projects.forEach((study, i) => {
  const link = document.createElement('a');
  link.href = '#' + study.id;
  link.innerHTML = '<span class="label"></span><h3></h3><span class="label"></span>' +
    '<svg class="icon" aria-hidden="true"><use href="#up-right"/></svg>';
  link.children[0].textContent = String(i + 1).padStart(2, '0');
  link.children[1].textContent = study.querySelector('h2').textContent;
  link.children[2].textContent = study.querySelector('.label span').textContent;
  archive.append(link);
});

function showIndex(all) {
  archive.hidden = !all;
  featured.hidden = all;
  document.querySelector('#work-title span').textContent = all ? 'All projects' : 'Selected work';
  toggle.querySelector('span').textContent = all ? 'Selected work' : 'All projects (' + archive.children.length + ')';
  toggle.querySelector('use').setAttribute('href', all ? '#tiles' : '#list');
  toggle.setAttribute('aria-pressed', String(all));
}

showIndex(false);
toggle.hidden = false;
toggle.addEventListener('click', () => showIndex(archive.hidden));

// Each prompt condition was run 15 times. Counts are from the MASER results table.
const metrics = document.querySelectorAll('.metrics button');
function showMetric(metric) {
  metrics.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.metric === metric)));
  document.querySelectorAll('.bars div').forEach(row => {
    const value = Math.round(Number(row.dataset[metric]) * 1000 / 15) / 10 + '%';
    row.style.setProperty('--value', value);
    row.querySelector('b').textContent = value;
  });
}
metrics.forEach(button => button.addEventListener('click', () => showMetric(button.dataset.metric)));
showMetric('collapse');

// Keep case studies and poems linkable, including on a fresh page load.
const reader = document.querySelector('#reader');
const viewer = document.querySelector('#viewer');
library.hidden = true;
let currentArticle;
let collection;

function syncReader() {
  const next = articles.get(location.hash.slice(1));
  if (next === currentArticle) return;
  if (currentArticle) library.append(currentArticle);
  currentArticle = next;
  if (!next) {
    reader.close();
    return;
  }

  const heading = next.querySelector('h2');
  heading.id = next.id + '-title';
  collection = next.matches('.poem') ? poems : projects;
  const kind = collection === poems ? 'Poem' : 'Project';
  reader.querySelector('.reader-controls span').textContent =
    kind + ' ' + (collection.indexOf(next) + 1) + ' / ' + collection.length;
  reader.setAttribute('aria-labelledby', heading.id);
  reader.append(next);
  if (!reader.open) reader.showModal();
  reader.scrollTop = 0;
}

function turnPage(step) {
  const index = (collection.indexOf(currentArticle) + step + collection.length) % collection.length;
  history.replaceState(history.state, '', '#' + collection[index].id);
  syncReader();
}

document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (articles.has(link.hash.slice(1))) {
    event.preventDefault();
    history.pushState({ fromPortfolio: true }, '', link.hash);
    syncReader();
  }
});
window.addEventListener('hashchange', syncReader);
reader.addEventListener('close', () => {
  if (!currentArticle) return; // Already closed by browser navigation.
  if (history.state?.fromPortfolio) {
    history.back();
  } else {
    const section = currentArticle.matches('.poem') ? '#poemes' : '#projects';
    history.replaceState(null, '', section);
    syncReader();
    document.querySelector(section).scrollIntoView();
  }
});
syncReader();

function setupDialog(dialog, changePage) {
  dialog.querySelector('.dismiss').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.querySelector('.next').addEventListener('click', () => changePage(1));
  dialog.querySelector('.prev').addEventListener('click', () => changePage(-1));
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft') changePage(-1);
    if (event.key === 'ArrowRight') changePage(1);
  });
}

const frames = [...document.querySelectorAll('.strip a')];
let frameIndex = 0;

function showPhoto(index) {
  frameIndex = (index + frames.length) % frames.length;
  const frame = frames[frameIndex];
  const photo = viewer.querySelector('img');
  photo.src = frame.href;
  photo.alt = frame.querySelector('img').alt;
  viewer.querySelector('.label').textContent =
    (frameIndex + 1) + ' / ' + frames.length + ' — ' + frame.dataset.title;
}
frames.forEach((frame, index) => {
  frame.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showPhoto(index);
    viewer.showModal();
  });
});
setupDialog(reader, turnPage);
setupDialog(viewer, step => showPhoto(frameIndex + step));

let startX;
viewer.addEventListener('touchstart', event => { startX = event.touches[0].clientX; });
viewer.addEventListener('touchend', event => {
  const offset = event.changedTouches[0].clientX - startX;
  if (Math.abs(offset) > 50) showPhoto(frameIndex + (offset < 0 ? 1 : -1));
});

// Film leader, controls and moving credits
const leader = document.querySelector('.leader');
const replay = document.querySelector('.replay');
const motion = document.querySelector('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const tape = document.querySelector('.tape');
tape.after(tape.cloneNode(true));
document.querySelector('.ticker').hidden = false;

let paused = reduced.matches;
let started = performance.now();
let elapsed = 0;
let timer;
const clock = document.querySelector('.timecode span');
const twoDigits = value => String(value).padStart(2, '0');
let onScreen = true;

function setPaused(value) {
  paused = value;
  document.body.classList.toggle('paused', value);
  motion.title = value ? 'Resume motion' : 'Pause motion';
  motion.setAttribute('aria-label', motion.title);
  motion.querySelector('path').setAttribute('d', value ? 'M3 2l11 6-11 6Z' : 'M3 2h3v12H3ZM10 2h3v12h-3Z');
  syncTimecode();
}
function syncTimecode() {
  clearInterval(timer);
  if (paused || !onScreen || document.hidden) return;
  started = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    elapsed += now - started;
    started = now;
    const frames = Math.floor(elapsed * .024);
    clock.textContent = [Math.floor(frames / 86400), Math.floor(frames / 1440) % 60,
      Math.floor(frames / 24) % 60, frames % 24].map(twoDigits).join(':');
  }, 1000 / 24);
}
setPaused(paused);
document.addEventListener('visibilitychange', syncTimecode);
new IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  syncTimecode();
}).observe(clock);
motion.addEventListener('click', () => setPaused(!paused));
reduced.addEventListener('change', event => setPaused(event.matches));

let countdown;
function endLeader() {
  clearInterval(countdown);
  const returnFocus = leader.contains(document.activeElement);
  leader.hidden = true;
  if (returnFocus) replay.focus({preventScroll:true});
}
function playLeader() {
  let count = 3;
  const digit = leader.querySelector('.countdown span');
  digit.textContent = count;
  clearInterval(countdown);
  leader.hidden = false;
  countdown = setInterval(() => {
    if (count > 1) digit.textContent = --count;
    else clearInterval(countdown);
  }, 550);
}

leader.addEventListener('animationend', e => {
  if (e.target === leader) endLeader();
});
leader.addEventListener('click', endLeader);
document.addEventListener('keydown', () => {
  if (!leader.hidden) endLeader();
});
replay.hidden = false;
replay.addEventListener('click', playLeader);
if (!location.hash && !paused) {
  try {
    if (!sessionStorage.getItem('leaderSeen')) {
      sessionStorage.setItem('leaderSeen', 'true');
      playLeader();
    }
  } catch { /* Local files may have no session storage. Replay remains available. */ }
}

// The portrait is frame one, followed by all six original photographs.
const picker = document.querySelector('.frame-picker');
const polaroid = document.querySelector('.polaroid');
const photo = polaroid.querySelector('img');
const caption = polaroid.querySelector('figcaption');
const stills = [
  {src: photo.src, alt: photo.alt, title: caption.textContent},
  ...frames.map(frame => ({src: frame.href, alt: frame.querySelector('img').alt, title: frame.dataset.title}))
];
let stillIndex = 0;
function changeStill(direction) {
  stillIndex = (stillIndex + direction + stills.length) % stills.length;
  const still = stills[stillIndex];
  polaroid.classList.remove('changing');
  photo.src = still.src;
  photo.alt = still.alt;
  caption.textContent = still.title;
  picker.querySelector('b').textContent = twoDigits(stillIndex + 1);
  if (!paused) requestAnimationFrame(() => polaroid.classList.add('changing'));
}
picker.hidden = false;
picker.querySelector('.next').addEventListener('click', () => changeStill(1));
picker.querySelector('.prev').addEventListener('click', () => changeStill(-1));

// Use the same anchor targets for navigation and the current chapter marker.
const chapters = [...nav.querySelectorAll('a'), document.querySelector('.bar .dark')];
function markChapter() {
  const active = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3
    ? chapters.at(-1)
    : chapters.findLast(link => document.querySelector(link.hash).getBoundingClientRect().top <= innerHeight * .33);
  chapters.forEach(link => {
    if (link === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
markChapter();
window.addEventListener('scroll', markChapter, {passive: true});
window.addEventListener('resize', markChapter);
