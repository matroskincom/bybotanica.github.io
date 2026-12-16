const find = (query, parent = document) => parent.querySelector(query);
const all = (query, parent = document) => [...parent.querySelectorAll(query)];

// Fit the actual ink of the name, including the font's bearings, to the cover.
const word = find('.word');
const baseline = document.createElement('i');
baseline.style.display = 'inline-block';
word.after(baseline);
const metrics = document.createElement('canvas').getContext('2d');
function fitName() {
  if (!metrics) return;
  const supportsSpacing = 'letterSpacing' in metrics;
  const style = getComputedStyle(word);
  metrics.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
  if (supportsSpacing) metrics.letterSpacing = style.letterSpacing;
  const bounds = metrics.measureText(word.textContent);
  const height = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent;
  const width = bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight;
  if (!width || !height) return;
  const box = word.parentElement;
  const tracking = supportsSpacing ? 0 : parseFloat(style.letterSpacing) * (word.textContent.length - 1);
  word.style.setProperty('--sx', box.clientWidth / (width + tracking));
  word.style.setProperty('--sy', box.clientHeight / height);
  word.style.setProperty('--tx', bounds.actualBoundingBoxLeft + 'px');
  word.style.setProperty('--ty', (bounds.actualBoundingBoxAscent - baseline.offsetTop) + 'px');
}
fitName();
document.fonts.ready.then(fitName);
new ResizeObserver(fitName).observe(word.parentElement);

const menu = find('.menu');
const mobile = matchMedia('(max-width:760px)');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  for (const node of all('main,footer,.skip')) node.inert = open;
}
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  toggleMenu(open);
  if (open) find('.main-nav a').focus();
});
all('.mast a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));
mobile.addEventListener('change', () => toggleMenu(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false);
    menu.focus();
  }
});

const prints = all('.print');
const art = all('.collection img');
const viewer = find('#viewer');
const project = find('#project');
let front = 0;
let enlarged = 0;
let fromDeck = false;
const cycle = (n, count) => (n + count) % count;
const label = i => art[i].alt;
function turnDeck(index) {
  front = cycle(index, prints.length);
  prints.forEach((card, i) => {
    const slot = cycle(i - front, prints.length);
    card.dataset.slot = slot;
    card.inert = slot === 2;
    card.removeAttribute('aria-hidden');
    card.tabIndex = slot === 2 ? -1 : 0;
    card.setAttribute('aria-label', (slot === 0 ? 'Увеличить ' : 'Показать ') + label(i));
  });
  find('.count b').textContent = String(front + 1).padStart(2, '0');
  find('#current').textContent = 'Постер ' + (front + 1) + ' из ' + prints.length + '. ' + label(front);
}
function showArt(index) {
  enlarged = index;
  const picture = find('.art', viewer);
  picture.src = art[enlarged].src;
  picture.alt = prints[enlarged]?.querySelector('img').alt || label(enlarged);
  find('#art-name').textContent = label(enlarged);
  find('#art-caption').textContent = find('figcaption', art[enlarged].closest('figure')).textContent.trim();
  if (!viewer.open) viewer.showModal();
}
function slideArt(step) {
  showArt(cycle(enlarged + step, art.length));
}
function wireArrows(scope, change) {
  find('.prev', scope).addEventListener('click', () => change(-1));
  find('.next', scope).addEventListener('click', () => change(1));
  scope.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.metaKey) return;
    event.preventDefault();
    change(event.key === 'ArrowRight' ? 1 : -1);
    if (prints.includes(event.target)) prints[front].focus({preventScroll:true});
  });
}
function swipe(surface, change) {
  let start;
  surface.addEventListener('pointerdown', e => {
    if (e.isPrimary) start = {x:e.clientX, y:e.clientY, id:e.pointerId};
  });
  surface.addEventListener('pointercancel', () => { start = null });
  surface.addEventListener('pointerup', e => {
    if (start?.id !== e.pointerId) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const stop = event => event.stopImmediatePropagation();
    surface.addEventListener('click', stop, {once: true, capture:true});
    setTimeout(() => surface.removeEventListener('click', stop, true), 380);
    change(dx < 0 ? 1 : -1);
  });
}
wireArrows(find('.hero'), step => turnDeck(front + step));
swipe(find('.deck'), step => turnDeck(front + step));
wireArrows(viewer, slideArt);
swipe(find('.art'), slideArt);
all('[data-art]').forEach(button => button.addEventListener('click', () => {
  const index = Number(button.dataset.art);
  fromDeck = button.classList.contains('print');
  if (fromDeck && index !== front) turnDeck(index);
  else showArt(index);
}));
find('.close', viewer).addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => {
  if (fromDeck && enlarged !== front) {
    turnDeck(enlarged);
    prints[front].focus({preventScroll:true});
  }
});
viewer.addEventListener('click', e => {
  if (e.target.classList.contains('viewer-body')) viewer.close();
});

// Keep each case shareable and let the browser's Back button dismiss it.
const homeTitle = document.title;
const cases = all('article', project);
const magnify = find('.magnify', project);
let sheet;
let previousScroll = 0;

// Enlarge the chosen part of a mockup. The whole image remains scrollable.
function setZoom(zoom, point) {
  if (!sheet || project.classList.contains('enlarged') === zoom) return;
  const image = find('img', sheet);
  const bounds = image.getBoundingClientRect();
  const x = point ? (point.clientX - bounds.left) / bounds.width : .5;
  const y = point ? (point.clientY - bounds.top) / bounds.height : 0;
  if (zoom) previousScroll = project.scrollTop;
  project.classList.toggle('enlarged', zoom);
  magnify.setAttribute('aria-pressed', String(zoom));
  magnify.setAttribute('aria-label', zoom ? 'Уменьшить макет' : 'Увеличить макет');
  if (zoom) {
    sheet.tabIndex = 0;
    sheet.focus({preventScroll: true});
    sheet.scrollLeft = x * image.clientWidth - sheet.clientWidth / 2;
    sheet.scrollTop = y * image.clientHeight - sheet.clientHeight / 2;
  } else {
    sheet.removeAttribute('tabindex');
    project.scrollTop = previousScroll;
    magnify.focus({preventScroll: true});
  }
}
magnify.addEventListener('click', () => setZoom(!project.classList.contains('enlarged')));
all('.case-sheet', project).forEach(area => {
  // Touch uses native panning. With a mouse the user can also drag the canvas.
  let drag;
  area.addEventListener('pointerdown', e => {
    if (!project.classList.contains('enlarged') || e.pointerType !== 'mouse' || e.button !== 0 || e.target.tagName !== 'IMG') return;
    drag = { x: e.clientX, y: e.clientY, left: area.scrollLeft, top: area.scrollTop };
  });
  area.addEventListener('pointermove', e => {
    if (!drag || !(e.buttons & 1)) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) < 4) return;
    if (!area.hasPointerCapture(e.pointerId)) area.setPointerCapture(e.pointerId);
    area.classList.add('panning');
    area.scrollLeft = drag.left - dx;
    area.scrollTop = drag.top - dy;
  });
  function endDrag() {
    drag = null;
    area.classList.remove('panning');
  }
  area.addEventListener('pointerup', endDrag);
  area.addEventListener('pointercancel', endDrag);
  area.addEventListener('lostpointercapture', endDrag);
  area.addEventListener('click', event => {
    if (event.target.tagName === 'IMG') setZoom(!project.classList.contains('enlarged'), event);
  });
});
function syncProject() {
  setZoom(false);
  const chosen = cases.find(article => '#' + article.id === location.hash);
  if (!chosen) {
    if (project.open) project.close();
    sheet = null;
    document.title = homeTitle;
    return;
  }
  cases.forEach(article => article.hidden = article !== chosen);
  sheet = find('.case-sheet', chosen);
  magnify.hidden = !sheet;
  document.title = chosen.dataset.name + ' — Ярослав';
  find('#project-name').textContent = chosen.dataset.name;
  if (!project.open) project.showModal();
  project.scrollTop = 0;
}
function dismissProject() {
  if (history.state?.portfolioCase === location.hash) {
    history.back();
  } else {
    // A visitor who opened a direct link may have no previous page here.
    const opener = all('.case-cover').find(link => link.hash === location.hash);
    history.replaceState(null, '', '#work');
    syncProject();
    opener?.focus({preventScroll:true});
    opener?.closest('.case').scrollIntoView({behavior:'instant'});
  }
}
all('[data-case]').forEach(link => link.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  history.pushState({portfolioCase: link.hash}, '', link.hash);
  syncProject();
}));
find('.close', project).addEventListener('click', dismissProject);
project.addEventListener('cancel', event => {
  event.preventDefault();
  if (project.classList.contains('enlarged')) setZoom(false);
  else dismissProject();
});
find('#project a').addEventListener('click', () => project.close());
window.addEventListener('hashchange', syncProject);
syncProject();

let timer;
find('.copy').addEventListener('click', async () => {
  const mail = find('.email');
  const status = find('.receipt');
  clearTimeout(timer);
  try {
    await navigator.clipboard.writeText(mail.textContent.trim());
    status.textContent = 'Адрес скопирован';
  } catch {
    window.getSelection().selectAllChildren(mail);
    status.textContent = 'Скопируйте выделенный адрес';
  }
  timer = setTimeout(() => status.textContent = '', 3500);
});
