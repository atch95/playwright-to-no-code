const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { downloadUpdate, selectUpdate } = require('./updates.cjs');

const bytes = Buffer.from('example package');
const digest = createHash('sha256').update(bytes).digest('hex');
const release = {
  tag_name: 'v1.10.0', draft: false, prerelease: false,
  assets: [{
    name: 'playwright-to-no-code-1.10.0.vsix',
    browser_download_url: 'https://github.com/atch95/playwright-to-no-code/releases/download/v1.10.0/playwright-to-no-code-1.10.0.vsix',
    size: bytes.length, digest: `sha256:${digest}`,
  }],
};

test('selects only a newer stable asset at the official release URL', () => {
  assert.equal(selectUpdate(release, '1.9.0').version, '1.10.0');
  assert.equal(selectUpdate(release, '1.10.0'), undefined);
  assert.equal(selectUpdate(release, '2.0.0'), undefined);
  assert.equal(selectUpdate({ ...release, prerelease: true }, '1.9.0'), undefined);
  assert.equal(selectUpdate({ ...release, assets: [{ ...release.assets[0], browser_download_url: 'https://example.com/update.vsix' }] }, '1.9.0'), undefined);
});

test('accepts matching bytes and rejects incorrect digests and sizes', async () => {
  const update = selectUpdate(release, '1.9.0');
  assert.deepEqual(await downloadUpdate(update, async () => new Response(bytes)), bytes);
  await assert.rejects(downloadUpdate({ ...update, digest: '0'.repeat(64) }, async () => new Response(bytes)), /checksum/);
  await assert.rejects(downloadUpdate({ ...update, size: 1 }, async () => new Response(bytes)), /exceeded/);
});
