// Visual effects only. Every page reads fine without this file: content is in
// the HTML and the motion styles only apply under html.fx, which the inline
// script in <head> sets unless the visitor prefers reduced motion.
import { t } from './i18n.js';

const fx = document.documentElement.classList.contains('fx');
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const scrollHooks = [];
let navMoved = () => {}; // set by motion() once anime.js has loaded

const clockFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });

function startClocks() {
  const clocks = $$('[data-clock]');
  if (!clocks.length) return;
  const tick = () => { for (const clock of clocks) clock.textContent = clockFormat.format(new Date()); };
  tick();
  setInterval(tick, 10_000);
}

// Header turns solid after the hero, hides while scrolling down; progress bar under it
function watchScroll() {
  const header = document.querySelector('.site-header');
  const bar = document.querySelector('.progress');
  let lastY = scrollY;
  let queued = false;

  const update = () => {
    queued = false;
    const y = scrollY;
    header.classList.toggle('scrolled', y > 10);
    header.classList.toggle('away', y > lastY && y > 400 && !header.contains(document.activeElement));
    lastY = y;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar?.style.setProperty('--p', max > 0 ? Math.min(y / max, 1) : 0);
    for (const hook of scrollHooks) hook();
  };

  addEventListener('scroll', () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
}

function highlightNav() {
  const links = new Map($$('.nav-links a[href^="#"]').map(link => [link.hash.slice(1), link]));
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries.filter(entry => entry.isIntersecting)) {
      for (const [id, link] of links) link.classList.toggle('active', id === entry.target.id);
      navMoved(links.get(entry.target.id));
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  for (const id of links.keys()) {
    const section = document.getElementById(id);
    if (section) observer.observe(section);
  }
}

// Isometric stack: the card crossing the middle of the screen lights its layer
function driveStack() {
  const grid = document.querySelector('.stack-grid');
  const diagram = grid?.querySelector('.stack-diagram');
  if (!diagram) return;

  const cards = $$('.stack-card', grid);
  const layers = $$('.layer', diagram);
  const show = id => {
    for (const layer of layers) layer.classList.toggle('on', id === 'all' || layer.dataset.layer === id);
    for (const card of cards) card.classList.toggle('active', card.dataset.layer === id);
    diagram.classList.toggle('solo', id !== 'all');
  };

  grid.classList.add('live');
  diagram.classList.add('live');
  show('all');

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) show(entry.target.dataset.layer);
  }, { rootMargin: '-45% 0px -45% 0px' });
  for (const card of cards) observer.observe(card);
}

function splitLetters() {
  for (const element of $$('[data-split]')) {
    const letters = [...element.textContent].map((character, index) => {
      const span = document.createElement('span');
      span.className = 'ch';
      span.style.setProperty('--i', index);
      span.textContent = character;
      return span;
    });
    element.replaceChildren(...letters);
  }
}

function countUp() {
  const run = element => {
    const from = Number(element.dataset.from ?? 0);
    const to = Number(element.dataset.count);
    const start = performance.now();
    const step = now => {
      const t = Math.min((now - start) / 1600, 1);
      element.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 4));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      run(entry.target);
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.6 });

  for (const element of $$('[data-count]')) {
    element.textContent = element.dataset.from ?? '0';
    observer.observe(element);
  }
}

// The hero gopher's pupils follow the pointer
function gopherEyes() {
  const eyes = $$('.gopher .eye').map(eye => ({ white: eye.querySelector('circle'), pupil: eye.querySelector('.pupil') }));
  if (!eyes.length) return;
  let pointer;
  let queued = false;

  const look = () => {
    queued = false;
    for (const { white, pupil } of eyes) {
      const box = white.getBoundingClientRect();
      const dx = pointer.x - (box.left + box.width / 2);
      const dy = pointer.y - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      const reach = 7 * Math.min(distance / 120, 1); // SVG units: eye r=17, pupil r=5.5
      pupil.style.translate = `${dx / distance * reach}px ${dy / distance * reach}px`;
    }
  };

  addEventListener('pointermove', event => {
    pointer = { x: event.clientX, y: event.clientY };
    if (!queued) {
      queued = true;
      requestAnimationFrame(look);
    }
  }, { passive: true });
}

// Easter egg: poke the gopher and it quotes a philosopher (and hops, when motion is allowed).
// Polish and German are the gopher.q1… keys in i18n.js; the author follows the " — ".
const quotes = [
  'Without music, life would be a mistake. — Nietzsche',
  'Beauty will save the world. — Dostoevsky',
  'He who has a why to live can bear almost any how. — Nietzsche',
  'Man is a creature that can get used to anything. — Dostoevsky',
  'If you gaze long into an abyss, the abyss also gazes into you. — Nietzsche',
  "To go wrong in one's own way is better than to go right in someone else's. — Dostoevsky",
  'One must still have chaos in oneself to give birth to a dancing star. — Nietzsche',
  'One must imagine Sisyphus happy. — Camus',
  'Life can only be understood backwards; but it must be lived forwards. — Kierkegaard',
  'Whereof one cannot speak, thereof one must be silent. — Wittgenstein',
];
let said = -1;
let hideBubble;
let gopherHop = () => {}; // set by motion() once anime.js has loaded

function pokeGopher() {
  const gopher = document.querySelector('.gopher');
  let bubble = gopher.querySelector('.gopher-say');
  if (!bubble) {
    bubble = document.createElement('div'); // not a span: .hero-strip styles its spans
    bubble.className = 'gopher-say';
    gopher.append(bubble);
  }
  said = (said + 1) % quotes.length;
  const [quote, author] = t(`gopher.q${said + 1}`, quotes[said]).split(' — ');
  const by = document.createElement('div');
  by.className = 'by';
  by.textContent = `— ${author}`;
  bubble.replaceChildren(quote, by);
  bubble.classList.add('shown');
  clearTimeout(hideBubble);
  hideBubble = setTimeout(() => bubble.classList.remove('shown'), Math.max(4000, quote.length * 75)); // time to read
  gopherHop();
}

// Motion built on anime.js, which only loads when html.fx is set
async function motion() {
  const { animate, createDraggable, spring, stagger, utils } = await import('./vendor/anime.esm.min.js');

  // Pull the gopher out of its burrow: bounds of 0 on every side make it resist the drag
  // (rubber banding), and on release it springs back carrying the throw's velocity.
  // A release without a drag counts as a poke (the drag swallows the click event).
  const gopher = document.querySelector('.gopher svg');
  if (gopher) {
    let thrown = false;
    createDraggable(gopher, {
      container: [0, 0, 0, 0],
      containerFriction: .7,
      releaseStiffness: 220,
      releaseDamping: 10,
      onGrab: () => { thrown = false; },
      onDrag: () => { thrown = true; },
      onRelease: () => { if (!thrown) pokeGopher(); },
    });
    // The body hops inside the svg, so it never fights the drag's transform on the svg
    const body = gopher.querySelector('g');
    gopherHop = () => animate(body, { y: [{ to: -26, duration: 180, ease: 'outQuad' }, { to: 0, duration: 600, ease: 'outBounce' }] });
  }

  // One ">" slides along the nav to the section in view (wide nav row only, see CSS)
  const nav = document.querySelector('nav');
  const marker = document.createElement('span');
  marker.className = 'nav-marker';
  marker.setAttribute('aria-hidden', 'true');
  marker.textContent = '>';
  nav.append(marker);
  nav.classList.add('has-marker');
  let current = document.querySelector('.nav-links a.active');
  const left = link => link.getBoundingClientRect().left - nav.getBoundingClientRect().left;
  const place = () => current && utils.set(marker, { x: left(current), opacity: 1 });
  navMoved = link => {
    if (!link || link === current) return;
    const first = !current;
    current = link;
    if (first) place();
    else animate(marker, { x: left(link), ease: spring({ bounce: .25, duration: 450 }) });
  };
  place();
  addEventListener('resize', place);
  document.fonts.ready.then(place);

  // Phone menu: the links follow the panel in, each from .97
  document.getElementById('menu')?.addEventListener('toggle', event => {
    if (event.newState !== 'open') return;
    animate([...event.target.children], { opacity: { from: 0 }, scale: { from: .97 }, delay: stagger(30), duration: 300, ease: 'outQuad' });
  });
}

// Close the phone menu once a section is picked
document.getElementById('menu')?.addEventListener('click', event => {
  if (event.target.closest('a')) event.currentTarget.hidePopover();
});

// Print every job, not only the open one (an exclusive accordion would close the others)
addEventListener('beforeprint', () => {
  for (const details of $$('details')) {
    details.removeAttribute('name');
    details.open = true;
  }
});

startClocks();
watchScroll();
highlightNav();
driveStack();

if (fx) {
  splitLetters();
  countUp();
  gopherEyes();
  motion();
} else {
  document.querySelector('.gopher svg')?.addEventListener('click', pokeGopher);
}
