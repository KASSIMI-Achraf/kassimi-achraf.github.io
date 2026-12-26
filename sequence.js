// Each take shares the last stretch of its scroll range with the next one.
// Both cameras are sticky during that interval. Only the artwork and type move.
(() => {
  const header = document.querySelector('.masthead');
  const ticker = document.querySelector('.ticker');
  const clamp = n => Math.min(1, Math.max(0, n));
  const ease = n => n * n * (3 - 2 * n);
  const box = className => {
    const el = document.createElement('div');
    el.className = className;
    return el;
  };
  const takes = [...document.querySelectorAll('main > section,footer')].map(content => {
    const run = box('take');
    const screen = box('screen');
    const cue = box('cue');
    const backdrop = box('backdrop');
    backdrop.setAttribute('aria-hidden','true');
    const id = content.id;
    run.dataset.scene = id;
    run.append(cue, screen);
    screen.append(backdrop);
    return {id, content, run, screen, cue};
  });
  let enabled = false;
  let current = 0;
  let frame, blend, hold;
  let pending = false;

  function measure() {
    if (!enabled) return;
    frame = innerHeight - header.offsetHeight - ticker.offsetHeight;
    blend = Math.round(frame * .88);
    hold = Math.round(frame * .22);
    document.body.style.setProperty('--frame', frame + 'px');
    const heights = takes.map(t => t.content.offsetHeight);
    let start = 0;
    takes.forEach((t, i) => {
      const last = i === takes.length - 1;
      const lead = i ? blend : 0;
      const tail = last ? 0 : blend;
      t.start = start;
      t.overflow = Math.max(0, heights[i] - frame);
      t.ready = start + lead;
      t.pan = t.ready + (i ? hold : 0);
      t.end = t.pan + t.overflow + (i && !last ? hold : 0);
      t.run.style.height = (t.end - start + tail + frame) + 'px';
      t.run.style.marginBottom = last ? '0' : -(frame + tail) + 'px';
      t.cue.style.top = (lead + (i ? hold : 0)) + 'px';
      start = t.end;
    });
    render();
  }

  function render() {
    pending = false;
    if (!enabled) return;
    const y = Math.max(0,scrollY);
    const next = Math.max(0, takes.findLastIndex(t => y >= t.ready - blend / 2));
    if (current !== next) {
      current = next;
      chapters.forEach((link,i) => {
        if (i === current) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      });
    }
    takes.forEach((t,i) => {
      const visible = y >= t.start - 1 && y <= t.end + blend + 1;
      t.screen.style.pointerEvents = current === i ? 'auto' : 'none';
      if (!visible) {
        t.screen.style.opacity = '0';
        return;
      }
      const enter = i ? ease(clamp((t.ready - y) / blend)) : 0;
      const exit = i === takes.length - 1 ? 0 : ease(clamp((y - t.end) / blend));
      const pan = Math.min(t.overflow, Math.max(0, y - t.pan));
      t.screen.style.opacity = String(1 - enter);
      t.screen.style.setProperty('--in', enter.toFixed(4));
      t.screen.style.setProperty('--out', exit.toFixed(4));
      t.screen.style.setProperty('--pan', -pan + 'px');
      t.screen.style.setProperty('--travel', clamp((y-t.start)/(t.end+blend-t.start)).toFixed(4));
      t.screen.classList.toggle('mixing', enter > 0 && enter < 1);
    });
  }

  function schedule() {
    if (!enabled || pending) return;
    pending = true;
    requestAnimationFrame(render);
  }
  function setMode(initial = false) {
    if (enabled === !paused) return;
    const chapter = initial ? location.hash.slice(1) :
      chapters.find(link => link.hasAttribute('aria-current'))?.hash.slice(1);
    enabled = !paused;
    document.body.classList.toggle('projecting',enabled);
    takes.forEach(({id,run,cue,screen,content}) => {
      if (enabled) {
        content.replaceWith(run);
        content.removeAttribute('id');
        cue.id = id;
        screen.append(content);
      } else {
        run.replaceWith(content);
        content.id = id;
      }
    });
    current = -1;
    measure();
    if (takes.some(t => t.id === chapter)) {
      document.getElementById(chapter).scrollIntoView({behavior:'instant'});
    }
    if (enabled) render();
    else markChapter();
  }
  // Keyboard users can tab straight through to controls beyond the visible crop.
  document.addEventListener('focusin', event => {
    if (!enabled || !event.target.matches(':focus-visible')) return;
    const take = takes.find(t => t.content.contains(event.target));
    if (!take) return;
    const rect = event.target.getBoundingClientRect();
    const offset = rect.top - take.content.getBoundingClientRect().top;
    const pan = Math.max(0,Math.min(take.overflow, offset - frame / 2));
    if (take !== takes[current] || rect.top < header.offsetHeight ||
        rect.bottom > innerHeight - ticker.offsetHeight) {
      scrollTo({top: take.pan + pan, behavior:'instant'});
      render();
    }
  });
  window.addEventListener('scroll', schedule, {passive:true});
  // Mobile browser chrome changes the viewport height during a swipe.
  // Preserve the point in the dissolve or the reading position on resize.
  window.addEventListener('resize', () => {
    if (!enabled || !frame) return;
    const y = scrollY;
    const t = takes.findLast(item => item.start <= y) || takes[0];
    const mixing = y < t.ready;
    const progress = mixing ? (y - t.start) / blend :
      (y - t.ready) / Math.max(1,t.end - t.ready);
    measure();
    const top = mixing ? t.start + progress * blend :
      t.ready + progress * (t.end - t.ready);
    if (Math.abs(top - y) > 1) scrollTo({top,behavior:'instant'});
    render();
  });
  // A reload can restore a stale scroll offset after the browser follows a
  // fragment. Resolve the chapter once type and sticky ranges have settled.
  const initialHash = location.hash;
  let interacted = false;
  for (const type of ['wheel','touchstart','keydown','pointerdown']) {
    window.addEventListener(type, () => { interacted = true; }, {once:true,passive:true});
  }
  window.addEventListener('pageshow', async event => {
    await document.fonts.ready;
    requestAnimationFrame(() => {
      measure();
      if (event.persisted || interacted || !enabled || initialHash !== location.hash) return;
      const target = takes.find(t => '#' + t.id === initialHash);
      if (target) {
        scrollTo({top:target.pan,behavior:'instant'});
        render();
      }
    });
  });
  motion.addEventListener('click', () => setMode());
  reduced.addEventListener('change', () => setMode());
  const observer = new ResizeObserver(measure);
  takes.forEach(t => observer.observe(t.content));
  setMode(true);
})();
