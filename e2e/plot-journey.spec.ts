import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

// Offline basemap: an empty style, so only the app's own data layers draw
async function stubBasemap(page: Page) {
  await page.route('https://tiles.openfreemap.org/**', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
  )
}

async function drawPlot(page: Page, corners: [number, number][]) {
  await page.getByRole('button', { name: 'Draw plot' }).click()
  for (const [x, y] of [...corners, corners[0]]) await page.mouse.click(x, y)
}

test('user draws a plot, confirms the road and sees designs and checklist update by type', async ({ page }) => {
  await stubBasemap(page)
  await page.goto('/')
  const results = page.getByRole('complementary', { name: 'Results' })
  await expect(results.getByRole('heading', { name: 'Draw a plot to start' })).toBeVisible()
  await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible()

  await drawPlot(page, [[700, 410], [800, 420], [790, 490], [690, 480]])
  await expect(results.getByRole('heading', { name: 'Rules for this plot' })).toBeVisible()
  // The soi is under 10 m, so MR 33 rules out a high-rise and all three schemes stay low
  await expect(results.getByRole('button', { name: /Low-rise bar/ })).toBeVisible()
  await expect(results.getByRole('button', { name: /Low-rise block/ })).toBeVisible()
  await expect(results.getByRole('button', { name: /Below high-rise/ })).toBeVisible()

  // A 12 m right-of-way unlocks the high-rise schemes; MR 33 also needs the onward road confirmed
  const inputs = page.getByRole('complementary', { name: 'Inputs' })
  await inputs.getByRole('spinbutton', { name: 'Right-of-way (m)' }).first().fill('12')
  await results.getByRole('button', { name: /Podium \+ slab/ }).click()
  await expect(results.getByRole('button', { name: /Point tower/ })).toBeVisible()
  const checklist = results.getByRole('region', { name: 'Checklist · design A' })
  const access = checklist.getByRole('listitem').filter({ hasText: 'High-rise road access' })
  await expect(access).toContainText('Confirm')
  await inputs.getByRole('checkbox', { name: 'Road keeps its width to the next road' }).first().check()
  await expect(access).toContainText('Pass')
  await expect(page).toHaveURL(/v=A/)

  // With the 12 m road confirmed, the BCP 36 road tier lifts the 80-room hotel cap
  await inputs.getByRole('radio', { name: 'Hotel' }).check()
  await expect(checklist.getByRole('listitem').filter({ hasText: 'Use allowed at this size' })).toContainText(/Pass.*rooms/)
  await expect(checklist.getByRole('listitem').filter({ hasText: 'Road tier for the larger use' })).toBeVisible()
  await expect(results.getByRole('button', { name: /Podium \+ slab/ })).toContainText('Rooms')
  await expect(page).toHaveURL(/t=hotel/)
})
