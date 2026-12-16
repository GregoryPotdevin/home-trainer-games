import { BRICK_PALETTE, PLAYFIELD_HALF_W, PLAYFIELD_TOP, type BrickColorKey } from './constants';

export interface BrickBlueprint {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  color: number;
  colorKey: BrickColorKey;
  maxHp: number;
  isBossArmor: boolean;
  points: number;
}

export interface StageDefinition {
  index: number;
  name: string;
  subtitle: string;
  baseGrade: number;
  bossGradeBonus: number;
  isBossWave: boolean;
  bricks: BrickBlueprint[];
}

interface PatternSpec {
  name: string;
  subtitle: string;
  baseGrade: number;
  bossGradeBonus: number;
  isBossWave: boolean;
  cols: number;
  /**
   * Legend:
   * '.' = empty
   * 'm' = magenta, 'c' = cyan, 'e' = emerald, 'a' = amber, 'v' = violet, 'b' = azure, 'g' = gold
   * Uppercase ('M','C','E','A','V','B','G') = armored 2-HP crystal brick
   * '#' = heavy 3-HP boss fortress crystal (gold/cyan reinforced)
   */
  grid: string[];
}

const CHAR_COLOR: Record<string, BrickColorKey> = {
  m: 'magenta',
  c: 'cyan',
  e: 'emerald',
  a: 'amber',
  v: 'violet',
  b: 'azure',
  g: 'gold',
};

const PATTERNS: PatternSpec[] = [
  {
    name: 'PRISM CASCADE',
    subtitle: 'Classic Rainbow Crystal Wall',
    baseGrade: 0.6,
    bossGradeBonus: 4.0,
    isBossWave: false,
    cols: 11,
    grid: [
      'mmccmmccmmm',
      'vbbvccbbvvv',
      'eeeceeeceee',
      'aaAaaGaaAaa',
      'vvccvvccvvv',
      'eemmbbmmeee',
      'cc..vvv..cc',
    ],
  },
  {
    name: 'DIAMOND CORE',
    subtitle: 'Armored Crystal Matrix',
    baseGrade: 1.0,
    bossGradeBonus: 4.5,
    isBossWave: false,
    cols: 11,
    grid: [
      '....mmm....',
      '...mcccM...',
      '..mcEEcm...',
      '.mcE###EcM.',
      '..mcEEcm...',
      '...maaaM...',
      'vv..vvv..vv',
    ],
  },
  {
    name: 'TWIN CITADELS',
    subtitle: 'Dual Prism Bastions',
    baseGrade: 1.4,
    bossGradeBonus: 4.8,
    isBossWave: false,
    cols: 11,
    grid: [
      'mmmm...mmmm',
      'cCCc.g.cCCc',
      'ebBe.g.ebBe',
      'aAAa...aAAa',
      'vVVv.c.vVVv',
      'eEEe...eEEe',
      'mmcc...ccmm',
    ],
  },
  {
    name: 'COSMIC WAVE',
    subtitle: 'Harmonic Nebula Ribbon',
    baseGrade: 1.8,
    bossGradeBonus: 5.0,
    isBossWave: false,
    cols: 11,
    grid: [
      'mm.......mm',
      'vcc.....ccv',
      '.beE...Eeb.',
      '..aaG#Gaa..',
      '.cCCv.vCCc.',
      'mm..eee..mm',
      'a...bbb...a',
    ],
  },
  {
    name: 'BOSS FORTRESS',
    subtitle: 'Heavy Armored Dreadnought',
    baseGrade: 2.2,
    bossGradeBonus: 5.8,
    isBossWave: true,
    cols: 11,
    grid: [
      'm#m#m#m#m#m',
      'vVVvGGVvVVv',
      'cCCc###cCCc',
      'eEEeAAaeEEe',
      'bBBbVVVbBBb',
      'aA.m###m.Aa',
      '.cc.....cc.',
    ],
  },
];

export function buildStage(stageNumber: number): StageDefinition {
  const zeroBased = Math.max(0, stageNumber - 1);
  const pattern = PATTERNS[zeroBased % PATTERNS.length];
  const loopIndex = Math.floor(zeroBased / PATTERNS.length);

  const cols = pattern.cols;
  const rows = pattern.grid.length;

  const horizontalMargin = 0.72;
  const gapX = 0.14;
  const gapY = 0.14;
  const usableWidth = PLAYFIELD_HALF_W * 2 - horizontalMargin * 2;
  const brickWidth = (usableWidth - gapX * (cols - 1)) / cols;
  const brickHeight = 0.64;
  const brickDepth = 0.68;

  const startX = -usableWidth / 2 + brickWidth / 2;
  const topY = PLAYFIELD_TOP - 1.15;

  const bricks: BrickBlueprint[] = [];

  for (let r = 0; r < rows; r++) {
    const line = pattern.grid[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? '.';
      if (ch === '.' || ch === ' ') continue;

      let colorKey: BrickColorKey = 'cyan';
      let maxHp = 1;
      let isBossArmor = false;

      if (ch === '#') {
        colorKey = 'gold';
        maxHp = 3 + Math.min(2, loopIndex);
        isBossArmor = true;
      } else {
        const lower = ch.toLowerCase();
        colorKey = CHAR_COLOR[lower] ?? 'cyan';
        const isArmored = ch !== lower;
        maxHp = isArmored ? 2 + Math.min(2, loopIndex) : 1 + (loopIndex >= 2 && r === 0 ? 1 : 0);
        isBossArmor = isArmored && (pattern.isBossWave || r <= 3);
      }

      const x = startX + c * (brickWidth + gapX);
      const y = topY - r * (brickHeight + gapY);

      bricks.push({
        col: c,
        row: r,
        x,
        y,
        width: brickWidth,
        height: brickHeight,
        depth: brickDepth,
        color: BRICK_PALETTE[colorKey],
        colorKey,
        maxHp,
        isBossArmor,
        points: isBossArmor ? 350 : maxHp > 1 ? 220 : 120,
      });
    }
  }

  return {
    index: stageNumber,
    name: loopIndex > 0 ? `${pattern.name} MK.${loopIndex + 1}` : pattern.name,
    subtitle: pattern.subtitle,
    baseGrade: Math.min(3.0, pattern.baseGrade + loopIndex * 0.4),
    bossGradeBonus: pattern.bossGradeBonus,
    isBossWave: pattern.isBossWave,
    bricks,
  };
}
