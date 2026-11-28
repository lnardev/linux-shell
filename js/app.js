import { escapeHtml, escapeAttr, sanitizeInline, searchText, validatePlaybooks, parseHash, highlightCommand, catalogStats } from './core.js';
import { renderPlaybooks } from './playbooks-ui.js';
import { copyFrom, COPY_ICON } from './copy.js';

const LINK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';

const root = document.documentElement;
const search = document.getElementById('search');
const toc = document.getElementById('toc');
const content = document.getElementById('content');

// theme toggle y menú (independientes de la carga de datos)
document.getElementById('theme-toggle').addEventListener('click', () => {
  const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  root.setAttribute('data-theme', next);
  try { localStorage.setItem('theme', next); } catch { /* sin almacenamiento: el tema dura la sesión */ }
});

const menuToggle = document.getElementById('menu-toggle');
function setMenu(open) {
  document.body.classList.toggle('menu-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
}
menuToggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
document.getElementById('scrim').addEventListener('click', () => setMenu(false));
toc.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });

const pad = (n) => String(n).padStart(2, '0');

function tocGroup(title) {
  const group = document.createElement('div');
  group.className = 'toc-group';
  group.innerHTML = `<p class="toc-title">${title}</p>`;
  toc.appendChild(group);
  return group;
}

function commandHtml(item) {
  return `
    <div class="term">
      <code><span class="prompt" aria-hidden="true">$ </span>${highlightCommand(item.cmd)}</code>
      <div class="term-actions">
        <button class="termbtn copybtn" type="button" data-cmd="${escapeAttr(item.cmd)}" aria-label="Copiar comando" title="Copiar comando">${COPY_ICON}</button>
        <button class="termbtn linkbtn" type="button" aria-label="Copiar enlace a este comando" title="Copiar enlace a este comando">${LINK_ICON}</button>
      </div>
    </div>
    <div class="info">
      <p>${sanitizeInline(item.desc)}</p>
      ${item.flags ? `<div class="flags">${sanitizeInline(item.flags)}</div>` : ''}
      ${item.warn ? `<div class="warn"><span aria-hidden="true">⚠</span><span>${sanitizeInline(item.warn)}</span></div>` : ''}
    </div>`;
}

function renderCategory(cat, i, group) {
  const link = document.createElement('a');
  link.href = '#' + cat.id;
  link.dataset.target = cat.id;
  link.innerHTML = `<span class="n">${pad(i + 1)}</span><span class="label">${escapeHtml(cat.title)}</span><span class="count">${cat.items.length}</span>`;
  group.appendChild(link);

  const sec = document.createElement('section');
  sec.className = 'cat';
  sec.id = cat.id;
  sec.innerHTML = `
    <header class="cat-head">
      <span class="cat-num" aria-hidden="true">${pad(i + 1)}</span>
      <div><h2>${sanitizeInline(cat.title)}</h2><p>${sanitizeInline(cat.desc)}</p></div>
    </header>
    <div class="commands"></div>`;
  const list = sec.querySelector('.commands');
  cat.items.forEach((item, n) => {
    const row = document.createElement('article');
    row.className = 'cmd' + (item.danger ? ' danger' : '');
    row.id = `c-${cat.id}-${n + 1}`;
    row.dataset.search = searchText(item);
    row.innerHTML = commandHtml(item);
    list.appendChild(row);
  });
  content.appendChild(sec);
}

function applyFilter() {
  const query = search.value.trim().toLowerCase();
  let total = 0;
  content.querySelectorAll('section.cat').forEach((sec) => {
    let visible = 0;
    sec.querySelectorAll('.cmd').forEach((row) => {
      row.hidden = Boolean(query) && !row.dataset.search.includes(query);
      if (!row.hidden) visible++;
    });
    sec.hidden = visible === 0;
    const link = toc.querySelector(`a[data-target="${sec.id}"]`);
    link.hidden = visible === 0;
    link.querySelector('.count').textContent = String(visible);
    total += visible;
  });
  document.body.classList.toggle('searching', Boolean(query));
  const results = document.getElementById('results');
  results.hidden = !query || total === 0;
  results.textContent = `${total} ${total === 1 ? 'comando coincide' : 'comandos coinciden'} con «${search.value.trim()}»`;
  document.getElementById('no-results').hidden = !query || total > 0;
}

function clearSearch() {
  search.value = '';
  applyFilter();
}

function bindSearch() {
  search.addEventListener('input', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    applyFilter();
  });
  document.getElementById('clear-search').addEventListener('click', () => { clearSearch(); search.focus(); });
  document.addEventListener('keydown', (e) => {
    const typing = e.target.matches('input:not([type="checkbox"]), textarea, [contenteditable="true"]');
    const palette = e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey);
    if (palette || (e.key === '/' && !typing)) {
      e.preventDefault();
      setMenu(false);
      search.focus();
      search.select();
    } else if (e.key === 'Escape') {
      setMenu(false);
      if (e.target === search) { clearSearch(); search.blur(); }
    }
  });
  // el navegador puede restaurar el valor del input al recargar
  if (search.value) applyFilter();
}

function bindDeepLinks(catalog, playbooks, openPlaybook) {
  const goToHash = () => {
    const target = parseHash(location.hash, catalog, playbooks);
    if (!target) return;
    if (search.value) clearSearch();
    const id = target.type === 'playbook' ? 'pb-' + target.id
      : target.type === 'command' ? `c-${target.cat}-${target.index + 1}` : target.id;
    const el = document.getElementById(id);
    if (!el) return;
    if (target.type === 'playbook') openPlaybook(target.id);
    el.scrollIntoView({ block: 'start' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  };
  goToHash();
  window.addEventListener('hashchange', goToHash);
  // un clic en el enlace de la URL actual no dispara hashchange
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (link && link.getAttribute('href') === location.hash) goToHash();
  });
}

function bindScrollSpy() {
  const links = toc.querySelectorAll('a');
  const sidebar = document.getElementById('sidebar');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((l) => l.removeAttribute('aria-current'));
      const link = toc.querySelector(`a[data-target="${entry.target.id}"]`);
      if (!link) return;
      link.setAttribute('aria-current', 'true');
      const box = sidebar.getBoundingClientRect();
      const rect = link.getBoundingClientRect();
      if (rect.top < box.top || rect.bottom > box.bottom) {
        sidebar.scrollTop += rect.top - box.top - box.height / 2;
      }
    });
  }, { rootMargin: '-20% 0px -70% 0px' });
  content.querySelectorAll('section').forEach((s) => observer.observe(s));
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

async function init() {
  let catalog;
  try {
    catalog = await fetchJson('./js/data.json');
  } catch (e) {
    content.innerHTML =
      '<div class="notice">⚠ No se pudo cargar <b>js/data.json</b> (' + escapeHtml(e.message) + ').' +
      '<br>Este sitio ahora se sirve por HTTP: corré <b>python -m http.server</b> en la carpeta del proyecto, o subilo a Cloudflare Pages.</div>';
    return;
  }

  let playbooks = [];
  try {
    playbooks = await fetchJson('./js/playbooks.json');
  } catch {
    content.insertAdjacentHTML('beforeend', '<div class="notice">⚠ No se pudo cargar <b>js/playbooks.json</b>.</div>');
  }
  const pbErrors = validatePlaybooks(playbooks);
  if (pbErrors.length) {
    content.insertAdjacentHTML('beforeend', '<div class="notice">⚠ playbooks.json inválido: ' + escapeHtml(pbErrors[0]) + '</div>');
    playbooks = [];
  }

  const stats = catalogStats(catalog, playbooks);
  for (const [key, value] of Object.entries(stats)) {
    document.getElementById(`stat-${key}`).textContent = String(value);
  }
  document.getElementById('cat-count').textContent = String(stats.categories);

  const openPlaybook = playbooks.length
    ? renderPlaybooks(playbooks, tocGroup('Playbooks'), content)
    : () => {};
  const group = tocGroup('Categorías');
  catalog.forEach((cat, i) => renderCategory(cat, i, group));

  content.addEventListener('click', (e) => {
    const btn = e.target.closest('.cmd .termbtn');
    if (!btn) return;
    const text = btn.classList.contains('linkbtn')
      ? location.origin + location.pathname + '#' + btn.closest('.cmd').id
      : btn.dataset.cmd;
    copyFrom(btn, text);
  });

  bindSearch();
  bindDeepLinks(catalog, playbooks, openPlaybook);
  bindScrollSpy();
}

init();
