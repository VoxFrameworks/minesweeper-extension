// Classic Minesweeper
// Left-click reveal, right-click toggle flag. Long-press toggles flag on touch.
// First click is always safe (mines placed after the first reveal).

(() => {
  const boardEl = document.getElementById('board');
  const mineCountEl = document.getElementById('mineCount');
  const timerEl = document.getElementById('timer');
  const resetBtn = document.getElementById('resetBtn');
  const startBtn = document.getElementById('start');
  const rowsInput = document.getElementById('rows');
  const colsInput = document.getElementById('cols');
  const minesInput = document.getElementById('mines');

  let rows = 9, cols = 9, mineTotal = 10;
  let board = [];
  let firstClick = true;
  let started = false;
  let timer = null;
  let seconds = 0;
  let remainingMines = 0;
  let gameOver = false;

  // prevent default context menu on board
  document.addEventListener('contextmenu', e => {
    if (e.target.closest('#board')) e.preventDefault();
  });

  function initState() {
    rows = parseInt(rowsInput.value, 10) || 9;
    cols = parseInt(colsInput.value, 10) || 9;
    mineTotal = Math.max(1, Math.min(rows * cols - 1, parseInt(minesInput.value, 10) || 10));
    board = Array.from({length: rows}, () => Array.from({length: cols}, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adj: 0
    })));
    firstClick = true;
    started = false;
    clearInterval(timer);
    timer = null;
    seconds = 0;
    remainingMines = mineTotal;
    gameOver = false;
    render();
    updateHeader();
  }

  function updateHeader() {
    mineCountEl.textContent = String(Math.max(0, remainingMines)).padStart(3, '0');
    timerEl.textContent = String(Math.min(999, seconds)).padStart(3, '0');
  }

  function render() {
    boardEl.innerHTML = '';
    boardEl.style.gridTemplateColumns = `repeat(${cols}, var(--tile-size))`;
    boardEl.style.gridTemplateRows = `repeat(${rows}, var(--tile-size))`;

    for (let r=0; r<rows; r++) {
      for (let c=0; c<cols; c++) {
        const cell = board[r][c];
        const btn = document.createElement('button');
        btn.className = 'tile';
        btn.dataset.r = r;
        btn.dataset.c = c;
        btn.setAttribute('aria-label', `row ${r+1} col ${c+1}`);

        if (cell.revealed) {
          btn.classList.add('revealed');
          if (cell.mine) {
            btn.classList.add('mine','revealed');
            // content via ::after
          } else if (cell.adj > 0) {
            btn.classList.add('number','revealed', numberClass(cell.adj));
            btn.textContent = cell.adj;
          } else {
            btn.textContent = '';
          }
        } else {
          if (cell.flagged) {
            btn.classList.add('flagged');
          } else {
            // hidden / raised look - default
          }
        }

        addHandlers(btn);
        boardEl.appendChild(btn);
      }
    }
  }

  function numberClass(n) {
    const map = ['zero','one','two','three','four','five','six','seven','eight'];
    return map[n] || 'eight';
  }

  function inBounds(r,c){ return r>=0 && r<rows && c>=0 && c<cols; }

  function placeMines(safeR, safeC) {
    // forbid the clicked cell and its neighbors so first click can never be a mine
    const forbidden = new Set();
    for (let dr=-1; dr<=1; dr++) for (let dc=-1; dc<=1; dc++) {
      const rr = safeR + dr, cc = safeC + dc;
      if (inBounds(rr,cc)) forbidden.add(`${rr},${cc}`);
    }

    let placed = 0;
    while (placed < mineTotal) {
      const r = Math.floor(Math.random() * rows);
      const c = Math.floor(Math.random() * cols);
      if (board[r][c].mine) continue;
      if (forbidden.has(`${r},${c}`)) continue;
      board[r][c].mine = true;
      placed++;
    }

    // compute adjacency counts
    for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
      if (board[r][c].mine) continue;
      let cnt = 0;
      for (let dr=-1; dr<=1; dr++) for (let dc=-1; dc<=1; dc++) {
        if (dr===0 && dc===0) continue;
        const rr = r+dr, cc = c+dc;
        if (inBounds(rr,cc) && board[rr][cc].mine) cnt++;
      }
      board[r][c].adj = cnt;
    }
  }

  function revealCell(r,c) {
    if (!inBounds(r,c)) return;
    const cell = board[r][c];
    if (cell.revealed || cell.flagged) return;
    cell.revealed = true;

    if (cell.mine) {
      // hit mine -> reveal all and lose
      gameOver = true;
      revealAllMines();
      endGame(false);
      return;
    }

    // flood fill for zeros
    if (cell.adj === 0) {
      for (let dr=-1; dr<=1; dr++) for (let dc=-1; dc<=1; dc++) {
        if (dr===0 && dc===0) continue;
        const rr = r+dr, cc = c+dc;
        if (inBounds(rr,cc) && !board[rr][cc].revealed) revealCell(rr,cc);
      }
    }
  }

  function revealAllMines() {
    for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
      if (board[r][c].mine) board[r][c].revealed = true;
    }
    render();
    resetBtn.textContent = '😵';
  }

  function checkWin() {
    let unrevealed = 0;
    for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
      if (!board[r][c].revealed) unrevealed++;
    }
    if (unrevealed === mineTotal) {
      gameOver = true;
      // auto-flag mines for show
      for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
        if (board[r][c].mine) board[r][c].flagged = true;
      }
      render();
      endGame(true);
    }
  }

  function endGame(won) {
    clearInterval(timer);
    timer = null;
    resetBtn.textContent = won ? '😎' : '💥';
    started = false;
  }

  function toggleFlag(r,c) {
    if (!inBounds(r,c)) return;
    const cell = board[r][c];
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    remainingMines += cell.flagged ? -1 : 1;
    updateHeader();
    render();
    if (!firstClick) checkWin();
  }

  // chord: if you click a revealed number and adjacent flags equal the number, reveal neighbors
  function chordReveal(r,c) {
    const cell = board[r][c];
    if (!cell || !cell.revealed || cell.adj === 0) return;
    let flagCount = 0;
    for (let dr=-1; dr<=1; dr++) for (let dc=-1; dc<=1; dc++) {
      const rr = r+dr, cc = c+dc;
      if (inBounds(rr,cc) && board[rr][cc].flagged) flagCount++;
    }
    if (flagCount === cell.adj) {
      for (let dr=-1; dr<=1; dr++) for (let dc=-1; dc<=1; dc++) {
        const rr = r+dr, cc = c+dc;
        if (inBounds(rr,cc) && !board[rr][cc].flagged && !board[rr][cc].revealed) {
          revealCell(rr,cc);
        }
      }
      render();
      if (!gameOver) checkWin();
    }
  }

  function onTileClick(ev, tile) {
    if (gameOver) return;
    const r = +tile.dataset.r, c = +tile.dataset.c;

    // left click reveal or chord if revealed number
    if (ev.type === 'click' || ev.type === 'mouseup') {
      if (firstClick) {
        // place mines now, safe zone around first click
        placeMines(r,c);
        firstClick = false;
        started = true;
        timer = setInterval(() => { seconds++; updateHeader(); }, 1000);
      }

      const cell = board[r][c];
      if (cell.revealed && cell.adj > 0) {
        chordReveal(r,c);
      } else {
        revealCell(r,c);
        if (!gameOver) checkWin();
      }
      render();
    }
  }

  function onTileRightClick(ev, tile) {
    ev.preventDefault();
    if (gameOver) return;
    const r = +tile.dataset.r, c = +tile.dataset.c;
    if (firstClick) {
      // allow flagging before first click; mines not placed yet
    }
    toggleFlag(r,c);
  }

  // add handlers including long-press support for touch
  function addHandlers(tile) {
    let longPressTimer = null;

    const startLong = (e) => {
      if (gameOver) return;
      longPressTimer = setTimeout(() => {
        onTileRightClick(e, tile);
      }, 600);
    };
    const cancelLong = () => {
      if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    };

    tile.onmousedown = (e) => {
      if (e.button === 2) { onTileRightClick(e,tile); return; }
      startLong(e);
    };
    tile.onmouseup = (e) => {
      if (longPressTimer) {
        // short press -> reveal
        cancelLong();
        onTileClick(e, tile);
      } else {
        // long press already triggered flag
      }
    };
    tile.onmouseleave = cancelLong;

    tile.ontouchstart = (e) => startLong(e);
    tile.ontouchend = (e) => {
      if (longPressTimer) {
        cancelLong();
        onTileClick(e, tile);
      } else {
        // long-press handled
      }
    };

    tile.onclick = (e) => {
      if (e.button === 0) onTileClick(e, tile);
    };
    tile.oncontextmenu = (e) => onTileRightClick(e, tile);

    // keyboard support: Enter or Space to reveal, F to flag
    tile.onkeydown = (e) => {
      const r = +tile.dataset.r, c = +tile.dataset.c;
      if (e.key === 'f' || e.key === 'F') {
        toggleFlag(r,c);
        e.preventDefault();
      } else if (e.key === 'Enter' || e.key === ' ') {
        onTileClick(e, tile);
        e.preventDefault();
      }
    };
  }
document.addEventListener('keydown', keyDown);

function keyDown(event) {
        if (event.keyCode == 27) {
            window.location.href = "../index.html"
    }
}
  // wire up buttons
  resetBtn.addEventListener('click', () => initState());
  startBtn.addEventListener('click', () => initState());

  // initialize
  initState();
})();