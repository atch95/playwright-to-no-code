const ts = require('typescript');
const { createExplainer } = require('./explain.cjs');

const actions = {
  'homePage.open': () => 'Open the Aon Careers home page.',
  'homePage.openJobSearch': () => 'Follow Browse Jobs from the main navigation.',
  'jobsPage.open': () => 'Open the job search page.',
  'jobsPage.searchFor': keyword => `Enter ${keyword} and submit the search.`,
  'jobs.searchFor': keyword => `Enter ${keyword} and submit the search.`,
  'jobsPage.selectWorkStyle': style => `Open Smart Working Style, select ${style}, and close the filter menu.`,
  'jobsPage.clearFilters': () => 'Select Clear All to remove the filters.',
  'jobsPage.openFirstJob': () => 'Read the title of the first listing and open that job.',
};

const checks = {
  'jobsPage.heading': 'The Job Search Page heading is visible.',
  'jobsPage.emptyResults': 'The page displays 0 results.',
  'jobsPage.nextResultsPage': 'The Next Page button is disabled.',
  'jobsPage.clearFiltersButton': 'The Clear All button is gone.',
  'jobDetailsPage.title': 'The detail heading matches the job selected from the listing.',
  'jobDetailsPage.description': 'The job description is visible.',
  'jobDetailsPage.applyLink': 'The selected job displays an Apply link.',
  firstMatchingJob: 'At least one visible job title contains the search term.',
  firstKeywordResult: 'A matching job title is visible before the filter is applied.',
  firstMatchingCard: 'At least one job card shows the selected work style.',
  'jobsPage.cardsWithoutWorkStyle': 'Every listed job shows the selected work style.',
  'jobsPage.jobCards': 'The page displays no job cards.',
};

// Parse TypeScript into a syntax tree without running the file or its imports.
function sourceFile(name, text) {
  return ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
}

// Find a property by name in a plain object literal.
function property(object, name) {
  return object?.properties.find(item => ts.isPropertyAssignment(item) && item.name.getText().replace(/^['"]|['"]$/g, '') === name);
}

// Read only literal fixture values from the project's test data file.
function readSearchData(text) {
  const file = sourceFile('job-search.data.ts', text);
  const values = {};
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const declaration = statement.declarationList.declarations.find(item => item.name.getText() === 'jobSearchData');
    let initializer = declaration?.initializer;
    if (initializer && ts.isAsExpression(initializer)) initializer = initializer.expression;
    if (!initializer || !ts.isObjectLiteralExpression(initializer)) continue;
    for (const key of ['keyword', 'workStyle', 'unmatchedKeyword']) {
      const value = property(initializer, key)?.initializer;
      if (value && ts.isStringLiteralLike(value)) values[key] = value.text;
    }
  }
  return values;
}

// Turn a known data reference into its literal value or use a readable identifier.
function valueOf(node, data) {
  if (!node) return 'the configured value';
  if (ts.isStringLiteralLike(node)) return `“${node.text}”`;
  const raw = node.getText();
  const match = /^(?:jobSearchData\.)?(keyword|workStyle|unmatchedKeyword)$/.exec(raw);
  if (match && data[match[1]]) return `“${data[match[1]]}”`;
  if (ts.isNumericLiteral(node)) return node.text;
  return 'the value defined in the test';
}

// Pull the immediately preceding comment from a source statement.
function nearbyComment(node, file) {
  const lines = file.text.slice(node.getFullStart(), node.getStart(file));
  return lines.match(/\/\/\s*([^\r\n]+)\s*$/)?.[1]?.trim();
}

// Read a direct Playwright locator's accessible label from its literal arguments.
function locatorLabel(node) {
  if (!node || !ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
  const [first, options] = node.arguments;
  const method = node.expression.name.text;
  if (method === 'getByRole' && first && ts.isStringLiteralLike(first)) {
    const name = options && ts.isObjectLiteralExpression(options) && property(options, 'name')?.initializer;
    return name && ts.isStringLiteralLike(name) ? `the “${name.text}” ${first.text}` : `the matching ${first.text}`;
  }
  if (['getByLabel', 'getByText', 'getByTestId'].includes(method) && first && ts.isStringLiteralLike(first)) {
    return method === 'getByTestId' ? `the element with test ID “${first.text}”` : `the “${first.text}” element`;
  }
}

// Translate common direct Playwright actions in projects that use no Aon helpers.
function describeDirectAction(call, data) {
  if (!ts.isPropertyAccessExpression(call.expression)) return;
  const { name, expression: target } = call.expression;
  if (name.text === 'goto' && target.getText() === 'page') return `Open ${valueOf(call.arguments[0], data)}.`;
  const label = locatorLabel(target);
  if (label && name.text === 'click') return `Click ${label}.`;
  if (label && name.text === 'fill') return `Enter ${valueOf(call.arguments[0], data)} into ${label}.`;
  if (label && name.text === 'press') return `Press ${valueOf(call.arguments[0], data)} on ${label}.`;
}

// Describe known checks and use the spec author's comment when a matcher is more involved.
function describeCheck(call, file, data) {
  if (!ts.isPropertyAccessExpression(call.expression)) return;
  const { expression, name } = call.expression;
  const receiver = expression.getText(file);
  if (!/^expect(?:\(|\.)/.test(receiver)) return;
  const inner = ts.isCallExpression(expression) ? expression.arguments[0] : undefined;
  const target = inner && (ts.isCallExpression(inner) ? inner.expression : inner).getText(file);
  const matcher = name.text;
  if (receiver.endsWith('.not')) return 'Verify the condition shown on this source line.';
  if (matcher === 'toHaveURL' && target === 'page') return `The browser reaches ${valueOf(call.arguments[0], data)}.`;
  if (matcher === 'toHaveValue' && target === 'jobsPage.keywordField') return `The search field contains ${valueOf(call.arguments[0], data)}.`;
  if (target && Object.hasOwn(checks, target)) {
    if (matcher === 'toHaveCount' && call.arguments[0]?.getText() !== '0') return `The number of matching results is ${valueOf(call.arguments[0], data)}.`;
    if (['toBeVisible', 'toHaveCount', 'toBeHidden', 'toBeDisabled'].includes(matcher)) return checks[target];
  }
  const parameter = /searchParams\.get\((['"])(keywords|tags4)\1\)/.exec(receiver)?.[2];
  if (parameter === 'keywords' && matcher === 'toBe') return `The active search keyword is ${valueOf(call.arguments[0], data)}.`;
  if (parameter === 'tags4' && matcher === 'toBe') return `The active work style filter is ${valueOf(call.arguments[0], data)}.`;
  if (parameter === 'tags4' && matcher === 'toBeNull') return 'The work style filter is removed.';
  if (receiver.includes('new URL(page.url()).pathname') && matcher === 'toMatch') return 'The browser reaches a job detail page with a numeric job ID.';
  const label = locatorLabel(inner);
  if (label && matcher === 'toBeVisible') return `Confirm ${label} is visible.`;
  if (label && matcher === 'toHaveText') return `Confirm ${label} displays ${valueOf(call.arguments[0], data)}.`;
  return 'Verify the condition shown on this source line.';
}

// Translate each executable statement into a reader row without expanding arbitrary application code.
function readSteps(body, file, data) {
  const steps = [];
  for (const statement of body.statements) {
    const line = file.getLineAndCharacterOfPosition(statement.getStart(file)).line + 1;
    const comment = nearbyComment(statement, file);
    if (ts.isTryStatement(statement)) {
      steps.push({ kind: 'Group', text: 'Run the main scenario.', line, steps: readSteps(statement.tryBlock, file, data) });
      if (statement.catchClause) steps.push({ kind: 'Source', text: 'Review what happens if this block fails.', line: file.getLineAndCharacterOfPosition(statement.catchClause.getStart(file)).line + 1 });
      if (statement.finallyBlock) steps.push({ kind: 'Group', text: 'Always run the cleanup or reporting steps.', line: file.getLineAndCharacterOfPosition(statement.finallyBlock.getStart(file)).line + 1, steps: readSteps(statement.finallyBlock, file, data) });
      continue;
    }

    const variable = ts.isVariableStatement(statement);
    const expressions = variable
      ? statement.declarationList.declarations.map(item => item.initializer)
      : [ts.isExpressionStatement(statement) || ts.isReturnStatement(statement) ? statement.expression : undefined];
    for (let expression of expressions) {
      const awaited = expression && ts.isAwaitExpression(expression);
      if (awaited) expression = expression.expression;
      if (expression && ts.isCallExpression(expression)) {
        const method = expression.expression.getText(file);
        const action = Object.hasOwn(actions, method) ? actions[method] : undefined;
        const check = describeCheck(expression, file, data);
        if (action) steps.push({ kind: 'Action', text: action(valueOf(expression.arguments[0], data)), line });
        else if (check) steps.push({ kind: 'Check', text: check.startsWith('Verify the condition') && comment ? comment : check, line });
        else if (describeDirectAction(expression, data)) steps.push({ kind: 'Action', text: describeDirectAction(expression, data), line });
        else if (method === 'test.step' && expression.arguments[0] && ts.isStringLiteralLike(expression.arguments[0]) && expression.arguments[1]?.body && ts.isBlock(expression.arguments[1].body)) {
          steps.push({ kind: 'Group', text: expression.arguments[0].text, line, steps: readSteps(expression.arguments[1].body, file, data) });
        } else if (method === 'measureNavigation') {
          steps.push({ kind: 'Action', text: `Collect browser load timings for ${valueOf(expression.arguments[1], data)}.`, line });
        } else if (method === 'measurements.push' && expression.arguments[0] && ts.isAwaitExpression(expression.arguments[0]) && ts.isCallExpression(expression.arguments[0].expression)) {
          const work = expression.arguments[0].expression;
          if (work.expression.getText(file) === 'measureNavigation') {
            steps.push({ kind: 'Action', text: `Collect browser load timings for ${valueOf(work.arguments[1], data)}.`, line });
          } else {
            const callback = work.arguments[2];
            const nested = callback && ts.isArrowFunction(callback) && ts.isBlock(callback.body) ? readSteps(callback.body, file, data) : [];
            steps.push({ kind: 'Group', text: 'Collect a page sample in a fresh browser session.', line, steps: nested });
          }
        } else if (awaited || !variable) {
          const callback = expression.arguments.find(arg => (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) && ts.isBlock(arg.body));
          const nested = callback ? readSteps(callback.body, file, data) : undefined;
          steps.push({ kind: nested ? 'Group' : 'Source', text: comment ?? 'Review this operation in the source.', line, steps: nested });
        }
      } else if (!variable) {
        steps.push({ kind: 'Source', text: comment ?? 'Review this block in the source.', line });
      }
    }
  }
  return steps;
}

// Discover directly declared test cases and their source positions.
function readTests(name, text, data = {}, pageSources = {}) {
  const file = sourceFile(name, text);
  const explain = createExplainer(file, pageSources);
  const cases = [];

  // Attach explanations to each row, including nested steps.
  function annotate(steps) {
    return steps.map(step => ({ ...step, details: explain(step), steps: step.steps && annotate(step.steps) }));
  }
  function visit(node) {
    if (ts.isCallExpression(node) && /^(test|test\.(only|skip|fixme|fail))$/.test(node.expression.getText(file))) {
      const [title, options] = node.arguments;
      const handler = node.arguments.at(-1);
      if (title && ts.isStringLiteralLike(title) && handler && (ts.isArrowFunction(handler) || ts.isFunctionExpression(handler)) && ts.isBlock(handler.body)) {
        const tag = options && ts.isObjectLiteralExpression(options) && property(options, 'tag')?.initializer;
        const tags = tag ? (ts.isArrayLiteralExpression(tag) ? tag.elements : [tag]).filter(ts.isStringLiteralLike).map(item => item.text) : [];
        cases.push({ title: title.text, tags, modifier: node.expression.getText(file).split('.')[1], line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1, description: nearbyComment(node.parent, file), steps: annotate(readSteps(handler.body, file, data)) });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return cases;
}

module.exports = { readSearchData, readTests };
