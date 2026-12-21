import { expect, test } from '@playwright/test';

test.describe('LexiLedger scoreboard (e2e)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test('scores a word, enforces bingo rule, tracks blanks in tile bag, and prevents double endgame apply', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /match scorecard/i })).toBeVisible();

    // Score a short word: QI = 11
    const wordInput = page.getByLabel('Primary Word Played on Board');
    await wordInput.fill('QI');
    const recordBtn = page.getByRole('button', { name: /Record Turn/i });
    await expect(recordBtn).toContainText('+11 pts');
    await recordBtn.click();

    // Score recorded and turn advanced
    await expect(page.getByText(/Recent Plays/i)).toBeVisible();
    await expect(page.getByText('Score Turn for Player 2', { exact: false })).toBeVisible();

    // Bug 5: bingo disabled for short words
    await wordInput.fill('CAT');
    await expect(page.getByRole('button', { name: /7-Tile Bingo/i })).toBeDisabled();

    // Bug 1: record CAT with A as blank (C=3 + A(blank)=0 + T=1 = 4)
    await page.getByTitle('Click to change "A" from 1x to DL (Base: 1 pt)').click();
    await page.getByTitle('Click to change "A" from DL to TL (Base: 1 pt)').click();
    await page.getByTitle('Click to change "A" from TL to BLANK (Base: 1 pt)').click();
    await expect(page.getByRole('button', { name: /Record Turn/i })).toContainText('+4 pts');
    await page.getByRole('button', { name: /Record Turn/i }).click();

    // Go to Tile Bag and verify totals (QI + C(blanked A)T = 5 tiles, not 6)
    await page.getByRole('link', { name: 'Tile Bag' }).click();
    await expect(page.getByText(/Played: 5/)).toBeVisible();
    await expect(page.getByText(/Unseen \(Bag \+ Racks\): 95/)).toBeVisible();

    // Bug 2: apply endgame adjustment once, then button disabled
    await page.getByLabel(/Player Who Went Out/i).selectOption({ index: 1 }); // first real player
    // Fill first visible rack input (an opponent rack)
    const rackInput = page.getByPlaceholder('e.g. QZV').first();
    await rackInput.fill('Q');
    const applyBtn = page.getByRole('button', { name: /Apply Endgame Rack Adjustments/i });
    await applyBtn.click();
    await expect(page.getByRole('button', { name: /Endgame Applied/i })).toBeDisabled();
  });
});
