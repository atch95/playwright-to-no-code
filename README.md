# Playwright to No Code

Read a Playwright test as a sequence of actions and expected results in VS Code. Expand any step to see how it works, why it is there, and the functions and locators it uses. Source links open the matching line in the test or a recognized helper.

## Install in VS Code

1. Download the `.vsix` file in the **Assets** section of the [latest release](https://github.com/atch95/playwright-to-no-code/releases/latest).
2. In the VS Code Command Palette (`Ctrl+Shift+P` on Windows and Linux, `Cmd+Shift+P` on macOS), choose **Extensions: Install from VSIX...** and select the file.
3. Open a `.spec.ts` or `.spec.js` file and choose **Playwright: Read Test as Steps**. You can also right-click a spec in Explorer to find the command.

The same VSIX works in desktop VS Code 1.90 or later on Windows, macOS, and Linux. If you prefer the terminal, run `code --install-extension playwright-to-no-code-1.2.0.vsix` from the directory containing that file, using the filename for your release.

## Updates

Run **Playwright to No Code: Check for Updates** from the Command Palette. If a newer stable GitHub release is available, choose **Install Update**. The extension checks the asset against GitHub’s SHA-256 digest and hands it to VS Code’s installer. You can also download a release and install it from VSIX at any time.

To get update notifications, turn on **Playwright to No Code: Check For Updates On Open** in Settings. The reader checks at most once per day while this setting is enabled. Installation always requires your approval.

## What the reader understands

- Directly declared tests with literal titles, tags, and named `test.step()` blocks.
- Common Playwright actions, assertions, and accessible locators.
- The Aon example project’s page objects and plain-text test data when those files are present locally.

Custom logic and dynamically generated tests may need source review. The reader works from the current editor buffer and never runs the tests. The reader processes source files locally. The optional updater contacts GitHub for releases and packages.

## Develop and package

Use Node.js 22 or later. Run `npm ci`, then `npm test`. Run `npm run package` to generate a VSIX from the current version in `package.json`.

For a new GitHub release, package the extension, create a release tagged `vMAJOR.MINOR.PATCH`, and attach the VSIX named `playwright-to-no-code-MAJOR.MINOR.PATCH.vsix` before publishing it. The updater reads only the latest stable release.

See [Marketplace publishing](MARKETPLACE.md) for the Microsoft publisher setup and distribution options.

## License

[MIT](LICENSE)
