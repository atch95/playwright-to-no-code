const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readSearchData, readTests } = require('./reader.cjs');

test('translates standard Playwright locators and assertions in an independent spec', () => {
  const spec = `test('sign in link', { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });`;
  const [item] = readTests('example.spec.ts', spec);
  assert.deepEqual(item.tags, ['@smoke']);
  assert.deepEqual(item.steps.map(step => step.text), ['Open “/”.', 'Click the “Sign in” link.', 'Confirm the “Sign in” heading is visible.']);
  assert.equal(item.steps[1].line, 3);
  assert.ok(item.steps[2].details.functions.some(entry => entry.name === 'getByRole()'));
});

test('reads named steps and flags unfamiliar operations for source review', () => {
  const spec = `test('search', async () => {
    await test.step('Find a listing', async () => {
      await jobsPage.searchFor('Consultant');
      await customOperation();
    });
  });`;
  const [item] = readTests('example.spec.ts', spec);
  assert.match(item.steps[0].steps[0].text, /Consultant/);
  assert.equal(item.steps[0].steps[1].kind, 'Source');
});

test('links a page-object action to the matching source and reads current fixture data', () => {
  const data = readSearchData(`export const jobSearchData = { keyword: 'Analyst' } as const;`);
  const method = `class JobsPage {
    // Enters the keyword in the search box.
    async searchFor(keyword) { await this.keywordField.fill(keyword); }
  }`;
  const [item] = readTests('example.spec.ts', `test('search', async () => {
    const { keyword } = jobSearchData;
    await jobsPage.searchFor(keyword);
  });`, data, { 'jobs.page.ts': method });
  assert.match(item.steps[0].text, /Analyst/);
  assert.deepEqual(item.steps[0].details.functions[0].source, { document: 'jobs.page.ts', line: 3 });
  assert.ok(item.steps[0].details.functions.some(entry => entry.name === 'fill()'));
});
