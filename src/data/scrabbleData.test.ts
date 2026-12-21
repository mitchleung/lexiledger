import { describe, expect, it } from 'vitest';
import {
  calculateWordScore,
  computeTileUsage,
  getEffectiveTilePoints,
  getLetterBasePoints,
  SCRABBLE_TILES,
} from './scrabbleData';

describe('scrabbleData tile values', () => {
  it('uses standard Scrabble point values', () => {
    expect(getLetterBasePoints('A')).toBe(1);
    expect(getLetterBasePoints('Q')).toBe(10);
    expect(getLetterBasePoints('Z')).toBe(10);
    expect(getLetterBasePoints('J')).toBe(8);
    expect(getLetterBasePoints('X')).toBe(8);
    expect(getLetterBasePoints('K')).toBe(5);
    expect(getLetterBasePoints('?')).toBe(0);
  });

  it('has standard tile distribution totaling 100', () => {
    const total = Object.values(SCRABBLE_TILES).reduce((sum, t) => sum + t.countInBag, 0);
    expect(total).toBe(100);
    expect(SCRABBLE_TILES['?'].countInBag).toBe(2);
    expect(SCRABBLE_TILES.E.countInBag).toBe(12);
  });
});

describe('getEffectiveTilePoints', () => {
  it('applies DL/TL and blank correctly', () => {
    expect(getEffectiveTilePoints('Q', '1x')).toBe(10);
    expect(getEffectiveTilePoints('Q', 'DL')).toBe(20);
    expect(getEffectiveTilePoints('Q', 'TL')).toBe(30);
    expect(getEffectiveTilePoints('Q', 'BLANK')).toBe(0);
  });
});

describe('calculateWordScore', () => {
  it('calculates a plain word score', () => {
    const result = calculateWordScore('CAT', ['1x', '1x', '1x'], 1, false, 0);
    expect(result.baseLetterSum).toBe(5);
    expect(result.multipliedWordScore).toBe(5);
    expect(result.bingoBonus).toBe(0);
    expect(result.totalScore).toBe(5);
  });

  it('applies letter multipliers before word multiplier', () => {
    // Q(10) on DL = 20, I(1), = 21, DW => 42
    const result = calculateWordScore('QI', ['DL', '1x'], 2, false, 0);
    expect(result.baseLetterSum).toBe(21);
    expect(result.multipliedWordScore).toBe(42);
    expect(result.totalScore).toBe(42);
  });

  it('treats blank as zero points', () => {
    // C(3) + A(1, blank) + T(1) = 4
    const result = calculateWordScore('CAT', ['1x', 'BLANK', '1x'], 1, false, 0);
    expect(result.baseLetterSum).toBe(4);
    expect(result.totalScore).toBe(4);
  });

  it('adds bingo bonus only when flagged', () => {
    const noBingo = calculateWordScore('PLAYERS', Array(7).fill('1x'), 1, false, 0);
    const bingo = calculateWordScore('PLAYERS', Array(7).fill('1x'), 1, true, 0);
    expect(bingo.totalScore - noBingo.totalScore).toBe(50);
  });

  it('includes cross-word points in total', () => {
    const result = calculateWordScore('HI', ['1x', '1x'], 1, false, 12);
    expect(result.totalScore).toBe(5 + 12);
  });
});

describe('computeTileUsage (Bug 1 regression)', () => {
  it('counts normal tiles', () => {
    const usage = computeTileUsage([
      { word: 'CAT', letterMultipliers: ['1x', '1x', '1x'] },
    ]);
    expect(usage.usedCounts.C).toBe(1);
    expect(usage.usedCounts.A).toBe(1);
    expect(usage.usedCounts.T).toBe(1);
    expect(usage.usedBlanks).toBe(0);
    expect(usage.totalPlayedTiles).toBe(3);
  });

  it('does not double-count blank tiles as letters', () => {
    // "CATS" where S is a blank representing S
    const usage = computeTileUsage([
      { word: 'CATS', letterMultipliers: ['1x', '1x', '1x', 'BLANK'] },
    ]);
    expect(usage.usedCounts.C).toBe(1);
    expect(usage.usedCounts.A).toBe(1);
    expect(usage.usedCounts.T).toBe(1);
    expect(usage.usedCounts.S).toBeUndefined(); // blank was used, not an S tile
    expect(usage.usedBlanks).toBe(1);
    expect(usage.totalPlayedTiles).toBe(4); // 3 letters + 1 blank
  });

  it('tracks multiple plays and totals correctly', () => {
    const usage = computeTileUsage([
      { word: 'QI', letterMultipliers: ['1x', '1x'] },
      { word: 'ZA', letterMultipliers: ['1x', 'BLANK'] }, // A is a blank
    ]);
    expect(usage.usedCounts.Q).toBe(1);
    expect(usage.usedCounts.I).toBe(1);
    expect(usage.usedCounts.Z).toBe(1);
    expect(usage.usedCounts.A).toBeUndefined();
    expect(usage.usedBlanks).toBe(1);
    expect(usage.totalPlayedTiles).toBe(4);
  });
});
