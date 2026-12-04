const { randomBytes } = require('node:crypto');
const path = require('node:path');
const vscode = require('vscode');
const { readSearchData, readTests } = require('./reader.cjs');
const { registerUpdates } = require('./updates.cjs');

const command = 'playwrightToNoCode.open';
const specPattern = /\.spec\.[cm]?[jt]sx?$/i;
const pageFiles = ['base.page.ts', 'home.page.ts', 'jobs.page.ts', 'job-details.page.ts'];

// Escape data read from the workspace before displaying it in the webview.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

// Link only to the spec or a helper document already opened by the extension.
function functionLink(source) {
  const label = source.document === 'spec' ? `Spec, line ${source.line}` : `${source.document}, line ${source.line}`;
  return `<button class="line" data-document="${escapeHtml(source.document)}" data-line="${source.line}">${escapeHtml(label)}</button>`;
}

// Render the explanation and the source-backed list of functions for an expanded row.
function renderDetails(details) {
  const summary = details.how ?? (details.functions.length
    ? 'Read the functions below in the context of this step.'
    : 'Open the source line to read the implementation of this step.');
  return `<div class="step-details">
    <h3>How it works</h3><p>${escapeHtml(summary)}</p>
    <h3>Why it’s here</h3><p>${escapeHtml(details.why ?? 'The source and the surrounding test steps provide the context for this operation.')}</p>
    ${details.functions.length ? `<h3>Functions and locators</h3><ul class="functions">${details.functions.map(item => `<li>
      <code>${escapeHtml(item.name)}</code><p>${escapeHtml(item.description)}</p>
      ${item.source ? functionLink(item.source) : ''}</li>`).join('')}</ul>` : ''}
  </div>`;
}

// Render action and check rows with a native keyboard-accessible disclosure.
function renderSteps(steps) {
  return `<ol class="steps">${steps.map(step => `
    <li><div class="step ${step.kind.toLowerCase()}">
      <span class="kind">${escapeHtml(step.kind)}</span>
      <details data-step="${step.line}"><summary>${escapeHtml(step.text)}</summary>${renderDetails(step.details)}</details>
      <button class="line" data-line="${step.line}" aria-label="Open source line ${step.line}">L${step.line}</button>
    </div>${step.steps?.length ? renderSteps(step.steps) : ''}</li>`).join('')}</ol>`;
}

// Build a read-only pane using the user's VS Code theme colors.
function render(file, cases) {
  const nonce = randomBytes(16).toString('hex');
  const cards = cases.map(item => `<article>
      <div class="case-head"><h2>${escapeHtml(item.title)}</h2>
        <button class="source-button" data-line="${item.line}">View test source</button></div>
      ${item.tags.length || item.modifier ? `<p class="tags">${[...item.tags, ...(item.modifier ? [item.modifier] : [])].map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</p>` : ''}
      ${item.description ? `<p class="description">${escapeHtml(item.description)}</p>` : ''}
      ${item.steps.length ? renderSteps(item.steps) : '<p class="description">Open the test source to read its steps.</p>'}
    </article>`).join('');
  return `<!doctype html>
  <html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
  <title>Playwright to No Code</title>
  <style nonce="${nonce}">
    * { box-sizing: border-box; } body { margin: 0; background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); font: 14px/1.55 var(--vscode-font-family); }
    main { max-width: 950px; margin: auto; padding: 25px clamp(14px, 4vw, 36px) 40px; }
    header { padding: 4px 0 19px; border-bottom: 1px solid var(--vscode-panel-border); margin-bottom: 18px; }
    h1 { font-size: 26px; line-height: 1.2; margin: 0 0 8px; font-weight: 650; overflow-wrap: anywhere; }
    h2 { font-size: 17px; line-height: 1.35; margin: 0; text-transform: capitalize; }
    .description, header p { color: var(--vscode-descriptionForeground); margin: 6px 0 12px; }
    header p { margin-bottom: 0; } article { border: 1px solid var(--vscode-panel-border); border-radius: 8px; padding: 15px; margin: 0 0 14px; }
    .case-head { display: flex; align-items: start; justify-content: space-between; gap: 8px 15px; flex-wrap: wrap; }
    .tags { display: flex; gap: 6px; margin: 7px 0; } .tags span { background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); border-radius: 8px; padding: 1px 7px; font-size: 11px; }
    .steps { list-style: none; margin: 10px 0 0; padding: 0; } .steps .steps { margin: 0 0 0 14px; }
    .step { display: grid; grid-template-columns: 54px minmax(0,1fr) auto; align-items: baseline; gap: 5px 7px; padding: 7px 0; border-top: 1px solid var(--vscode-panel-border); }
    .kind { font-size: 11px; font-weight: 650; color: var(--vscode-descriptionForeground); } .check .kind { color: var(--vscode-testing-iconPassed, var(--vscode-textLink-foreground)); }
    details { min-width: 0; } summary { cursor: pointer; overflow-wrap: anywhere; }
    summary::marker { color: var(--vscode-textLink-foreground); } summary:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
    .step-details { margin-top: 8px; padding: 0 0 5px 10px; border-left: 2px solid var(--vscode-panel-border); }
    .step-details h3 { font-size: 12px; margin: 10px 0 2px; } .step-details p { margin: 0 0 6px; }
    .functions { list-style: none; padding: 0; margin: 0; } .functions li { padding: 6px 0; }
    .functions code { font-family: var(--vscode-editor-font-family); color: var(--vscode-textPreformat-foreground); overflow-wrap: anywhere; }
    .functions .line { white-space: normal; text-align: left; }
    button { font: inherit; cursor: pointer; border-radius: 3px; border: 1px solid transparent; } button:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
    .line { background: transparent; color: var(--vscode-textLink-foreground); font: 11px var(--vscode-editor-font-family); padding: 2px 3px; }
    .source-button { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); font-size: 11px; padding: 3px 7px; }
    .source-button:hover { background: var(--vscode-button-secondaryHoverBackground); } .line:hover { text-decoration: underline; }
    @media (max-width: 320px) { .step { grid-template-columns: 43px minmax(0,1fr) auto; } }
  </style></head><body><main>
    <header><h1>${escapeHtml(file)}</h1><p>${cases.length} ${cases.length === 1 ? 'test' : 'tests'} · Select a step to see how it works</p></header>
    ${cards || '<p>No directly declared Playwright tests were found in this file.</p>'}
  </main><script nonce="${nonce}">
    const host = acquireVsCodeApi();
    const openSteps = new Set(host.getState()?.openSteps ?? []);
    for (const step of document.querySelectorAll('details[data-step]')) {
      step.open = openSteps.has(step.dataset.step);
      step.addEventListener('toggle', () => {
        if (step.open) openSteps.add(step.dataset.step);
        else openSteps.delete(step.dataset.step);
        host.setState({ openSteps: [...openSteps] });
      });
    }
    document.addEventListener('click', event => {
      const button = event.target.closest('button[data-line]');
      if (button) host.postMessage({ document: button.dataset.document ?? 'spec', line: Number(button.dataset.line) });
    });
  </script></body></html>`;
}

// Use the selected Explorer file or active spec. Offer a picker from any other editor.
async function selectSpec(uri) {
  const selected = uri ?? vscode.window.activeTextEditor?.document.uri;
  if (selected && specPattern.test(selected.path)) return selected;
  const files = await vscode.workspace.findFiles('**/*.spec.{ts,tsx,js,jsx,mts,cts,mjs,cjs}', '**/{node_modules,playwright-report,test-results}/**');
  if (!files.length) {
    vscode.window.showInformationMessage('Open a Playwright spec file to read it as steps.');
    return;
  }
  const options = files.map(file => ({ label: path.posix.basename(file.path), description: vscode.workspace.asRelativePath(file), file }));
  options.sort((first, second) => first.description.localeCompare(second.description));
  return (await vscode.window.showQuickPick(options, { placeHolder: 'Choose a Playwright spec file' }))?.file;
}

// Register the command that opens a spec and its companion reader side by side.
function activate(context) {
  const checkOnOpen = registerUpdates(vscode, context);
  const panels = new Map();
  context.subscriptions.push(vscode.commands.registerCommand(command, async uri => {
    const selected = await selectSpec(uri);
    if (!selected) return;
    void checkOnOpen();
    const key = selected.toString();
    const existing = panels.get(key);
    if (existing) {
      existing.reveal();
      return;
    }
    const document = await vscode.workspace.openTextDocument(selected);
    const sourceColumn = vscode.window.visibleTextEditors.find(editor => editor.document === document)?.viewColumn;
    const sourceEditor = await vscode.window.showTextDocument(document, sourceColumn ?? vscode.ViewColumn.Active);
    const file = path.posix.basename(selected.path);
    const root = vscode.workspace.getWorkspaceFolder(selected);
    let dataDocument;
    const documents = new Map([['spec', document]]);
    if (root) {
      try {
        dataDocument = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root.uri, 'data', 'job-search.data.ts'));
      } catch {
        // A spec can also be read in a workspace without the Aon data file.
      }
      await Promise.all(pageFiles.map(async name => {
        try {
          const page = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(root.uri, 'tests', 'functional', 'pages', name));
          documents.set(name, page);
        } catch {
          // Specs from other projects can still show explanations for recognized Playwright APIs.
        }
      }));
    }
    const panel = vscode.window.createWebviewPanel('playwrightTestReader', `Steps · ${file}`, vscode.ViewColumn.Beside, { enableScripts: true, localResourceRoots: [] });
    panels.set(key, panel);

    // Rebuild the reader from the current editor buffers whenever either input changes.
    function refresh() {
      const data = dataDocument ? readSearchData(dataDocument.getText()) : {};
      const pageSources = Object.fromEntries(pageFiles.filter(name => documents.has(name)).map(name => [name, documents.get(name).getText()]));
      panel.webview.html = render(file, readTests(file, document.getText(), data, pageSources));
    }
    refresh();
    const changes = vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document === dataDocument || [...documents.values()].includes(event.document)) refresh();
    });
    const sourceLinks = panel.webview.onDidReceiveMessage(async ({ document: key, line } = {}) => {
      const target = documents.get(key);
      if (!target || !Number.isInteger(line) || line < 1 || line > target.lineCount) return;
      const position = new vscode.Position(line - 1, 0);
      const column = vscode.window.visibleTextEditors.find(editor => editor.document === document)?.viewColumn ?? sourceEditor.viewColumn ?? vscode.ViewColumn.One;
      const editor = await vscode.window.showTextDocument(target, { viewColumn: column, selection: new vscode.Range(position, position) });
      editor.revealRange(new vscode.Range(position, position), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    });
    panel.onDidDispose(() => {
      panels.delete(key);
      changes.dispose();
      sourceLinks.dispose();
    });
  }));
}

module.exports = { activate };
