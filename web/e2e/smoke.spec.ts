import { test, expect } from '@playwright/test';

test.describe('FrameCast Studio — app shell', () => {
  test('loads with all five studio steps', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/FrameCast/i);
    for (const label of ['Record', 'Edit', 'Captions', 'Export', 'Models']) {
      await expect(page.getByRole('button', { name: new RegExp(label, 'i') }).first()).toBeVisible();
    }
  });

  test('recorder view: start button and capture options render', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: /start recording/i })).toBeVisible();
    await expect(page.getByLabel(/microphone/i)).toBeVisible();
    await expect(page.getByText(/Input level/i)).toBeVisible();
  });

  test('caption panel: 67 styles listed, timing toggle works', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /captions/i }).first().click();
    await expect(page.getByText(/67 caption styles/)).toBeVisible();
    await page.getByRole('button', { name: 'Line', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Line', exact: true })).toHaveAttribute('data-active', 'true');
    await page.getByRole('button', { name: 'Word by word' }).click();
    await expect(page.getByRole('button', { name: 'Word by word' })).toHaveAttribute('data-active', 'true');
  });

  test('models view shows the requested Sinhala models', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /models/i }).first().click();
    await expect(page.getByText('SinhaSpeech/whisper-small-sinhala-run12-best')).toBeVisible();
    await expect(page.getByText('Lingalingeswaran/whisper-small-sinhala')).toBeVisible();
    await expect(page.getByText('intellisr/sinhala-tts-piper-v1')).toBeVisible();
    await expect(page.getByText('tharindumihi/tts-si-F5-TTS')).toBeVisible();
    await expect(page.getByText('Sinhala-NLP/NSINA')).toBeVisible();
  });

  test('export view explains what is needed when nothing is loaded', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /export/i }).first().click();
    await expect(page.getByText(/Nothing to export yet/i)).toBeVisible();
  });
});
