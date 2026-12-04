const { createHash } = require('node:crypto');
const { mkdtemp, writeFile, rm, rmdir } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const repository = 'atch95/playwright-to-no-code';
const releases = `https://github.com/${repository}/releases`;
const maxPackageBytes = 32 * 1024 * 1024;
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

// Select only a newer stable release from the canonical repository with its expected VSIX and digest.
function selectUpdate(release, installed) {
  const version = typeof release?.tag_name === 'string' && release.tag_name.startsWith('v') ? release.tag_name.slice(1) : '';
  if (!stable.test(version) || !stable.test(installed) || release.prerelease || release.draft) return;
  const current = installed.split('.').map(Number);
  const difference = version.split('.').map((value, index) => Number(value) - current[index]).find(value => value !== 0);
  if (!(difference > 0)) return;
  const filename = `playwright-to-no-code-${version}.vsix`;
  const url = `${releases}/download/v${version}/${filename}`;
  const asset = Array.isArray(release.assets) && release.assets.find(item => item?.name === filename && item.browser_download_url === url);
  if (!asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest) || !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > maxPackageBytes) return;
  return { version, filename, url, size: asset.size, digest: asset.digest.slice(7) };
}

async function latestRelease() {
  const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}.`);
  return response.json();
}

// Verify the advertised package size and GitHub's SHA-256 digest before handing the file to VS Code.
async function downloadUpdate(update, fetchPackage = fetch) {
  const response = await fetchPackage(update.url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok || !response.body) throw new Error(`Package download returned HTTP ${response.status}.`);
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > update.size) throw new Error('The package exceeded the release asset size.');
    chunks.push(chunk);
  }
  const buffer = Buffer.concat(chunks);
  if (bytes !== update.size || createHash('sha256').update(buffer).digest('hex') !== update.digest) {
    throw new Error('The downloaded package did not match the release checksum.');
  }
  return buffer;
}

function registerUpdates(vscode, context) {
  let active = false;
  const showReleases = () => vscode.env.openExternal(vscode.Uri.parse(`${releases}/latest`));

  async function check(interactive) {
    if (active) return;
    active = true;
    try {
      const current = context.extension.packageJSON.version;
      const release = await latestRelease();
      const update = selectUpdate(release, current);
      if (!update) {
        if (interactive) await vscode.window.showInformationMessage(`Playwright to No Code ${current}: no newer installable release found.`);
        return;
      }
      const choice = await vscode.window.showInformationMessage(`Playwright to No Code ${update.version} is available.`, 'Install Update', 'View Release');
      if (choice === 'View Release') await showReleases();
      if (choice !== 'Install Update') return;

      await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Installing Playwright to No Code update' }, async () => {
        const contents = await downloadUpdate(update);
        const directory = await mkdtemp(join(tmpdir(), 'playwright-to-no-code-'));
        const file = join(directory, update.filename);
        try {
          await writeFile(file, contents, { flag: 'wx' });
          await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(file));
        } finally {
          await rm(file, { force: true }).catch(() => {});
          await rmdir(directory).catch(() => {});
        }
      });
      await vscode.window.showInformationMessage('Update installed. Restart Extensions if VS Code prompts you.');
    } catch (error) {
      if (interactive) {
        const choice = await vscode.window.showWarningMessage(`Playwright to No Code update check or installation failed. ${error.message}`, 'View Releases');
        if (choice === 'View Releases') await showReleases();
      }
    } finally {
      active = false;
    }
  }

  context.subscriptions.push(vscode.commands.registerCommand('playwrightToNoCode.checkForUpdates', () => check(true)));
  return async () => {
    const key = 'lastGitHubUpdateCheck';
    if (!vscode.workspace.getConfiguration('playwrightToNoCode').get('checkForUpdatesOnOpen') || active) return;
    if (Date.now() - context.globalState.get(key, 0) < 86_400_000) return;
    await context.globalState.update(key, Date.now()).catch(() => {});
    await check(false);
  };
}

module.exports = { registerUpdates, selectUpdate, downloadUpdate };
