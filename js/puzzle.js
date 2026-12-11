// Solar Conduit Altar 5x5 Grid Puzzle

const BASE_PORTS = {
  straight: [1, 0, 1, 0], // N, E, S, W
  corner: [1, 1, 0, 0],   // N, E
  tee: [1, 1, 0, 1],      // N, E, W
  cross: [1, 1, 1, 1],
  core: [1, 1, 1, 1],
  seal: [1, 1, 1, 1],
};

// Rotates [N, E, S, W] clockwise `rot` times (0..3)
function getRotatedPorts(type, rot) {
  const base = BASE_PORTS[type] || [0, 0, 0, 0];
  const r = ((rot % 4) + 4) % 4;
  return [
    base[(0 - r + 4) % 4], // N
    base[(1 - r + 4) % 4], // E
    base[(2 - r + 4) % 4], // S
    base[(3 - r + 4) % 4], // W
  ];
}

const TEMPLATES = [
  // Layout A: 5x5 grid types
  [
    ['corner', 'corner', 'seal_top', 'straight', 'corner'],
    ['straight', 'corner', 'corner', 'tee', 'straight'],
    ['corner', 'tee', 'core', 'corner', 'corner'],
    ['corner', 'straight', 'tee', 'corner', 'straight'],
    ['seal_bl', 'straight', 'corner', 'corner', 'seal_br'],
  ],
  // Layout B
  [
    ['corner', 'straight', 'seal_top', 'corner', 'corner'],
    ['tee', 'corner', 'corner', 'corner', 'straight'],
    ['straight', 'corner', 'core', 'tee', 'corner'],
    ['corner', 'corner', 'straight', 'corner', 'corner'],
    ['seal_bl', 'tee', 'straight', 'corner', 'seal_br'],
  ],
];

// Solution rotations for Layout A & B so scrambling guarantees un-solved start
const SOLUTION_HINTS = [
  {
    '0,1': 1, '1,1': 0, '1,2': 2, '3,2': 0, '3,1': 1, '3,0': 1, '3,3': 2, '4,3': 0,
  },
  {
    '2,3': 3, '1,3': 2, '1,2': 0, '3,3': 0, '3,4': 2, '2,1': 1, '3,1': 3, '3,0': 1,
  },
];

export class SolarPuzzle {
  constructor({ gridEl, sealTopEl, sealBlEl, sealBrEl, onTileRotate, onSolved }) {
    this.gridEl = gridEl;
    this.sealTopEl = sealTopEl;
    this.sealBlEl = sealBlEl;
    this.sealBrEl = sealBrEl;
    this.onTileRotate = onTileRotate;
    this.onSolved = onSolved;

    this.rows = 5;
    this.cols = 5;
    this.templateIdx = 0;
    this.tiles = [];
    this.solved = false;

    this.generate(0);
  }

  generate(templateIdx = Math.floor(Math.random() * TEMPLATES.length)) {
    this.templateIdx = templateIdx % TEMPLATES.length;
    this.solved = false;
    const layout = TEMPLATES[this.templateIdx];
    const sol = SOLUTION_HINTS[this.templateIdx];

    this.tiles = [];
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        const raw = layout[r][c];
        let kind = raw;
        let sealRole = null;
        let fixed = false;

        if (raw === 'core') {
          fixed = true;
        } else if (raw.startsWith('seal_')) {
          kind = 'seal';
          sealRole = raw;
          fixed = true;
        }

        // Scramble rotatable tiles away from their solution orientation
        let rot = 0;
        if (!fixed) {
          const key = `${r},${c}`;
          if (sol[key] !== undefined) {
            rot = (sol[key] + 1 + Math.floor(Math.random() * 3)) % 4;
          } else {
            rot = Math.floor(Math.random() * 4);
          }
        }

        row.push({ r, c, kind, sealRole, fixed, rot, energized: false });
      }
      this.tiles.push(row);
    }

    this._evaluateFlow();
    // Ensure not accidentally solved on generation
    if (this.solved) {
      this.tiles[1][2].rot = (this.tiles[1][2].rot + 1) % 4;
      this.solved = false;
      this._evaluateFlow();
    }
    this._render();
  }

  rotateTile(r, c) {
    if (this.solved) return;
    const tile = this.tiles[r]?.[c];
    if (!tile || tile.fixed) return;

    tile.rot = (tile.rot + 1) % 4;
    if (this.onTileRotate) this.onTileRotate();

    const litCount = this._evaluateFlow();
    this._render();

    if (litCount === 3 && !this.solved) {
      this.solved = true;
      setTimeout(() => {
        if (this.onSolved) this.onSolved();
      }, 360);
    }
  }

  _evaluateFlow() {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.tiles[r][c].energized = false;
      }
    }

    // BFS from center Sun Core (2,2)
    const queue = [{ r: 2, c: 2 }];
    this.tiles[2][2].energized = true;

    const dirs = [
      { dr: -1, dc: 0, idx: 0, opp: 2 }, // N
      { dr: 0, dc: 1, idx: 1, opp: 3 },  // E
      { dr: 1, dc: 0, idx: 2, opp: 0 },  // S
      { dr: 0, dc: -1, idx: 3, opp: 1 }, // W
    ];

    while (queue.length > 0) {
      const curr = queue.shift();
      const tile = this.tiles[curr.r][curr.c];
      const ports = getRotatedPorts(tile.kind, tile.rot);

      for (const d of dirs) {
        if (!ports[d.idx]) continue;
        const nr = curr.r + d.dr;
        const nc = curr.c + d.dc;
        if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;

        const next = this.tiles[nr][nc];
        if (next.energized) continue;
        const nextPorts = getRotatedPorts(next.kind, next.rot);
        if (nextPorts[d.opp]) {
          next.energized = true;
          queue.push({ r: nr, c: nc });
        }
      }
    }

    const topLit = this.tiles[0][2].energized;
    const blLit = this.tiles[4][0].energized;
    const brLit = this.tiles[4][4].energized;

    this.sealTopEl.classList.toggle('lit', topLit);
    this.sealBlEl.classList.toggle('lit', blLit);
    this.sealBrEl.classList.toggle('lit', brLit);

    return (topLit ? 1 : 0) + (blLit ? 1 : 0) + (brLit ? 1 : 0);
  }

  _buildTileSVG(tile) {
    const strokeColor = tile.energized ? '#ffd97d' : '#655c78';
    const glowFilter = tile.energized ? 'drop-shadow(0 0 5px #f5b041)' : 'none';

    if (tile.kind === 'core') {
      return `
        <svg viewBox="0 0 100 100" style="filter: drop-shadow(0 0 8px #f5b041)">
          <line x1="50" y1="0" x2="50" y2="100" stroke="#ffd97d" stroke-width="14" stroke-linecap="round" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="#ffd97d" stroke-width="14" stroke-linecap="round" />
          <circle cx="50" cy="50" r="24" fill="#f5b041" stroke="#fff4cc" stroke-width="4" />
          <circle cx="50" cy="50" r="10" fill="#fff9e2" />
        </svg>
        <span class="tile-badge">CORE</span>
      `;
    }

    if (tile.kind === 'seal') {
      const fill = tile.energized ? '#ffd97d' : '#3e3552';
      const ring = tile.energized ? '#fff5d4' : '#7b7194';
      return `
        <svg viewBox="0 0 100 100" style="filter:${glowFilter}">
          <line x1="50" y1="0" x2="50" y2="100" stroke="${strokeColor}" stroke-width="10" />
          <line x1="0" y1="50" x2="100" y2="50" stroke="${strokeColor}" stroke-width="10" />
          <polygon points="50,14 82,50 50,86 18,50" fill="${fill}" stroke="${ring}" stroke-width="4" />
        </svg>
        <span class="tile-badge">SEAL</span>
      `;
    }

    let paths = '';
    if (tile.kind === 'straight') {
      paths = `<line x1="50" y1="0" x2="50" y2="100" stroke="${strokeColor}" stroke-width="16" stroke-linecap="round" />`;
    } else if (tile.kind === 'corner') {
      paths = `<path d="M50 0 L50 50 L100 50" fill="none" stroke="${strokeColor}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" />`;
    } else if (tile.kind === 'tee') {
      paths = `
        <line x1="0" y1="50" x2="100" y2="50" stroke="${strokeColor}" stroke-width="16" stroke-linecap="round" />
        <line x1="50" y1="50" x2="50" y2="0" stroke="${strokeColor}" stroke-width="16" stroke-linecap="round" />
      `;
    }

    return `
      <svg viewBox="0 0 100 100" style="transform: rotate(${tile.rot * 90}deg); filter:${glowFilter}">
        ${paths}
        <circle cx="50" cy="50" r="9" fill="${tile.energized ? '#fff3c4' : '#7d7494'}" />
      </svg>
    `;
  }

  _render() {
    this.gridEl.innerHTML = '';
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const tile = this.tiles[r][c];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'puzzle-tile';
        if (tile.fixed) btn.classList.add('tile-fixed');
        if (tile.energized) btn.classList.add('energized');
        btn.innerHTML = this._buildTileSVG(tile);
        if (!tile.fixed) {
          btn.addEventListener('click', () => this.rotateTile(r, c));
        }
        this.gridEl.appendChild(btn);
      }
    }
  }
}
