import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetDictionaryCachesForTests, verifyScrabbleWord } from './scrabbleData';

afterEach(() => {
  resetDictionaryCachesForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('verifyScrabbleWord (Bug 7 regression)', () => {
  it('does not cache transient lookup failures', async () => {
    const word = 'ZZQJXK'; // unlikely to be in built-in lexicon; unique for this test

    const fetchMock = vi
      .fn()
      // ENABLE1 load attempt (fails -> fallback to old remote behavior)
      .mockRejectedValueOnce(new Error('network down'))
      // first attempt: dictionary lookups fail transiently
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
      // ENABLE1 load attempt (fails -> fallback to old remote behavior)
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response)
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response);

    vi.stubGlobal('fetch', fetchMock);

    const first = await verifyScrabbleWord(word);
    expect(first.isValid).toBe(false);
    expect(first.definitions[0]).toMatch(/not found/i);

    const second = await verifyScrabbleWord(word);
    expect(second.isValid).toBe(false);
    // ENABLE1 load (1) + 2 dictionary lookups = 3; second result cached
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('rejects EAZY when ENABLE1 is loaded (definitive validity)', async () => {
    const fakeEnable1 = ['aa', 'easy', 'hello', 'world', ...Array.from({length: 120}, (_,i)=>`word${i}`)].join('\n');
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, text: async () => fakeEnable1 } as Response);
    vi.stubGlobal('fetch', fetchMock);

    const res = await verifyScrabbleWord('EAZY');
    expect(res.isValid).toBe(false);
    expect(res.definitions[0]).toMatch(/ENABLE1/);
  });

  it('accepts EASY when ENABLE1 is loaded', async () => {
    const fakeEnable1 = ['aa', 'easy', 'hello', 'world', ...Array.from({length: 120}, (_,i)=>`word${i}`)].join('\n');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: async () => fakeEnable1 } as Response)
      // Free Dictionary API returns a definition
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ meanings: [{ partOfSpeech: 'adjective', definitions: [{ definition: 'Not difficult.' }] }] }],
      } as Response);
    vi.stubGlobal('fetch', fetchMock);

    const res = await verifyScrabbleWord('EASY');
    expect(res.isValid).toBe(true);
  });
});
