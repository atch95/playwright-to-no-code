const ts = require('typescript');

const pages = { homePage: 'HomePage', jobsPage: 'JobsPage', jobs: 'JobsPage', jobDetailsPage: 'JobDetailsPage' };

const purpose = {
  'HomePage.open': 'Start on the same careers landing page a visitor sees.',
  'HomePage.openJobSearch': 'Verify that a visitor can reach vacancies from the home menu.',
  'JobsPage.open': 'Give the test a known starting point without any active search or filters.',
  'JobsPage.searchFor': 'Exercise the public search form before checking the results. The same helper works for a real keyword and a search with no matches.',
  'JobsPage.selectWorkStyle': 'Exercise the work-style filter through the visible dropdown. The result count in the option label can change.',
  'JobsPage.clearFilters': 'Check that a visitor can remove their filters while keeping the original keyword.',
  'JobsPage.openFirstJob': 'Use a current listing and keep its title as the expected value for the detail page.',
  toHaveURL: 'Confirm that the action reached the intended page.',
  toHaveValue: 'Confirm the search input preserves the keyword the visitor entered.',
  toBeVisible: 'Confirm the expected result is visible to the visitor.',
  toHaveCount: 'Check the number of matching elements. A count of zero proves the specified elements are absent.',
  toBeDisabled: 'Confirm the control cannot be used in this state.',
  toBeHidden: 'Confirm the control is no longer visible in this state.',
  poll: 'Give the live site time to reach the expected state without adding a fixed delay.',
  withFreshPage: 'Keep each navigation sample independent of browser state from earlier page visits.',
  measureNavigation: 'Collect browser timing readings for the intended page and reject error pages.',
};

const api = {
  check: 'Selects a checkbox and verifies that it is checked.',
  click: 'Waits for the control to be actionable, then clicks it as a user would.',
  fill: 'Replaces the editable field’s contents with the value supplied by the test.',
  filter: 'Narrows the existing set of matching elements using the supplied condition.',
  first: 'Uses the first match in the current order.',
  getAttribute: 'Reads an HTML attribute from the matched element.',
  getByLabel: 'Finds a form control by its accessible label.',
  getByRole: 'Finds an element by its accessible role and, when provided, its accessible name.',
  getByTestId: 'Finds an element using its test identifier.',
  getByText: 'Finds content by its text.',
  goto: 'Opens a browser address and returns the main document response.',
  innerText: 'Reads the text rendered inside the matching element.',
  isChecked: 'Reads the checkbox’s current checked state.',
  isVisible: 'Reads the element’s current visibility. This check returns immediately.',
  or: 'Allows either of two locators to match.',
  poll: 'Calls the supplied function repeatedly until the following check succeeds or times out.',
  press: 'Sends a keyboard key to the page or the targeted control.',
  toBe: 'Compares the actual value with the expected value.',
  toBeDisabled: 'Retries until the target control is disabled.',
  toBeHidden: 'Retries until the element is hidden or absent.',
  toBeNull: 'Checks that the value is null, as when a URL parameter is absent.',
  toBeVisible: 'Retries until the target is visible or the assertion times out.',
  toHaveCount: 'Retries until the number of matches is the expected count.',
  toHaveText: 'Retries until the element has the expected text.',
  toHaveURL: 'Retries until the browser’s current URL matches what the test expects.',
  toHaveValue: 'Retries until the form control has the expected value.',
  url: 'Reads the browser tab’s current address.',
};

function startLine(node) {
  const file = node.getSourceFile();
  return file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
}

function sourceComment(node) {
  const file = node.getSourceFile();
  return file.text.slice(node.getFullStart(), node.getStart(file)).match(/\/\/\s*([^\r\n]+)\s*$/)?.[1]?.trim();
}

// Index the actual helper definitions and spec statements so links follow source edits.
function createExplainer(spec, pageSources = {}) {
  const methods = new Map();
  const statements = new Map();

  function index(node, document) {
    if (document === 'spec' && ts.isStatement(node) && !ts.isBlock(node) && !statements.has(startLine(node))) {
      statements.set(startLine(node), node);
    }
    if (ts.isFunctionDeclaration(node) && node.name) {
      methods.set(node.name.getText(), { node, document });
    }
    if (ts.isClassDeclaration(node) && node.name) {
      for (const member of node.members) {
        if (member.name) methods.set(`${node.name.getText()}.${member.name.getText()}`, { node: member, document });
      }
    }
    ts.forEachChild(node, child => index(child, document));
  }

  index(spec, 'spec');
  for (const [document, text] of Object.entries(pageSources)) {
    index(ts.createSourceFile(document, text, ts.ScriptTarget.Latest, true), document);
  }

  function definitionKey(expression, owner) {
    if (ts.isIdentifier(expression)) return expression.text;
    if (!ts.isPropertyAccessExpression(expression)) return;
    const receiver = expression.expression.getText();
    const className = receiver === 'this' ? owner : Object.hasOwn(pages, receiver) ? pages[receiver] : undefined;
    if (!className) return;
    const member = `${className}.${expression.name.text}`;
    return methods.has(member) ? member : `BasePage.${expression.name.text}`;
  }

  // Explain the operations that actually appear in the selected statement and its known helpers.
  return function explain(step) {
    const node = statements.get(step.line);
    const functions = [];
    const seen = new Set();
    let why;

    function add(name, description, source) {
      if (seen.has(name)) return false;
      seen.add(name);
      functions.push({ name, description, source });
      return true;
    }

    function read(expression, owner, document) {
      if (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression) || ts.isBlock(expression)) return;
      if (ts.isIdentifier(expression) && document === 'spec') {
        const block = node?.parent;
        if (block && ts.isBlock(block)) {
          for (const statement of block.statements) {
            if (statement === node || statement.getStart() >= expression.getStart()) break;
            if (!ts.isVariableStatement(statement)) continue;
            const declaration = statement.declarationList.declarations.find(item => item.name.getText() === expression.text);
            if (declaration?.initializer) read(declaration.initializer, owner, document);
          }
        }
      }
      if (ts.isCallExpression(expression) || ts.isPropertyAccessExpression(expression)) {
        const call = ts.isCallExpression(expression);
        const target = call ? expression.expression : expression;
        const key = definitionKey(target, owner);
        const definition = methods.get(key);
        if (definition && (call || ts.isPropertyDeclaration(definition.node))) {
          const label = call ? `${key}()` : key;
          if (document === 'spec' && purpose[key]) why ??= purpose[key];
          if (add(label, sourceComment(definition.node) ?? 'This operation is defined in your project.', { document: definition.document, line: startLine(definition.node) })) {
            const nestedOwner = key.includes('.') ? key.split('.')[0] : undefined;
            const { body, initializer } = definition.node;
            if (body && ts.isBlock(body)) body.statements.forEach(statement => read(statement, nestedOwner, definition.document));
            if (initializer) read(initializer, nestedOwner, definition.document);
          }
          if (call) expression.arguments.forEach(argument => read(argument, owner, document));
          return;
        }
        if (call) {
          const method = ts.isPropertyAccessExpression(target) ? target.name.text : target.getText();
          if (document === 'spec' && Object.hasOwn(purpose, method)) why ??= purpose[method];
          if (Object.hasOwn(api, method)) {
            let description = api[method];
            const first = expression.arguments[0];
            if (['getByRole', 'goto', 'press'].includes(method) && first && ts.isStringLiteralLike(first)) {
              description += ` This call uses “${first.text}”.`;
            }
            add(`${method}()`, description, { document, line: startLine(expression) });
            const callback = expression.arguments[0];
            if (method === 'poll' && callback && ts.isArrowFunction(callback) && !ts.isBlock(callback.body)) {
              read(callback.body, owner, document);
            }
          } else if (method === 'get' && ts.isPropertyAccessExpression(target) && target.expression.getText().endsWith('.searchParams')) {
            const parameter = expression.arguments[0];
            const name = parameter && ts.isStringLiteralLike(parameter) ? ` “${parameter.text}”` : '';
            add('searchParams.get()', `Reads the${name} parameter from the current URL.`, { document, line: startLine(expression) });
          } else if ((expression === node?.expression || ts.isAwaitExpression(expression.parent)) && method !== 'expect') {
            add(`${target.getText()}()`, 'The behavior of this call is defined by the source or its library.', { document, line: startLine(expression) });
          }
        }
      }
      ts.forEachChild(expression, child => read(child, owner, document));
    }

    if (node) read(node, undefined, 'spec');
    return {
      how: step.kind === 'Group'
        ? 'The nested rows show the operations inside this block.'
        : sourceComment(node ?? spec) ?? functions.find(item => item.source.document !== 'spec')?.description,
      why: why ?? (step.kind === 'Check' ? 'This expectation defines a condition the test must satisfy to pass.' : undefined),
      functions,
    };
  };
}

module.exports = { createExplainer };
