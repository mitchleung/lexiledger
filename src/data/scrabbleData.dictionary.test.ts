import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyScrabbleWord } from './scrabbleData';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('verifyScrabbleWord (Bug 7 regression)', () => {
  it('does not cache transient lookup failures', async () => {
    const word = 'ZZQJXK'; // unlikely to be in built-in lexicon; unique for this test

    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockRejectedValueOnce(new Error('network down'))
      // second attempt: first API fails, second succeeds
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ word: word.toLowerCase(), defs: ['n\ta test word'] }],
      } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const first = await verifyScrabbleWord(word);
    expect(first.isValid).toBe(false);
    expect(first.definitions[0]).toMatch(/could not be verified/i);

    const second = await verifyScrabbleWord(word);
    expect(second.isValid).toBe(true);
    expect(second.source).toBe('Lexical Database');
  });

  it('caches definitive not-found results', async () => {
    const word = 'ZZQQJJ';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const first = await verifyScrabbleWord(word);
    expect(first.isValid).toBe(false);
    expect(first.definitions[0]).toMatch(/not found/i);

    const second = await verifyScrabbleWord(word);
    expect(second.isValid).toBe(false);
    // Cached definitive result: no extra fetch calls
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
