/**
 * Worksheet Builder smoke test: create → preview → download.
 *
 * Runs against the compose stack or the dev server with VITE_MOCK_API=true.
 * The mock handlers in src/features/worksheet-builder/mock/handlers.ts provide fixture data.
 */

import { test, expect } from '@playwright/test';

test.describe('Worksheet Builder', () => {
  test('smoke: create → preview → download', async ({ page }) => {
    // Navigate to the worksheet builder
    await page.goto('/worksheets/new');

    // Step 1: Content - Wait for the page to load
    await expect(page.getByRole('heading', { name: 'Worksheet Builder' })).toBeVisible();

    // The stepper should show step 1 is current
    await expect(page.getByText('Content')).toBeVisible();

    // Select a key stage (mock data provides the curriculum tree)
    const ksSelect = page.locator('select[name="keyStage"], [data-testid="key-stage-select"]').first();
    if (await ksSelect.isVisible()) {
      await ksSelect.selectOption({ index: 1 });
    }

    // Select year group if visible
    const yearSelect = page.locator('select[name="yearGroup"], [data-testid="year-select"]').first();
    if (await yearSelect.isVisible()) {
      await yearSelect.selectOption({ index: 1 });
    }

    // Select subject if visible
    const subjectSelect = page.locator('select[name="subject"], [data-testid="subject-select"]').first();
    if (await subjectSelect.isVisible()) {
      await subjectSelect.selectOption({ index: 1 });
    }

    // Select topic if visible
    const topicSelect = page.locator('select[name="topic"], [data-testid="topic-select"]').first();
    if (await topicSelect.isVisible()) {
      await topicSelect.selectOption({ index: 1 });
    }

    // Click Next to go to Step 2: Worksheet options
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 2: Options - should see worksheet options
    await expect(page.getByText('Purpose')).toBeVisible({ timeout: 5000 });

    // The purpose tiles should be visible - select Practice if not already selected
    const practiceTile = page.getByRole('button', { name: /practice/i }).first();
    if (await practiceTile.isVisible()) {
      await practiceTile.click();
    }

    // Click Next to go to Step 3: Review
    await page.getByRole('button', { name: 'Next' }).click();

    // Step 3: Review - should see the review step
    await expect(page.getByRole('button', { name: 'Generate' })).toBeVisible({ timeout: 5000 });

    // Click Generate
    await page.getByRole('button', { name: 'Generate' }).click();

    // Should show generation progress
    await expect(page.getByRole('status')).toBeVisible({ timeout: 5000 });

    // Wait for generation to complete and navigate to preview
    // The mock SSE completes quickly, but we wait up to 30s for real API
    await expect(page).toHaveURL(/\/worksheets\/ws_/, { timeout: 30_000 });

    // Preview page - should show the worksheet title
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 5000 });

    // Should have download buttons
    await expect(page.getByRole('button', { name: /download pdf/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /download with answers/i })).toBeVisible();

    // Click download PDF (the mock returns a dummy PDF)
    const downloadPromise = page.waitForEvent('download', { timeout: 10_000 });
    await page.getByRole('button', { name: /download pdf/i }).first().click();

    // Verify download started
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  });

  test('navigates to My Worksheets and shows list', async ({ page }) => {
    await page.goto('/worksheets');

    // Should show the page title
    await expect(page.getByRole('heading', { name: 'My Worksheets' })).toBeVisible();

    // Should show the create button
    await expect(page.getByRole('link', { name: 'Create worksheet' })).toBeVisible();

    // Should show some worksheets from the mock data
    // The mock has at least 2 worksheets: Quadratic Equations and Cell structure
    await expect(page.getByText(/Quadratic|Cell/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('shows quota information', async ({ page }) => {
    await page.goto('/worksheets/new?step=3');

    // Should show quota info (mock returns used=2, limit=10, remaining=8)
    await expect(page.getByText(/worksheets? remaining/i)).toBeVisible({ timeout: 5000 });
  });
});
