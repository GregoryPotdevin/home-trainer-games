import {
  BOARD_COLS,
  BOARD_ROWS,
  I_KICKS_CW,
  JLSTZ_KICKS_CW,
  TETROMINO_SHAPES,
  TETROMINO_TYPES,
  type CellOffset,
  type SmartSlotIndex,
  type TetrominoType,
} from './constants';

export type BoardGrid = (TetrominoType | null)[][];

export interface ActivePiece {
  type: TetrominoType;
  rotation: number;
  col: number;
  row: number;
}

export interface SmartPlacement {
  slotIndex: SmartSlotIndex;
  rotation: number;
  col: number;
  landingRow: number;
  centerX: number;
  score: number;
  expectedLines: number;
  isTopPick: boolean;
  cells: CellOffset[];
}

export function createEmptyBoard(): BoardGrid {
  const grid: BoardGrid = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    grid.push(new Array<TetrominoType | null>(BOARD_COLS).fill(null));
  }
  return grid;
}

/** 7-bag shuffled queue for fair, balanced Tetris piece sequences */
export class PieceBagQueue {
  private bag: TetrominoType[] = [];
  private upcoming: TetrominoType[] = [];

  constructor() {
    this.reset();
  }

  reset(): void {
    this.bag = [];
    this.upcoming = [];
    this.refill(6);
  }

  private refill(minCount: number): void {
    while (this.upcoming.length < minCount) {
      if (this.bag.length === 0) {
        this.bag = [...TETROMINO_TYPES];
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = this.bag[i];
          this.bag[i] = this.bag[j];
          this.bag[j] = tmp;
        }
      }
      const next = this.bag.pop();
      if (next) this.upcoming.push(next);
    }
  }

  pop(): TetrominoType {
    this.refill(5);
    const piece = this.upcoming.shift() ?? 'T';
    this.refill(5);
    return piece;
  }

  peek(count: number): TetrominoType[] {
    this.refill(count + 1);
    return this.upcoming.slice(0, count);
  }
}

export function getPieceCells(
  type: TetrominoType,
  rotation: number,
  col: number,
  row: number,
): CellOffset[] {
  const shape = TETROMINO_SHAPES[type][((rotation % 4) + 4) % 4];
  return shape.map((offset) => ({
    x: col + offset.x,
    y: row + offset.y,
  }));
}

export function isValidPosition(
  grid: BoardGrid,
  type: TetrominoType,
  rotation: number,
  col: number,
  row: number,
): boolean {
  const shape = TETROMINO_SHAPES[type][((rotation % 4) + 4) % 4];
  for (let i = 0; i < shape.length; i++) {
    const cx = col + shape[i].x;
    const cy = row + shape[i].y;
    if (cx < 0 || cx >= BOARD_COLS || cy < 0) return false;
    if (cy < BOARD_ROWS && grid[cy][cx] !== null) return false;
  }
  return true;
}

export function getSpawnOrigin(type: TetrominoType): { col: number; row: number } {
  if (type === 'I') {
    return { col: 3, row: BOARD_ROWS - 3 };
  }
  if (type === 'O') {
    return { col: 3, row: BOARD_ROWS - 3 };
  }
  return { col: 3, row: BOARD_ROWS - 3 };
}

export function getLandingRow(
  grid: BoardGrid,
  type: TetrominoType,
  rotation: number,
  col: number,
  startRow: number,
): number {
  let r = startRow;
  while (isValidPosition(grid, type, rotation, col, r - 1)) {
    r--;
  }
  return r;
}

export function tryRotateCW(grid: BoardGrid, piece: ActivePiece): ActivePiece | null {
  if (piece.type === 'O') {
    return { ...piece };
  }
  const nextRot = (piece.rotation + 1) % 4;
  const kicks = piece.type === 'I' ? I_KICKS_CW[piece.rotation] : JLSTZ_KICKS_CW[piece.rotation];
  for (let i = 0; i < kicks.length; i++) {
    const k = kicks[i];
    const nc = piece.col + k.x;
    const nr = piece.row + k.y;
    if (isValidPosition(grid, piece.type, nextRot, nc, nr)) {
      return {
        type: piece.type,
        rotation: nextRot,
        col: nc,
        row: nr,
      };
    }
  }
  return null;
}

export function lockPieceToBoard(grid: BoardGrid, piece: ActivePiece): void {
  const cells = getPieceCells(piece.type, piece.rotation, piece.col, piece.row);
  for (let i = 0; i < cells.length; i++) {
    const { x, y } = cells[i];
    if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
      grid[y][x] = piece.type;
    }
  }
}

export function findCompletedRows(grid: BoardGrid): number[] {
  const rows: number[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    let full = true;
    for (let c = 0; c < BOARD_COLS; c++) {
      if (grid[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) rows.push(r);
  }
  return rows;
}

export function removeRowsFromBoard(grid: BoardGrid, rowsToClear: readonly number[]): void {
  if (rowsToClear.length === 0) return;
  const clearSet = new Set(rowsToClear);
  const remaining: (TetrominoType | null)[][] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    if (!clearSet.has(r)) {
      remaining.push(grid[r]);
    }
  }
  while (remaining.length < BOARD_ROWS) {
    remaining.push(new Array<TetrominoType | null>(BOARD_COLS).fill(null));
  }
  for (let r = 0; r < BOARD_ROWS; r++) {
    grid[r] = remaining[r];
  }
}

export function getStackHeight(grid: BoardGrid): number {
  for (let r = BOARD_ROWS - 1; r >= 0; r--) {
    for (let c = 0; c < BOARD_COLS; c++) {
      if (grid[r][c] !== null) return r + 1;
    }
  }
  return 0;
}

export function isBoardEmpty(grid: BoardGrid): boolean {
  for (let c = 0; c < BOARD_COLS; c++) {
    if (grid[0][c] !== null) return false;
  }
  return getStackHeight(grid) === 0;
}

/**
 * Evaluates a candidate placement using a clean Dellacherie / El-Tetris heuristic:
 * strongly rewards line clears and flat clean surfaces while avoiding holes & spires.
 */
interface RawCandidate {
  rotation: number;
  col: number;
  landingRow: number;
  centerX: number;
  score: number;
  expectedLines: number;
  cells: CellOffset[];
}

function evaluateCandidate(
  grid: BoardGrid,
  type: TetrominoType,
  rotation: number,
  col: number,
  landingRow: number,
): RawCandidate {
  const cells = getPieceCells(type, rotation, col, landingRow);

  // Build lightweight boolean occupancy copy (20x10 = 200 booleans)
  const occ: boolean[][] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const rowArr = new Array<boolean>(BOARD_COLS);
    for (let c = 0; c < BOARD_COLS; c++) {
      rowArr[c] = grid[r][c] !== null;
    }
    occ.push(rowArr);
  }

  let sumX = 0;
  let sumY = 0;
  let maxPlacedY = 0;
  for (let i = 0; i < cells.length; i++) {
    const { x, y } = cells[i];
    sumX += x;
    sumY += y;
    if (y > maxPlacedY) maxPlacedY = y;
    if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
      occ[y][x] = true;
    }
  }

  // Count completed lines & build compacted occupancy
  const keptRows: boolean[][] = [];
  let expectedLines = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    let full = true;
    for (let c = 0; c < BOARD_COLS; c++) {
      if (!occ[r][c]) {
        full = false;
        break;
      }
    }
    if (full) {
      expectedLines++;
    } else {
      keptRows.push(occ[r]);
    }
  }
  while (keptRows.length < BOARD_ROWS) {
    keptRows.push(new Array<boolean>(BOARD_COLS).fill(false));
  }

  // Column heights, holes, covered cells, bumpiness, wells
  const colHeights = new Array<number>(BOARD_COLS).fill(0);
  let aggregateHeight = 0;
  let holes = 0;
  let holeDepth = 0;

  for (let c = 0; c < BOARD_COLS; c++) {
    let top = 0;
    for (let r = BOARD_ROWS - 1; r >= 0; r--) {
      if (keptRows[r][c]) {
        top = r + 1;
        break;
      }
    }
    colHeights[c] = top;
    aggregateHeight += top;

    let blocksAbove = 0;
    for (let r = top - 1; r >= 0; r--) {
      if (keptRows[r][c]) {
        blocksAbove++;
      } else {
        holes++;
        holeDepth += blocksAbove;
      }
    }
  }

  let bumpiness = 0;
  let deepWells = 0;
  for (let c = 0; c < BOARD_COLS; c++) {
    if (c < BOARD_COLS - 1) {
      bumpiness += Math.abs(colHeights[c] - colHeights[c + 1]);
    }
    const leftH = c === 0 ? BOARD_ROWS : colHeights[c - 1];
    const rightH = c === BOARD_COLS - 1 ? BOARD_ROWS : colHeights[c + 1];
    const minSide = Math.min(leftH, rightH);
    const well = minSide - colHeights[c];
    if (well >= 3) {
      deepWells += well - 2;
    }
  }

  // Row transitions (rewards tight solid rows without gaps)
  let rowTransitions = 0;
  for (let r = 0; r < BOARD_ROWS; r++) {
    let prev = true; // left wall is solid
    for (let c = 0; c < BOARD_COLS; c++) {
      const cur = keptRows[r][c];
      if (cur !== prev) rowTransitions++;
      prev = cur;
    }
    if (!prev) rowTransitions++; // right wall is solid
  }

  const landingAvgY = sumY / 4;
  // Line clear bonus scales super-linearly so Tetris x4 shines!
  const lineBonus =
    expectedLines === 4
      ? 24.0
      : expectedLines === 3
        ? 14.5
        : expectedLines === 2
          ? 8.5
          : expectedLines === 1
            ? 4.2
            : 0;

  const score =
    lineBonus -
    holes * 6.8 -
    holeDepth * 0.55 -
    aggregateHeight * 0.42 -
    landingAvgY * 0.65 -
    maxPlacedY * 0.25 -
    bumpiness * 0.48 -
    deepWells * 1.15 -
    rowTransitions * 0.22;

  return {
    rotation,
    col,
    landingRow,
    centerX: sumX / 4,
    score,
    expectedLines,
    cells,
  };
}

/**
 * Computes the top 3 clean, spatially distinct candidate placements for a falling
 * tetromino, sorted left-to-right into Slot A (0), Slot B (1), Slot C (2).
 */
export function computeSmartPlacements(
  grid: BoardGrid,
  type: TetrominoType,
  currentRow: number,
): SmartPlacement[] {
  const uniqueRotations = type === 'O' ? 1 : type === 'I' || type === 'S' || type === 'Z' ? 2 : 4;
  const startRow = Math.max(currentRow, BOARD_ROWS - 4);
  const candidates: RawCandidate[] = [];

  for (let rot = 0; rot < uniqueRotations; rot++) {
    const shape = TETROMINO_SHAPES[type][rot];
    let minDx = 4;
    let maxDx = -1;
    for (let i = 0; i < shape.length; i++) {
      if (shape[i].x < minDx) minDx = shape[i].x;
      if (shape[i].x > maxDx) maxDx = shape[i].x;
    }
    const minCol = -minDx;
    const maxCol = BOARD_COLS - 1 - maxDx;

    for (let col = minCol; col <= maxCol; col++) {
      // Ensure piece can drop cleanly from near the top without clipping through overhangs
      if (!isValidPosition(grid, type, rot, col, startRow)) {
        continue;
      }
      const landingRow = getLandingRow(grid, type, rot, col, startRow);
      // Avoid placements sticking above the top of the board unless nothing else exists
      const cand = evaluateCandidate(grid, type, rot, col, landingRow);
      candidates.push(cand);
    }
  }

  if (candidates.length === 0) {
    // Fallback to current spawn if board is extremely full
    const spawn = getSpawnOrigin(type);
    const landingRow = getLandingRow(grid, type, 0, spawn.col, Math.min(currentRow, spawn.row));
    const fallback = evaluateCandidate(grid, type, 0, spawn.col, landingRow);
    return [
      {
        slotIndex: 0,
        rotation: fallback.rotation,
        col: fallback.col,
        landingRow: fallback.landingRow,
        centerX: fallback.centerX,
        score: fallback.score,
        expectedLines: fallback.expectedLines,
        isTopPick: true,
        cells: fallback.cells,
      },
    ];
  }

  // Sort best-first
  candidates.sort((a, b) => b.score - a.score);
  const bestCandidate = candidates[0];

  // Pick up to 3 spatially distinct high-quality candidates
  const selected: RawCandidate[] = [bestCandidate];

  // Pass 1: prefer candidates well-separated horizontally (>= 2.2 cells apart)
  for (let i = 1; i < candidates.length && selected.length < 3; i++) {
    const cand = candidates[i];
    const farEnough = selected.every((s) => Math.abs(s.centerX - cand.centerX) >= 2.2);
    if (farEnough) {
      selected.push(cand);
    }
  }

  // Pass 2: if still < 3, relax horizontal distance (>= 1.0 cell or distinct rotation)
  for (let i = 1; i < candidates.length && selected.length < 3; i++) {
    const cand = candidates[i];
    const alreadyPicked = selected.includes(cand);
    if (alreadyPicked) continue;
    const distinct = selected.every(
      (s) => Math.abs(s.centerX - cand.centerX) >= 1.0 || s.rotation !== cand.rotation,
    );
    if (distinct) {
      selected.push(cand);
    }
  }

  // Pass 3: fill any remaining slots if board is ultra-tight
  for (let i = 1; i < candidates.length && selected.length < 3; i++) {
    if (!selected.includes(candidates[i])) {
      selected.push(candidates[i]);
    }
  }

  // Sort chosen candidates left-to-right so Slot A = Left, Slot B = Center, Slot C = Right!
  selected.sort((a, b) => a.centerX - b.centerX);

  return selected.map((cand, idx) => ({
    slotIndex: idx as SmartSlotIndex,
    rotation: cand.rotation,
    col: cand.col,
    landingRow: cand.landingRow,
    centerX: cand.centerX,
    score: cand.score,
    expectedLines: cand.expectedLines,
    isTopPick: cand === bestCandidate,
    cells: cand.cells,
  }));
}

/**
 * Generates a gentle, aesthetically balanced starter base (3 sparse bottom rows with gaps)
 * or empty board? Starting clean (empty board) feels purest for Tetris, so we keep empty!
 */
export function performCosmicResetWave(grid: BoardGrid): {
  clearedCells: { x: number; y: number; type: TetrominoType }[];
} {
  const clearedCells: { x: number; y: number; type: TetrominoType }[] = [];
  const keepRows = 10;
  for (let r = keepRows; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = grid[r][c];
      if (cell !== null) {
        clearedCells.push({ x: c, y: r, type: cell });
        grid[r][c] = null;
      }
    }
  }
  return { clearedCells };
}
