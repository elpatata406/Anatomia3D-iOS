/**
 * Shared Application Controller
 * Runs the full samplesize1.com-inspired UI on Desktop/Electron/Web,
 * and seamlessly delegates UI to native SwiftUI when running with ?embedded=ios.
 */
import { AnatomyScene } from './anatomy-scene.js';
import { isEmbeddedIOS, postToIOS, attachIOSCommands } from './ios-bridge.js';

const I18N = {
  es: {
    brandBones: 'ATLAS ÓSEO',
    brandMuscles: 'ATLAS MUSCULAR',
    eyebrowExplore: 'EXPLORAR',
    eyebrowLearn: 'APRENDER',
    eyebrowExam: 'EXAMEN',
    allBody: 'Cuerpo entero',
    bones: 'Huesos',
    muscles: 'Músculos',
    modeExplore: 'Explorar',
    modeLearn: 'Aprender',
    modeExam: 'Examen',
    statAccuracy: 'ACIERTO',
    statTime: 'TIEMPO',
    statStreak: 'RACHA',
    statBest: 'RÉCORD',
    panelLang: 'Idioma',
    panelSystem: 'Sistema',
    panelMuscleView: 'Vista muscular',
    mvMuscles: 'Músculos',
    mvInsertions: 'Inserciones',
    originLabel: 'Origen',
    insertionLabel: 'Inserción',
    panelMode: 'Modo',
    panelView: 'Vista',
    panelRegions: 'Regiones',
    panelRecords: 'Récords',
    panelModel: 'Modelo 3D',
    viewFront: 'Anterior',
    viewBack: 'Posterior',
    viewRight: 'Lateral D',
    viewLeft: 'Lateral I',
    viewReset: 'Centrar',
    explorePrompt: 'Pasa el ratón o haz clic sobre cualquier estructura',
    findPrompt: 'Localiza',
    wrongLabel: 'Pulsaste',
    correctLabel: 'Correcto',
    requeuedNote: 'Volverá a salir en unas preguntas.',
    examDoneTitle: 'Examen completado',
    examScore: 'Puntuación',
    examNewBest: '¡Nuevo récord local!',
    examBestRecord: 'Mejor marca',
    btnNext: 'Siguiente',
    btnPrev: 'Anterior',
    btnRestart: 'Repetir',
    btnClose: 'Seguir explorando',
    sideLeft: 'izq.',
    sideRight: 'der.',
    modelProcedural: 'Base anatómica 3D procedural',
    modelGlb: 'Z-Anatomy (CC BY-SA 4.0) · 206 huesos L/R',
    modelGlbMuscles: 'Z-Anatomy (CC BY-SA 4.0) · Miología',
    modelGlbInsertions: 'Z-Anatomy (CC BY-SA 4.0) · Inserciones',
    modelObj: 'Modelo externo .obj cargado',
    of: 'de',
    queueLabel: 'pendientes',
    keysHint: '← / → navegar · R centrar · 1-3 modo · M sistema · I inserciones · L idioma',
  },
  gl: {
    brandBones: 'ATLAS ÓSEO',
    brandMuscles: 'ATLAS MUSCULAR',
    eyebrowExplore: 'EXPLORAR',
    eyebrowLearn: 'APRENDER',
    eyebrowExam: 'EXAME',
    allBody: 'Corpo enteiro',
    bones: 'Ósos',
    muscles: 'Músculos',
    modeExplore: 'Explorar',
    modeLearn: 'Aprender',
    modeExam: 'Exame',
    statAccuracy: 'ACERTO',
    statTime: 'TEMPO',
    statStreak: 'SERIE',
    statBest: 'RÉCORD',
    panelLang: 'Idioma',
    panelSystem: 'Sistema',
    panelMuscleView: 'Vista muscular',
    mvMuscles: 'Músculos',
    mvInsertions: 'Insercións',
    originLabel: 'Orixe',
    insertionLabel: 'Inserción',
    panelMode: 'Modo',
    panelView: 'Vista',
    panelRegions: 'Rexións',
    panelRecords: 'Récords',
    panelModel: 'Modelo 3D',
    viewFront: 'Anterior',
    viewBack: 'Posterior',
    viewRight: 'Lateral D',
    viewLeft: 'Lateral E',
    viewReset: 'Centrar',
    explorePrompt: 'Pasa o rato ou fai clic sobre calquera estrutura',
    findPrompt: 'Localiza',
    wrongLabel: 'Premiches',
    correctLabel: 'Correcto',
    requeuedNote: 'Volverá saír nunhas preguntas.',
    examDoneTitle: 'Exame completado',
    examScore: 'Puntuación',
    examNewBest: 'Novo récord local!',
    examBestRecord: 'Mellor marca',
    btnNext: 'Seguinte',
    btnPrev: 'Anterior',
    btnRestart: 'Repetir',
    btnClose: 'Seguir explorando',
    sideLeft: 'esq.',
    sideRight: 'der.',
    modelProcedural: 'Base anatómica 3D procedural',
    modelGlb: 'Z-Anatomy (CC BY-SA 4.0) · 206 ósos E/D',
    modelGlbMuscles: 'Z-Anatomy (CC BY-SA 4.0) · Mioloxía',
    modelGlbInsertions: 'Z-Anatomy (CC BY-SA 4.0) · Insercións',
    modelObj: 'Modelo externo .obj cargado',
    of: 'de',
    queueLabel: 'pendentes',
    keysHint: '← / → navegar · R centrar · 1-3 modo · M sistema · I insercións · L idioma',
  },
};

const STORAGE_KEYS = {
  lang: 'anatomia3d_lang',
  bestBones: 'anatomia3d_best_bones',
  bestMuscles: 'anatomia3d_best_muscles',
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatTime(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getBestScore(system) {
  const key = system === 'bones' ? STORAGE_KEYS.bestBones : STORAGE_KEYS.bestMuscles;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveBestScore(system, score, total) {
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  const current = getBestScore(system);
  const isNew = !current || pct > current.pct || (pct === current.pct && score > current.score);
  if (isNew) {
    const key = system === 'bones' ? STORAGE_KEYS.bestBones : STORAGE_KEYS.bestMuscles;
    try {
      localStorage.setItem(key, JSON.stringify({ score, total, pct }));
    } catch { /* ignore */ }
  }
  return { isNew, best: isNew ? { score, total, pct } : current };
}

async function loadAnatomyData() {
  const candidates = ['./data/anatomy_es_gl.json', '../data/anatomy_es_gl.json', '../../data/anatomy_es_gl.json'];
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch { /* try next */ }
  }
  throw new Error('No se pudo cargar data/anatomy_es_gl.json');
}

async function bootstrap() {
  const embedded = isEmbeddedIOS();
  if (embedded) {
    document.body.classList.add('embedded-ios');
  }

  const data = await loadAnatomyData();
  const canvas = document.getElementById('stage');

  const state = {
    lang: localStorage.getItem(STORAGE_KEYS.lang) === 'gl' ? 'gl' : 'es',
    system: 'bones',
    muscleView: 'muscles',
    mode: 'explore',
    region: 'all',
    availableIds: [],
    modelSource: 'procedural',
    exploreIndex: 0,
    selectedItem: null,
    selectedSide: null,
    selectedKind: null,
    hoveredItem: null,
    hoveredSide: null,
    hoveredKind: null,
    // Learn / Exam state
    queue: [],
    totalQuestions: 0,
    answeredCount: 0,
    correctCount: 0,
    streak: 0,
    currentTarget: null,
    awaitingNext: false,
    feedback: null, // { type: 'ok' | 'bad', wrongItem, correctItem }
    elapsedSeconds: 0,
    timerHandle: null,
  };

  const byId = (system, id) => (data[system] || []).find((x) => x.id === id) || null;
  const sideText = (side) => {
    if (!side) return '';
    const t = I18N[state.lang];
    return side === 'left' ? ` (${t.sideLeft})` : ` (${t.sideRight})`;
  };
  const labelFor = (item, side = null, kind = null) => {
    if (!item) return '';
    const t = I18N[state.lang];
    let text = item.side ? item[state.lang] : `${item[state.lang]}${sideText(side)}`;
    if (kind === 'origin') text += ` · ${t.originLabel}`;
    else if (kind === 'insertion') text += ` · ${t.insertionLabel}`;
    return text;
  };

  const leaderSvg = document.getElementById('leader-svg');
  const leaderLine = document.getElementById('leader-line');
  const leaderDot = document.getElementById('leader-dot');
  const calloutEl = document.getElementById('callout');

  function updateLeader(info) {
    if (embedded) {
      postToIOS('leader', info);
      return;
    }
    if (!info.visible || state.mode === 'exam') {
      leaderSvg.style.display = 'none';
      calloutEl.style.display = 'none';
      return;
    }
    const item = byId(state.system, info.id);
    if (!item) {
      leaderSvg.style.display = 'none';
      calloutEl.style.display = 'none';
      return;
    }
    const color =
      info.state === 'correct'
        ? 'var(--ok)'
        : info.state === 'wrong'
          ? state.system === 'muscles'
            ? 'var(--miss)'
            : 'var(--bad)'
          : 'var(--scan)';
    leaderSvg.style.display = 'block';
    leaderLine.setAttribute('x1', info.x);
    leaderLine.setAttribute('y1', info.y);
    leaderLine.setAttribute('x2', info.labelX);
    leaderLine.setAttribute('y2', info.labelY);
    leaderLine.setAttribute('stroke', color);
    leaderDot.setAttribute('cx', info.x);
    leaderDot.setAttribute('cy', info.y);
    leaderDot.setAttribute('fill', color);

    calloutEl.style.display = 'block';
    calloutEl.style.left = `${info.labelX}px`;
    calloutEl.style.top = `${info.labelY}px`;
    calloutEl.style.borderColor = color;
    calloutEl.querySelector('.callout-name').textContent = labelFor(item, info.side, info.insertionKind);
    calloutEl.querySelector('.callout-latin').textContent = item.latin;
  }

  const scene = new AnatomyScene(canvas, data, {
    onSystemReady({ system, muscleView, source, availableIds }) {
      state.availableIds = availableIds;
      state.modelSource = source;
      if (muscleView) state.muscleView = muscleView;
      if (embedded) {
        postToIOS('systemReady', { system, muscleView: state.muscleView, source, availableIds });
        return;
      }
      resetModeSession();
      render();
    },
    onHover(hit) {
      if (embedded) return;
      if (state.mode !== 'explore') return;
      if (!hit) {
        state.hoveredItem = null;
        state.hoveredSide = null;
        state.hoveredKind = null;
      } else {
        state.hoveredItem = byId(state.system, hit.id);
        state.hoveredSide = hit.side;
        state.hoveredKind = hit.insertionKind || null;
      }
      renderPrompt();
    },
    onPick({ id, side, insertionKind, mesh }) {
      if (embedded) {
        postToIOS('pick', { id, side, insertionKind });
        return;
      }
      const item = byId(state.system, id);
      if (!item) return;

      if (state.mode === 'explore') {
        state.selectedItem = item;
        state.selectedSide = side;
        state.selectedKind = insertionKind || null;
        const pool = getActivePool();
        const idx = pool.findIndex((p) => p.id === id);
        if (idx >= 0) state.exploreIndex = idx;
        scene.clearHighlights();
        scene.highlightById(id, 'selected', mesh);
        render();
        return;
      }

      if (state.awaitingNext || !state.currentTarget) return;
      handleQuizAnswer(item, side, mesh);
    },
    onLeaderUpdate: updateLeader,
  });

  if (embedded) {
    attachIOSCommands(scene);
    const params = new URLSearchParams(window.location.search);
    const initialSystem = params.get('system') === 'muscles' ? 'muscles' : 'bones';
    const initialLang = params.get('lang') === 'gl' ? 'gl' : 'es';
    scene.setLanguage(initialLang);
    await scene.loadSystem(initialSystem);
    postToIOS('ready', { version: '1.0.0' });
    return;
  }

  function getActivePool() {
    const avail = new Set(state.availableIds);
    return (data[state.system] || []).filter(
      (item) => avail.has(item.id) && (state.region === 'all' || item.region === state.region)
    );
  }

  function startTimer() {
    stopTimer();
    state.elapsedSeconds = 0;
    state.timerHandle = setInterval(() => {
      state.elapsedSeconds += 1;
      const el = document.getElementById('stat-time');
      if (el) el.textContent = formatTime(state.elapsedSeconds);
    }, 1000);
  }

  function stopTimer() {
    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
  }

  function resetModeSession() {
    stopTimer();
    scene.clearHighlights();
    scene.applyRegionFilter(state.region);
    state.awaitingNext = false;
    state.feedback = null;
    state.correctCount = 0;
    state.answeredCount = 0;
    state.streak = 0;
    state.elapsedSeconds = 0;
    state.selectedItem = null;
    state.selectedSide = null;
    closeModal();

    const pool = getActivePool();
    if (state.mode === 'explore') {
      state.exploreIndex = 0;
      state.currentTarget = null;
      if (pool[0]) {
        state.selectedItem = pool[0];
        scene.highlightById(pool[0].id, 'selected');
      }
    } else {
      state.queue = shuffle(pool);
      state.totalQuestions = state.queue.length;
      state.currentTarget = state.queue[0] || null;
      startTimer();
    }
    scene.setMode(state.mode);
  }

  function handleQuizAnswer(clickedItem, clickedSide, clickedMesh) {
    const target = state.currentTarget;
    const isCorrect = clickedItem.id === target.id;
    state.answeredCount += 1;

    if (state.mode === 'learn') {
      if (isCorrect) {
        state.correctCount += 1;
        state.streak += 1;
        state.queue.shift();
        scene.clearHighlights();
        scene.highlightById(target.id, 'correct', clickedMesh);
        state.feedback = { type: 'ok', correctItem: target };
        state.awaitingNext = true;
        render();
        setTimeout(() => {
          if (state.mode === 'learn' && state.awaitingNext && state.feedback?.type === 'ok') {
            advanceQuestion();
          }
        }, 720);
      } else {
        state.streak = 0;
        const missed = state.queue.shift();
        // Re-insert 2 to 4 questions later (or at end if queue is shorter)
        const insertAt = Math.min(state.queue.length, 2 + Math.floor(Math.random() * 2));
        state.queue.splice(insertAt, 0, missed);
        scene.clearHighlights();
        scene.highlightMesh(clickedMesh, 'wrong');
        scene.highlightById(target.id, 'correct');
        state.feedback = { type: 'bad', wrongItem: clickedItem, wrongSide: clickedSide, correctItem: target };
        state.awaitingNext = true;
        render();
      }
      return;
    }

    // EXAM mode: no hints, one attempt per structure, save best score locally
    if (isCorrect) {
      state.correctCount += 1;
      state.streak += 1;
    } else {
      state.streak = 0;
    }
    state.queue.shift();
    scene.clearHighlights();
    if (state.queue.length === 0) {
      stopTimer();
      state.currentTarget = null;
      const result = saveBestScore(state.system, state.correctCount, state.totalQuestions);
      render();
      showExamSummary(result);
    } else {
      state.currentTarget = state.queue[0];
      render();
    }
  }

  function advanceQuestion() {
    scene.clearHighlights();
    state.awaitingNext = false;
    state.feedback = null;
    if (state.queue.length === 0) {
      stopTimer();
      state.currentTarget = null;
      const t = I18N[state.lang];
      showExamSummary({ isNew: false, best: getBestScore(state.system), isLearnDone: true, title: t.modeLearn });
      render();
      return;
    }
    state.currentTarget = state.queue[0];
    render();
  }

  function showExamSummary({ isNew, best, isLearnDone = false }) {
    const t = I18N[state.lang];
    const modal = document.getElementById('summary-modal');
    const pct = state.totalQuestions > 0 ? Math.round((state.correctCount / state.totalQuestions) * 100) : 0;
    document.getElementById('modal-title').textContent = isLearnDone ? `${t.modeLearn} · 100%` : t.examDoneTitle;
    document.getElementById('modal-score').textContent = isLearnDone
      ? `${state.totalQuestions}/${state.totalQuestions}`
      : `${state.correctCount}/${state.totalQuestions} (${pct}%)`;
    document.getElementById('modal-time').textContent = formatTime(state.elapsedSeconds);
    const badge = document.getElementById('modal-badge');
    if (!isLearnDone && isNew) {
      badge.textContent = t.examNewBest;
      badge.className = 'pill pill--ok';
      badge.style.display = 'inline-block';
    } else if (!isLearnDone && best) {
      badge.textContent = `${t.examBestRecord}: ${best.score}/${best.total} (${best.pct}%)`;
      badge.className = 'pill';
      badge.style.display = 'inline-block';
    } else {
      badge.style.display = 'none';
    }
    modal.classList.add('open');
  }

  function closeModal() {
    document.getElementById('summary-modal')?.classList.remove('open');
  }

  function navigateExplore(delta) {
    const pool = getActivePool();
    if (!pool.length) return;
    state.exploreIndex = (state.exploreIndex + delta + pool.length) % pool.length;
    const item = pool[state.exploreIndex];
    state.selectedItem = item;
    state.selectedSide = null;
    scene.clearHighlights();
    scene.highlightById(item.id, 'selected');
    scene.focusOnId(item.id);
    render();
  }

  function renderPrompt() {
    const t = I18N[state.lang];
    const eyebrow = document.getElementById('prompt-eyebrow');
    const title = document.getElementById('prompt-name');
    const sub = document.getElementById('prompt-sub');
    const progressFill = document.getElementById('progress-fill');
    const counter = document.getElementById('prompt-counter');
    const feedbackBox = document.getElementById('feedback-box');
    const prevBtn = document.getElementById('btn-prev');
    const nextBtn = document.getElementById('btn-next');

    const regionLabel = state.region === 'all' ? t.allBody : data.regions[state.region]?.[state.lang] || t.allBody;
    const pool = getActivePool();

    if (state.mode === 'explore') {
      eyebrow.textContent = `${t.eyebrowExplore} · ${regionLabel.toUpperCase()}`;
      const shown = state.hoveredItem || state.selectedItem;
      const shownSide = state.hoveredItem ? state.hoveredSide : state.selectedSide;
      const shownKind = state.hoveredItem ? state.hoveredKind : state.selectedKind;
      title.textContent = shown ? labelFor(shown, shownSide, shownKind) : t.explorePrompt;
      sub.textContent = shown ? shown.latin : '';
      const pct = pool.length ? ((state.exploreIndex + 1) / pool.length) * 100 : 0;
      progressFill.style.width = `${pct}%`;
      counter.textContent = pool.length ? `${state.exploreIndex + 1} ${t.of} ${pool.length}` : '0';
      feedbackBox.style.display = 'none';
      prevBtn.disabled = false;
      nextBtn.disabled = false;
      return;
    }

    eyebrow.textContent = `${state.mode === 'learn' ? t.eyebrowLearn : t.eyebrowExam} · ${regionLabel.toUpperCase()}`;
    prevBtn.disabled = true;
    nextBtn.disabled = !state.awaitingNext;

    if (state.currentTarget) {
      title.textContent = `${t.findPrompt}: ${state.currentTarget[state.lang]}`;
      sub.textContent = state.mode === 'learn' ? state.currentTarget.latin : '';
    } else {
      title.textContent = t.examDoneTitle;
      sub.textContent = '';
    }

    const done = state.totalQuestions - state.queue.length;
    const pct = state.totalQuestions ? (done / state.totalQuestions) * 100 : 0;
    progressFill.style.width = `${pct}%`;
    counter.textContent =
      state.mode === 'learn'
        ? `${state.queue.length} ${t.queueLabel}`
        : `${Math.min(done + 1, state.totalQuestions)} ${t.of} ${state.totalQuestions}`;

    if (state.feedback && state.feedback.type === 'bad') {
      feedbackBox.style.display = 'flex';
      feedbackBox.className = 'feedback-box feedback-box--bad';
      feedbackBox.innerHTML = `
        <div>
          <strong>${t.wrongLabel}:</strong> ${labelFor(state.feedback.wrongItem, state.feedback.wrongSide)}
          &nbsp;·&nbsp;
          <strong>${t.correctLabel}:</strong> ${state.feedback.correctItem[state.lang]}
          <span class="feedback-note">${t.requeuedNote}</span>
        </div>
        <button class="btn btn--small btn--primary" id="btn-continue-learn">${t.btnNext} →</button>
      `;
      document.getElementById('btn-continue-learn').onclick = advanceQuestion;
    } else if (state.feedback && state.feedback.type === 'ok') {
      feedbackBox.style.display = 'flex';
      feedbackBox.className = 'feedback-box feedback-box--ok';
      feedbackBox.innerHTML = `<div>✓ <strong>${state.feedback.correctItem[state.lang]}</strong></div>`;
    } else {
      feedbackBox.style.display = 'none';
    }
  }

  function renderRegions() {
    const t = I18N[state.lang];
    const rail = document.getElementById('regions-list');
    const avail = new Set(state.availableIds);
    const activeItems = (data[state.system] || []).filter((x) => avail.has(x.id));
    const counts = new Map();
    for (const item of activeItems) {
      counts.set(item.region, (counts.get(item.region) || 0) + 1);
    }

    const entries = [{ id: 'all', label: t.allBody, count: activeItems.length }];
    for (const [rid, labels] of Object.entries(data.regions)) {
      const c = counts.get(rid) || 0;
      if (c > 0) entries.push({ id: rid, label: labels[state.lang], count: c });
    }

    rail.innerHTML = entries
      .map(
        (e) =>
          `<button class="region-btn ${state.region === e.id ? 'active' : ''}" data-region="${e.id}">
            <span>${e.label}</span>
            <span class="region-count">${e.count}</span>
          </button>`
      )
      .join('');

    rail.querySelectorAll('.region-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.region = btn.dataset.region;
        resetModeSession();
        scene.applyRegionFilter(state.region, true);
        render();
      });
    });
  }

  function render() {
    const t = I18N[state.lang];
    document.body.dataset.system = state.system;
    document.getElementById('brand-title').textContent = state.system === 'bones' ? t.brandBones : t.brandMuscles;
    document.getElementById('label-lang').textContent = t.panelLang;
    document.getElementById('label-system').textContent = t.panelSystem;
    document.getElementById('label-mode').textContent = t.panelMode;
    document.getElementById('label-view').textContent = t.panelView;
    document.getElementById('label-regions').textContent = t.panelRegions;
    document.getElementById('label-records').textContent = t.panelRecords;
    document.getElementById('label-model').textContent = t.panelModel;
    document.getElementById('btn-prev').setAttribute('aria-label', t.btnPrev);
    document.getElementById('btn-next').setAttribute('aria-label', t.btnNext);
    document.getElementById('model-status').textContent =
      state.modelSource === 'glb'
        ? (state.system === 'muscles'
            ? (state.muscleView === 'insertions' ? t.modelGlbInsertions : t.modelGlbMuscles)
            : t.modelGlb)
        : state.modelSource === 'obj'
          ? t.modelObj
          : t.modelProcedural;
    document.getElementById('keys-hint').textContent = t.keysHint;

    const mvBlock = document.getElementById('muscle-view-block');
    const insLegend = document.getElementById('ins-legend');
    mvBlock.style.display = state.system === 'muscles' ? 'block' : 'none';
    insLegend.style.display = (state.system === 'muscles' && state.muscleView === 'insertions') ? 'flex' : 'none';
    document.getElementById('label-muscle-view').textContent = t.panelMuscleView;
    document.getElementById('legend-origin').textContent = t.originLabel;
    document.getElementById('legend-insertion').textContent = t.insertionLabel;
    document.querySelectorAll('button[data-muscle-view]').forEach((b) => {
      b.classList.toggle('active', b.dataset.muscleView === state.muscleView);
      b.textContent = b.dataset.muscleView === 'insertions' ? t.mvInsertions : t.mvMuscles;
    });

    document.getElementById('stat-accuracy-label').textContent = t.statAccuracy;
    document.getElementById('stat-time-label').textContent = t.statTime;
    document.getElementById('stat-streak-label').textContent = state.mode === 'explore' ? t.statBest : t.statStreak;

    const best = getBestScore(state.system);
    const accEl = document.getElementById('stat-accuracy');
    const timeEl = document.getElementById('stat-time');
    const streakEl = document.getElementById('stat-streak');
    const statsWrap = document.getElementById('stats-row');

    if (state.mode === 'explore') {
      statsWrap.classList.add('stats-idle');
      accEl.textContent = best ? `${best.pct}%` : '—';
      timeEl.textContent = '00:00';
      streakEl.textContent = best ? `${best.score}/${best.total}` : '—';
    } else {
      statsWrap.classList.remove('stats-idle');
      const pct = state.answeredCount > 0 ? Math.round((state.correctCount / state.answeredCount) * 100) : 0;
      accEl.textContent = state.answeredCount > 0 ? `${pct}%` : '—';
      timeEl.textContent = formatTime(state.elapsedSeconds);
      streakEl.textContent = String(state.streak);
    }

    // Update segmented controls
    document.querySelectorAll('button[data-lang]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lang === state.lang);
      b.setAttribute('aria-pressed', b.dataset.lang === state.lang ? 'true' : 'false');
    });
    document.querySelectorAll('button[data-system]').forEach((b) => {
      b.classList.toggle('active', b.dataset.system === state.system);
      b.textContent = b.dataset.system === 'bones' ? t.bones : t.muscles;
    });
    document.querySelectorAll('button[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === state.mode);
      b.textContent = b.dataset.mode === 'explore' ? t.modeExplore : b.dataset.mode === 'learn' ? t.modeLearn : t.modeExam;
    });
    document.querySelectorAll('button[data-preset]').forEach((b) => {
      const key = {
        anterior: t.viewFront,
        posterior: t.viewBack,
        right: t.viewRight,
        left: t.viewLeft,
        reset: t.viewReset,
      }[b.dataset.preset];
      if (key) b.textContent = key;
    });

    document.getElementById('modal-restart').textContent = t.btnRestart;
    document.getElementById('modal-close').textContent = t.btnClose;
    document.getElementById('best-bones').textContent = formatBest(getBestScore('bones'));
    document.getElementById('best-muscles').textContent = formatBest(getBestScore('muscles'));
    document.getElementById('best-bones-label').textContent = t.bones;
    document.getElementById('best-muscles-label').textContent = t.muscles;

    // Refresh visible callout text immediately when switching ES/GL
    if (calloutEl.style.display !== 'none' && state.selectedItem) {
      calloutEl.querySelector('.callout-name').textContent = labelFor(state.selectedItem, state.selectedSide);
      calloutEl.querySelector('.callout-latin').textContent = state.selectedItem.latin;
    }

    renderRegions();
    renderPrompt();
  }

  function formatBest(best) {
    return best ? `${best.score}/${best.total} (${best.pct}%)` : '—';
  }

  // Bind UI controls
  document.querySelectorAll('button[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.lang;
      localStorage.setItem(STORAGE_KEYS.lang, state.lang);
      scene.setLanguage(state.lang);
      render();
    });
  });

  document.querySelectorAll('button[data-system]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (state.system === btn.dataset.system) return;
      state.system = btn.dataset.system;
      state.region = 'all';
      state.selectedKind = null;
      await scene.loadSystem(state.system);
    });
  });

  document.querySelectorAll('button[data-muscle-view]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const next = btn.dataset.muscleView;
      if (state.muscleView === next) return;
      state.muscleView = next;
      state.region = 'all';
      state.selectedKind = null;
      await scene.setMuscleView(next);
    });
  });

  document.querySelectorAll('button[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.mode === btn.dataset.mode) return;
      state.mode = btn.dataset.mode;
      resetModeSession();
      render();
    });
  });

  document.querySelectorAll('button[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => scene.setCameraPreset(btn.dataset.preset));
  });

  document.getElementById('btn-prev').addEventListener('click', () => {
    if (state.mode === 'explore') navigateExplore(-1);
  });
  document.getElementById('btn-next').addEventListener('click', () => {
    if (state.mode === 'explore') navigateExplore(1);
    else if (state.awaitingNext) advanceQuestion();
  });

  document.getElementById('modal-restart').addEventListener('click', () => {
    resetModeSession();
    render();
  });
  document.getElementById('modal-close').addEventListener('click', () => {
    state.mode = 'explore';
    resetModeSession();
    render();
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const k = e.key.toLowerCase();
    if (k === 'arrowright' && state.mode === 'explore') navigateExplore(1);
    else if (k === 'arrowleft' && state.mode === 'explore') navigateExplore(-1);
    else if (k === 'r') scene.setCameraPreset('reset');
    else if (k === '1') { state.mode = 'explore'; resetModeSession(); render(); }
    else if (k === '2') { state.mode = 'learn'; resetModeSession(); render(); }
    else if (k === '3') { state.mode = 'exam'; resetModeSession(); render(); }
    else if (k === 'm') {
      state.system = state.system === 'bones' ? 'muscles' : 'bones';
      state.region = 'all';
      state.selectedKind = null;
      scene.loadSystem(state.system);
    } else if (k === 'i' && state.system === 'muscles') {
      state.muscleView = state.muscleView === 'muscles' ? 'insertions' : 'muscles';
      state.region = 'all';
      state.selectedKind = null;
      scene.setMuscleView(state.muscleView);
    } else if (k === 'l') {
      state.lang = state.lang === 'es' ? 'gl' : 'es';
      localStorage.setItem(STORAGE_KEYS.lang, state.lang);
      scene.setLanguage(state.lang);
      render();
    } else if ((k === 'enter' || k === ' ') && state.awaitingNext) {
      e.preventDefault();
      advanceQuestion();
    }
  });

  scene.setLanguage(state.lang);
  await scene.loadSystem(state.system);
}

bootstrap().catch((err) => {
  console.error(err);
  const el = document.getElementById('prompt-name');
  if (el) el.textContent = err.message;
});
