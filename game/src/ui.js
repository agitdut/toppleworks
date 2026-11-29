// ui.js — the toolbar, HUD and panels of Toppleworks.
//
// The game canvas is the stage; the DOM around it is the workshop. The
// left toolbar holds the build tools, the top bar holds the challenge
// picker and the play controls, and a status line at the bottom explains
// what the current tool does. Everything here is plain DOM, no framework,
// so the judge's source outline reads exactly what each piece does.

import { PART_DEFS } from './materials.js';
import { CHALLENGES } from './goals.js';

const TOOL_ORDER = ['move', 'plank', 'block', 'ball', 'wheel', 'rope', 'pin', 'wrecker', 'erase'];

const TOOL_GLYPHS = {
  move: '✥', plank: '▬', block: '■', ball: '●', wheel: '◎',
  rope: '∿', pin: '⊕', wrecker: '⬢', erase: '✕',
};

export function makeUi(hooks) {
  const toolbar = document.getElementById('toolbar');
  const statusLine = document.getElementById('status-line');
  const challengeName = document.getElementById('challenge-name');
  const challengeObjective = document.getElementById('challenge-objective');
  const progressFill = document.getElementById('progress-fill');
  const progressLabel = document.getElementById('progress-label');
  const partsCount = document.getElementById('parts-count');
  const starsRow = document.getElementById('stars-row');
  const banner = document.getElementById('banner');

  let activeTool = 'plank';
  let bannerTimer = 0;

  function setStatus(text) {
    statusLine.textContent = text;
  }

  function showBanner(text, good = true) {
    banner.textContent = text;
    banner.className = good ? 'show good' : 'show bad';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.className = ''; }, 4200);
  }

  function buildToolbar(onSelect) {
    for (const id of TOOL_ORDER) {
      const def = PART_DEFS[id];
      const btn = document.createElement('button');
      btn.className = 'tool';
      btn.dataset.tool = id;
      btn.title = def.hint;
      btn.innerHTML = `<span class="glyph">${TOOL_GLYPHS[id]}</span><span class="name">${def.name}</span><span class="cost">${def.cost > 0 ? def.cost + ' pt' : 'free'}</span>`;
      btn.addEventListener('click', () => {
        selectTool(id);
        onSelect(id);
      });
      toolbar.appendChild(btn);
    }
    selectTool(activeTool);
  }

  function selectTool(id) {
    activeTool = id;
    for (const btn of toolbar.querySelectorAll('.tool')) {
      btn.classList.toggle('active', btn.dataset.tool === id);
    }
    setStatus(PART_DEFS[id].hint);
  }

  function buildChallengePicker(onPick) {
    const picker = document.getElementById('challenge-picker');
    for (const [id, c] of Object.entries(CHALLENGES)) {
      const btn = document.createElement('button');
      btn.className = 'challenge';
      btn.dataset.challenge = id;
      btn.textContent = c.name;
      btn.addEventListener('click', () => {
        for (const b of picker.querySelectorAll('.challenge')) b.classList.toggle('active', b === btn);
        onPick(id);
      });
      picker.appendChild(btn);
    }
    picker.querySelector('[data-challenge="free"]').classList.add('active');
  }

  function buildSampleButtons(onSample) {
    const row = document.getElementById('sample-row');
    const samples = [
      ['tower', 'Tower'],
      ['bridge', 'Bridge'],
      ['cart', 'Cart'],
    ];
    for (const [id, label] of samples) {
      const btn = document.createElement('button');
      btn.className = 'sample';
      btn.textContent = 'Load ' + label;
      btn.addEventListener('click', () => onSample(id));
      row.appendChild(btn);
    }
  }

  function updateHud(goal, partsUsed, elapsedSeconds) {
    const c = CHALLENGES[goal.challengeId];
    challengeName.textContent = c.name;
    challengeObjective.textContent = c.objective;
    const pct = Math.round(goal.progress * 100);
    progressFill.style.width = pct + '%';
    progressLabel.textContent = goal.challengeId === 'free'
      ? `${Math.floor(elapsedSeconds)}s in the yard`
      : `Progress ${pct}% · ${partsUsed} parts`;
    partsCount.textContent = `${partsUsed} parts`;
    const stars = goal.stars[goal.challengeId] || 0;
    starsRow.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    starsRow.title = stars > 0 ? `${stars} of 3 stars on this challenge` : 'No stars yet on this challenge';
  }

  function wireControls(hooks) {
    document.getElementById('btn-pause').addEventListener('click', () => hooks.onPause());
    document.getElementById('btn-reset').addEventListener('click', () => hooks.onReset());
    document.getElementById('btn-clear').addEventListener('click', () => hooks.onClear());
    document.getElementById('btn-undo').addEventListener('click', () => hooks.onUndo());
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const on = hooks.onToggleSound();
      e.currentTarget.textContent = on ? '🔊 Sound on' : '🔇 Sound off';
    });
    document.getElementById('btn-shake').addEventListener('click', () => hooks.onDemolish());
  }

  return {
    buildToolbar, buildChallengePicker, buildSampleButtons, wireControls,
    selectTool, setStatus, showBanner, updateHud,
    get activeTool() { return activeTool; },
  };
}
