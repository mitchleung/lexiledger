import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
  // Silence tabletop audio in tests
  (window as any).AudioContext = class {
    createOscillator() { return { type: '', frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }; }
    createGain() { return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() }; }
    get destination() { return {}; }
    get currentTime() { return 0; }
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('App integration (scoreboard flows)', () => {
  it('records a scored word turn and updates leaderboard/ledger', async () => {
    const user = userEvent.setup();
    render(<App />);

    const wordInput = screen.getByLabelText(/primary word played on board/i);
    await user.type(wordInput, 'QI');

    // QI = 10 + 1 = 11 base, 1x word
    const recordBtn = screen.getByRole('button', { name: /record turn/i });
    expect(recordBtn).toHaveTextContent('+11 pts');
    await user.click(recordBtn);

    // Player 1 should now show 11 points in standings/scorecards
    expect(screen.getAllByText(/11/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Recent Plays/i)).toBeInTheDocument();
    expect(screen.getAllByText('QI').length).toBeGreaterThan(0);
  });

  it('disables bingo for words shorter than 7 tiles (Bug 5)', async () => {
    const user = userEvent.setup();
    render(<App />);

    const wordInput = screen.getByLabelText(/primary word played on board/i);
    await user.type(wordInput, 'CAT');

    const bingoBtn = screen.getByRole('button', { name: /7-tile bingo/i });
    expect(bingoBtn).toBeDisabled();

    // Clear and type a 7-letter word
    await user.clear(wordInput);
    await user.type(wordInput, 'PLAYERS');
    expect(screen.getByRole('button', { name: /7-tile bingo/i })).not.toBeDisabled();
  });

  it('does not allow removing a player once they have turns (Bug 4)', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Before any turns, remove buttons exist (4 players shown)
    const removeButtons = screen.getAllByRole('button', { name: /^remove$/i });
    expect(removeButtons.length).toBeGreaterThan(0);

    // Record a turn for active player (Player 1)
    const wordInput = screen.getByLabelText(/primary word played on board/i);
    await user.type(wordInput, 'HI');
    await user.click(screen.getByRole('button', { name: /record turn/i }));

    // Player 1 now has a turn; remove button for Player 1 should be gone.
    const removeButtonsAfter = screen.queryAllByRole('button', { name: /^remove$/i });
    expect(removeButtonsAfter.length).toBe(removeButtons.length - 1);
  });

  it('undoes an endgame adjustment without moving active player (Bug 3)', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Record one normal turn so we have a known active player (Player 1 played, Player 2 active)
    const wordInput = screen.getByLabelText(/primary word played on board/i);
    await user.type(wordInput, 'HI');
    await user.click(screen.getByRole('button', { name: /record turn/i }));

    // Active turn should now be Player 2
    expect(screen.getByText(/Score Turn for Player 2/i)).toBeInTheDocument();

    // Go to Tile Bag and apply endgame adjustment
    await user.click(screen.getAllByRole('button', { name: /tile bag/i })[0]);
    // Select winner Player 2 and enter rack for Player 1
    const outSelect = screen.getByLabelText(/player who went out/i);
    await user.selectOptions(outSelect, screen.getByRole('option', { name: /Player 2/i }).getAttribute('value')!);

    // Enter remaining rack for Player 1 (Q = 10 pts)
    const rackInputs = screen.getAllByPlaceholderText(/e.g. QZV/i);
    // Player 1 is not the winner, should have an input
    await user.type(rackInputs[0], 'Q');
    await user.click(screen.getByRole('button', { name: /apply endgame rack adjustments/i }));

    // Button should now be disabled/applied (Bug 2)
    expect(screen.getByRole('button', { name: /endgame applied/i })).toBeDisabled();

    // Undo last turn (the adjustment) from scoreboard
    await user.click(screen.getAllByRole('button', { name: /^scoreboard$/i })[0]);
    const undoBtn = screen.getByRole('button', { name: /undo last turn/i });
    await user.click(undoBtn);

    // Active player should still be Player 2 (adjustment undo must not move turn)
    expect(screen.getByText(/Score Turn for Player 2/i)).toBeInTheDocument();
  });

  it('tracks blank tiles without double-counting in tile bag (Bug 1)', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Record CAT with A as blank: C(3)+A(0)+T(1)=4
    const wordInput = screen.getByLabelText(/primary word played on board/i);
    await user.type(wordInput, 'CAT');

    // Click the A tile to cycle to BLANK (1x -> DL -> TL -> BLANK)
    await user.click(screen.getByTitle(/click to change "A" from 1x to DL/i)); // DL
    await user.click(screen.getByTitle(/click to change "A" from DL to TL/i)); // TL
    await user.click(screen.getByTitle(/click to change "A" from TL to BLANK/i)); // BLANK

    const recordBtn = screen.getByRole('button', { name: /record turn/i });
    expect(recordBtn).toHaveTextContent('+4 pts');
    await user.click(recordBtn);

    // Open tile bag
    await user.click(screen.getAllByRole('button', { name: /tile bag/i })[0]);

    // Played should be 3 (C, blank, T) not 4
    expect(screen.getByText(/Played: 3/)).toBeInTheDocument();
    expect(screen.getByText(/Unseen \(Bag \+ Racks\): 97/)).toBeInTheDocument();
  });
});
