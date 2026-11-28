import { escapeHtml, escapeAttr, sanitizeInline, highlightCommand, applyVars, toScript, readStored, writeStored } from './core.js';
import { copyFrom, COPY_ICON } from './copy.js';

const UNSET = /\{\{([a-z_][a-z0-9_]*)\}\}/gi;

function cmdHtml(cmd) {
  return highlightCommand(cmd).replace(UNSET, '<mark class="unset">{{$1}}</mark>');
}

function stepHtml(step, i) {
  return `
    <li class="step${step.danger ? ' danger' : ''}" data-i="${i}">
      <label class="step-check"><input type="checkbox" aria-label="Paso ${i + 1} completado"><span>${i + 1}</span></label>
      <div class="step-body">
        <h4>${escapeHtml(step.title)}</h4>
        <div class="term">
          <code><span class="prompt" aria-hidden="true">$ </span><span class="step-cmd"></span></code>
          <div class="term-actions"><button class="termbtn" type="button" aria-label="Copiar comando" title="Copiar comando">${COPY_ICON}</button></div>
        </div>
        <p>${sanitizeInline(step.desc)}</p>
        ${step.warn ? `<div class="warn"><span aria-hidden="true">⚠</span><span>${sanitizeInline(step.warn)}</span></div>` : ''}
      </div>
    </li>`;
}

function renderOne(pb) {
  const varsKey = `pb:vars:${pb.id}`;
  const doneKey = `pb:done:${pb.id}`;
  const values = { ...Object.fromEntries((pb.vars ?? []).map((v) => [v.name, v.default ?? ''])), ...readStored(localStorage, varsKey, {}) };
  const done = new Set(readStored(localStorage, doneKey, []));

  const sec = document.createElement('section');
  sec.className = 'pb';
  sec.id = `pb-${pb.id}`;
  sec.innerHTML = `
    <h3 class="pb-title">
      <button type="button" class="pb-toggle" aria-expanded="false" aria-controls="pb-body-${escapeAttr(pb.id)}">
        <span class="pb-name">${escapeHtml(pb.title)}</span>
        <span class="pb-meta">${pb.time ? `<span class="pb-time">${escapeHtml(pb.time)}</span>` : ''}<span class="pb-count"></span></span>
        <span class="pb-chevron" aria-hidden="true"></span>
        <span class="pb-bar" aria-hidden="true"><span></span></span>
      </button>
    </h3>
    <div class="pb-body" id="pb-body-${escapeAttr(pb.id)}" hidden>
      <p class="pb-desc">${sanitizeInline(pb.desc)}</p>
      ${(pb.vars ?? []).length ? `<div class="pb-vars">${pb.vars.map((v) => `
        <label>${escapeHtml(v.label)}<input type="text" data-var="${escapeAttr(v.name)}" value="${escapeAttr(values[v.name])}" placeholder="${escapeAttr(v.name)}" autocomplete="off" spellcheck="false"></label>`).join('')}</div>` : ''}
      <div class="pb-actions">
        <button class="btn primary pb-script" type="button">Copiar como script</button>
        <button class="btn pb-reset" type="button">Reiniciar progreso</button>
      </div>
      <ol class="steps">${pb.steps.map(stepHtml).join('')}</ol>
    </div>`;

  const toggle = sec.querySelector('.pb-toggle');
  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    sec.querySelector('.pb-body').hidden = !open;
  };

  const steps = [...sec.querySelectorAll('.step')];
  const paint = () => {
    steps.forEach((li, i) => {
      const cmd = applyVars(pb.steps[i].cmd, values);
      li.querySelector('.step-cmd').innerHTML = cmdHtml(cmd);
      li.dataset.cmd = cmd;
      li.classList.toggle('done', done.has(i));
      li.querySelector('input').checked = done.has(i);
    });
    sec.querySelector('.pb-bar span').style.width = `${(done.size / steps.length) * 100}%`;
    sec.querySelector('.pb-count').textContent = `${done.size}/${steps.length} pasos`;
  };
  paint();

  sec.addEventListener('input', (e) => {
    const field = e.target.closest('[data-var]');
    if (!field) return;
    values[field.dataset.var] = field.value.trim();
    writeStored(localStorage, varsKey, values);
    paint();
  });
  sec.addEventListener('change', (e) => {
    const li = e.target.closest('.step');
    if (!li || e.target.type !== 'checkbox') return;
    const i = Number(li.dataset.i);
    if (e.target.checked) done.add(i); else done.delete(i);
    writeStored(localStorage, doneKey, [...done]);
    paint();
  });
  sec.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn === toggle) setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    else if (btn.classList.contains('pb-script')) copyFrom(btn, toScript(pb, values));
    else if (btn.classList.contains('pb-reset')) { done.clear(); writeStored(localStorage, doneKey, []); paint(); }
    else copyFrom(btn, btn.closest('.step').dataset.cmd);
  });

  const link = document.createElement('a');
  link.href = `#pb-${pb.id}`;
  link.dataset.target = sec.id;
  link.innerHTML = `<span class="n" aria-hidden="true">▸</span><span class="label">${escapeHtml(pb.title)}</span>`;
  return { sec, link, open: () => setOpen(true) };
}

/** Renders the playbook list and returns a function that expands one by id. */
export function renderPlaybooks(playbooks, tocGroup, container) {
  const wrap = document.createElement('div');
  wrap.className = 'playbooks';
  wrap.innerHTML = '<header class="playbooks-head"><h2>Playbooks</h2><p>Recetas paso a paso: completá tus datos y los comandos se arman solos.</p></header>';
  const openers = new Map();
  playbooks.forEach((pb) => {
    const { sec, link, open } = renderOne(pb);
    openers.set(pb.id, open);
    tocGroup.appendChild(link);
    wrap.appendChild(sec);
  });
  container.appendChild(wrap);
  return (id) => openers.get(id)?.();
}
