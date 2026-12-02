(() => {
  'use strict';

  const STORAGE_KEY = 'connect_food_travel_60tiles_v1';

  const FOOD_ICONS = [
    '🍔', '🍕', '🌭', '🌮', '🍟', '🥪', '🍗', '🌯',
    '🍣', '🍜', '🍲', '🍙', '🍤', '🍱', '🥠', '🍛',
    '🍰', '🍩', '🍦', '🍫', '🧁', '🧇', '🍪', '🍮',
    '🍎', '🍌', '🍓', '🍉', '🍊', '🍇', '🍍', '🥝',
    '🍿', '🥞', '🥓', '🧀', '🥨', '🥗', '🥣', '🍘'
  ];

  const BACKGROUNDS = [
    { id: 'forest', name: 'Green Forest', url: 'https://images.unsplash.com/photo-1542273917363-3b1817f69a2d?auto=format&fit=crop&w=1200&q=80' },
    { id: 'mountain', name: 'Mountain View', url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80' },
    { id: 'beach', name: 'Beach Paradise', url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80' }
  ];

  const BOARD_STYLES = [
    { id: 'classic', name: 'Classic Wood', bg: '#8B5A2B' },
    { id: 'dark', name: 'Dark Walnut', bg: '#3b220f' }
  ];

  function buildLevels() {
    const list = [];
    for (let id = 1; id <= 100; id++) {
      let rows = 10, cols = 6;
      let tier = 'Extreme Beginner';

      if (id > 15 && id <= 30) { rows = 10; cols = 8; tier = 'Hard'; }
      else if (id > 30 && id <= 60) { rows = 10; cols = 10; tier = 'Expert'; }
      else if (id > 60) { rows = 12; cols = 10; tier = 'Master Legendary'; }

      list.push({ id, rows, cols, timeLimit: 900, coins: 30 + id * 2, tier });
    }
    return list;
  }

  const LEVELS = buildLevels();

  function getDefaultState() {
    return {
      coins: 200,
      highScore: 0,
      unlockedLevel: 1,
      completedLevels: {},
      selectedBg: 'forest',
      selectedBoard: 'classic',
      daily: { lastClaim: '', streak: 0 },
      settings: { sound: true, vibration: true }
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...getDefaultState(), ...JSON.parse(raw) } : getDefaultState();
    } catch {
      return getDefaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  let audioCtx = null;
  function playTone(freq, type = 'sine', duration = 0.1, gainVal = 0.1) {
    if (!state.settings.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {}
  }

  let session = {
    levelId: 1,
    rows: 10,
    cols: 6,
    timeLimit: 900,
    timeLeft: 900,
    coinsReward: 40,
    grid: [],
    selected: null,
    timerId: null,
    status: 'playing'
  };

  const screens = {
    home: document.getElementById('homeScreen'),
    levels: document.getElementById('levelsScreen'),
    game: document.getElementById('gameScreen'),
    shop: document.getElementById('shopScreen')
  };

  function switchScreen(name) {
    stopTimer();
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
    updateHeaderUI();
  }

  function updateHeaderUI() {
    document.getElementById('coinBalanceDisplay').textContent = state.coins;
    document.getElementById('highScoreDisplay').textContent = state.highScore;
    const lvl = state.unlockedLevel;
    document.getElementById('userLevelBadge').textContent = `LVL ${lvl}`;
    const info = LEVELS[Math.min(lvl - 1, 99)];
    document.getElementById('userTierText').textContent = info.tier;
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.add('hidden'), 2400);
  }

  function applyBackground() {
    const bgObj = BACKGROUNDS.find(b => b.id === state.selectedBg) || BACKGROUNDS[0];
    document.getElementById('bgContainer').style.backgroundImage = `url('${bgObj.url}')`;
  }

  function startLevel(id) {
    const cfg = LEVELS[id - 1];
    session = {
      levelId: cfg.id,
      rows: cfg.rows,
      cols: cfg.cols,
      timeLimit: cfg.timeLimit,
      timeLeft: cfg.timeLimit,
      coinsReward: cfg.coins,
      grid: generateSolvableGrid(cfg.rows, cfg.cols),
      selected: null,
      timerId: null,
      status: 'playing'
    };

    document.getElementById('gameLevelBadge').textContent = `LEVEL ${cfg.id} (${cfg.tier})`;
    switchScreen('game');
    renderGameBoard();
    startTimer();
  }

  function generateSolvableGrid(rows, cols) {
    const totalCells = rows * cols;
    const iconsSubset = [...FOOD_ICONS].sort(() => 0.5 - Math.random());
    
    let flat = [];
    const pairsNeeded = totalCells / 2;
    for (let i = 0; i < pairsNeeded; i++) {
      const icon = iconsSubset[i % iconsSubset.length];
      flat.push(icon, icon);
    }
    flat.sort(() => 0.5 - Math.random());

    const grid = [];
    for (let r = 0; r < rows; r++) {
      grid.push(flat.slice(r * cols, (r + 1) * cols));
    }
    return grid;
  }

  function startTimer() {
    stopTimer();
    const fill = document.getElementById('timerBarFill');
    const display = document.getElementById('gameTimerDisplay');

    session.timerId = setInterval(() => {
      if (session.status !== 'playing') return;
      session.timeLeft--;
      const pct = (session.timeLeft / session.timeLimit) * 100;
      fill.style.width = `${Math.max(0, pct)}%`;
      display.textContent = `${Math.floor(session.timeLeft / 60)}:${String(session.timeLeft % 60).padStart(2, '0')}`;

      if (session.timeLeft <= 0) handleLose();
    }, 1000);
  }

  function stopTimer() {
    if (session.timerId) { clearInterval(session.timerId); session.timerId = null; }
  }

  function renderGameBoard() {
    const board = document.getElementById('puzzleBoard');
    board.style.gridTemplateColumns = `repeat(${session.cols}, 1fr)`;
    board.style.gridTemplateRows = `repeat(${session.rows}, 1fr)`;
    board.innerHTML = '';

    const boardStyle = BOARD_STYLES.find(b => b.id === state.selectedBoard) || BOARD_STYLES[0];
    board.parentElement.style.backgroundColor = boardStyle.bg;

    for (let r = 0; r < session.rows; r++) {
      for (let c = 0; c < session.cols; c++) {
        const val = session.grid[r][c];
        const tile = document.createElement('div');
        tile.className = `food-tile ${val === null ? 'hidden-tile' : ''}`;
        tile.textContent = val || '';
        tile.dataset.r = r;
        tile.dataset.c = c;
        tile.addEventListener('click', () => handleTileClick(r, c));
        board.appendChild(tile);
      }
    }
  }

  function handleTileClick(r, c) {
    if (session.status !== 'playing' || session.grid[r][c] === null) return;
    playTone(500, 'sine', 0.06, 0.08);

    if (!session.selected) {
      session.selected = { r, c };
      highlightSelection();
      return;
    }

    const prev = session.selected;
    if (prev.r === r && prev.c === c) {
      session.selected = null;
      highlightSelection();
      return;
    }

    if (session.grid[prev.r][prev.c] === session.grid[r][c]) {
      const path = findPath(prev, { r, c });
      if (path) {
        drawLinePath(path);
        playTone(720, 'triangle', 0.15, 0.15);

        session.grid[prev.r][prev.c] = null;
        session.grid[r][c] = null;
        session.selected = null;

        setTimeout(() => {
          clearLinePath();
          renderGameBoard();
          checkWinCondition();
        }, 180);
        return;
      }
    }

    session.selected = { r, c };
    highlightSelection();
  }

  function highlightSelection() {
    document.querySelectorAll('.food-tile').forEach(t => {
      const r = Number(t.dataset.r), c = Number(t.dataset.c);
      if (session.selected && session.selected.r === r && session.selected.c === c) {
        t.classList.add('selected');
      } else {
        t.classList.remove('selected');
      }
    });
  }

  function isEmpty(r, c) {
    if (r < 0 || r >= session.rows || c < 0 || c >= session.cols) return true;
    return session.grid[r][c] === null;
  }

  function findPath(p1, p2) {
    if (checkDirectLine(p1, p2)) return [p1, p2];

    const b1 = { r: p1.r, c: p2.c };
    if (isEmpty(b1.r, b1.c) && checkDirectLine(p1, b1) && checkDirectLine(b1, p2)) return [p1, b1, p2];

    const b2 = { r: p2.r, c: p1.c };
    if (isEmpty(b2.r, b2.c) && checkDirectLine(p1, b2) && checkDirectLine(b2, p2)) return [p1, b2, p2];

    for (let c = -1; c <= session.cols; c++) {
      const t1 = { r: p1.r, c }, t2 = { r: p2.r, c };
      if ((c === -1 || c === session.cols || isEmpty(t1.r, t1.c)) &&
          (c === -1 || c === session.cols || isEmpty(t2.r, t2.c)) &&
          checkDirectLine(p1, t1) && checkDirectLine(t1, t2) && checkDirectLine(t2, p2)) {
        return [p1, t1, t2, p2];
      }
    }

    for (let r = -1; r <= session.rows; r++) {
      const t1 = { r, c: p1.c }, t2 = { r, c: p2.c };
      if ((r === -1 || r === session.rows || isEmpty(t1.r, t1.c)) &&
          (r === -1 || r === session.rows || isEmpty(t2.r, t2.c)) &&
          checkDirectLine(p1, t1) && checkDirectLine(t1, t2) && checkDirectLine(t2, p2)) {
        return [p1, t1, t2, p2];
      }
    }
    return null;
  }

  function checkDirectLine(p1, p2) {
    if (p1.r !== p2.r && p1.c !== p2.c) return false;
    if (p1.r === p2.r) {
      for (let c = Math.min(p1.c, p2.c) + 1; c < Math.max(p1.c, p2.c); c++) {
        if (!isEmpty(p1.r, c)) return false;
      }
      return true;
    }
    if (p1.c === p2.c) {
      for (let r = Math.min(p1.r, p2.r) + 1; r < Math.max(p1.r, p2.r); r++) {
        if (!isEmpty(r, p1.c)) return false;
      }
      return true;
    }
    return false;
  }

  function drawLinePath(points) {
    const svg = document.getElementById('lineCanvas');
    const board = document.getElementById('puzzleBoard');
    svg.innerHTML = '';
    const rect = board.getBoundingClientRect();
    const cellW = rect.width / session.cols, cellH = rect.height / session.rows;

    const coords = points.map(p => ({ x: (p.c + 0.5) * cellW, y: (p.r + 0.5) * cellH }));
    let pathData = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 1; i < coords.length; i++) pathData += ` L ${coords[i].x} ${coords[i].y}`;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathData);
    path.setAttribute('stroke', '#00f5d4');
    path.setAttribute('stroke-width', '4');
    path.setAttribute('fill', 'none');
    svg.appendChild(path);
  }

  function clearLinePath() { document.getElementById('lineCanvas').innerHTML = ''; }

  function checkWinCondition() {
    for (let r = 0; r < session.rows; r++) {
      for (let c = 0; c < session.cols; c++) {
        if (session.grid[r][c] !== null) return;
      }
    }
    handleWin();
  }

  function handleWin() {
    session.status = 'won';
    stopTimer();
    playTone(880, 'triangle', 0.2, 0.2);

    state.coins += session.coinsReward;
    if (session.levelId === state.unlockedLevel && state.unlockedLevel < 100) state.unlockedLevel++;
    if (state.coins > state.highScore) state.highScore = state.coins;
    state.completedLevels[session.levelId] = { stars: 3 };
    saveState();
    updateHeaderUI();

    document.getElementById('winCoins').textContent = `+${session.coinsReward} Coins`;
    document.getElementById('winModal').classList.remove('hidden');
  }

  function handleLose() {
    session.status = 'lost';
    stopTimer();
    document.getElementById('loseModal').classList.remove('hidden');
  }

  document.getElementById('restartBtn').onclick = () => startLevel(session.levelId);
  document.getElementById('pauseBtn').onclick = () => { session.status = 'paused'; document.getElementById('pauseOverlay').classList.remove('hidden'); };
  document.getElementById('resumeBtn').onclick = () => { session.status = 'playing'; document.getElementById('pauseOverlay').classList.add('hidden'); };
  document.getElementById('pauseRestart').onclick = () => { document.getElementById('pauseOverlay').classList.add('hidden'); startLevel(session.levelId); };
  document.getElementById('pauseHome').onclick = () => { document.getElementById('pauseOverlay').classList.add('hidden'); switchScreen('home'); };

  document.getElementById('shuffleBtn').onclick = () => {
    if (state.coins < 20) { showToast('❌ Tangalar yetarli emas!'); return; }
    state.coins -= 20; saveState(); updateHeaderUI();
    let tiles = [];
    for (let r = 0; r < session.rows; r++) for (let c = 0; c < session.cols; c++) if (session.grid[r][c] !== null) tiles.push(session.grid[r][c]);
    tiles.sort(() => 0.5 - Math.random());
    let idx = 0;
    for (let r = 0; r < session.rows; r++) for (let c = 0; c < session.cols; c++) if (session.grid[r][c] !== null) session.grid[r][c] = tiles[idx++];
    renderGameBoard();
    showToast('🔀 Aralashtirildi!');
  };

  document.getElementById('hintBtn').onclick = () => {
    if (state.coins < 10) { showToast('❌ Tangalar yetarli emas!'); return; }
    state.coins -= 10; saveState(); updateHeaderUI();
    showToast('💡 Maslahat berildi!');
  };

  function renderLevelsGrid() {
    const grid = document.getElementById('levelsGrid');
    grid.innerHTML = '';
    LEVELS.forEach(lvl => {
      const unlocked = lvl.id <= state.unlockedLevel;
      const comp = state.completedLevels[lvl.id];
      const cell = document.createElement('button');
      cell.className = `level-cell ${unlocked ? 'unlocked' : 'locked'}`;
      cell.innerHTML = `<span>${lvl.id}</span><span class="level-stars-mini">${comp ? '★★★' : ''}</span>`;
      if (unlocked) cell.onclick = () => startLevel(lvl.id);
      grid.appendChild(cell);
    });
  }

  document.getElementById('playBtn').onclick = () => startLevel(state.unlockedLevel);
  document.getElementById('levelsBtn').onclick = () => { renderLevelsGrid(); switchScreen('levels'); };
  document.getElementById('bgMenuBtn').onclick = () => {
    const grid = document.getElementById('bgGrid'); grid.innerHTML = '';
    BACKGROUNDS.forEach(bg => {
      const card = document.createElement('div'); card.className = 'bg-option-card'; card.textContent = bg.name;
      card.onclick = () => { state.selectedBg = bg.id; saveState(); applyBackground(); document.getElementById('bgModal').classList.add('hidden'); };
      grid.appendChild(card);
    });
    document.getElementById('bgModal').classList.remove('hidden');
  };

  document.querySelectorAll('.back-home').forEach(b => b.onclick = () => switchScreen('home'));
  document.getElementById('gameBackBtn').onclick = () => switchScreen('home');
  document.querySelectorAll('.close-modal').forEach(b => b.onclick = (e) => document.getElementById(e.currentTarget.dataset.modal).classList.add('hidden'));

  document.getElementById('nextLevelBtn').onclick = () => {
    document.getElementById('winModal').classList.add('hidden');
    if (session.levelId < 100) startLevel(session.levelId + 1); else switchScreen('home');
  };
  document.getElementById('winHomeBtn').onclick = () => { document.getElementById('winModal').classList.add('hidden'); switchScreen('home'); };
  document.getElementById('loseRetryBtn').onclick = () => { document.getElementById('loseModal').classList.add('hidden'); startLevel(session.levelId); };
  document.getElementById('loseHomeBtn').onclick = () => { document.getElementById('loseModal').classList.add('hidden'); switchScreen('home'); };

  applyBackground();
  updateHeaderUI();
})();