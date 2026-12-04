# Playwright to No Code

Read **TypeScript and JavaScript Playwright tests** as a sequence of actions and expected results in VS Code. Expand any step to see how it works, why it is there, and the functions and locators it uses. Source links open the matching line in the test or a recognized helper.

## Install in VS Code

1. Download the `.vsix` file in the **Assets** section of the [latest release](https://github.com/atch95/playwright-to-no-code/releases/latest).
2. In the VS Code Command Palette (`Ctrl+Shift+P` on Windows and Linux, `Cmd+Shift+P` on macOS), choose **Extensions: Install from VSIX...** and select the file.
3. Open a `.spec.ts` or `.spec.js` file and choose **Playwright: Read Test as Steps**. You can also right-click a spec in Explorer to find the command.

The same VSIX works in desktop VS Code 1.90 or later on Windows, macOS, and Linux. If you prefer the terminal, run `code --install-extension playwright-to-no-code-1.2.0.vsix` from the directory containing that file, using the filename for your release.

### Install with Claude, Codex, or another coding assistant

Copy this prompt into an assistant with access to your local terminal. If the assistant runs in a remote workspace or only has chat access, use the manual VSIX steps above on the computer where VS Code is installed.

```text
Install Playwright to No Code in my local desktop VS Code. Download the .vsix asset from the latest official release at https://github.com/atch95/playwright-to-no-code/releases/latest. Run `code --install-extension <path-to-downloaded-vsix>` and verify that `code --list-extensions --show-versions` includes `atch95.playwright-to-no-code`. Then tell me to open a Playwright spec and run “Playwright: Read Test as Steps” from the Command Palette. If you cannot access my local VS Code, show me the manual steps instead.
```

## Updates

Run **Playwright to No Code: Check for Updates** from the Command Palette. If a newer stable GitHub release is available, choose **Install Update**. The extension checks the asset against GitHub’s SHA-256 digest and hands it to VS Code’s installer. You can also download a release and install it from VSIX at any time.

To get update notifications, turn on **Playwright to No Code: Check For Updates On Open** in Settings. The reader checks at most once per day while this setting is enabled. Installation always requires your approval.

## What the reader understands

- **TypeScript** `.spec.ts`, `.spec.tsx`, `.spec.mts`, `.spec.cts` and **JavaScript** `.spec.js`, `.spec.jsx`, `.spec.mjs`, `.spec.cjs`.
- Directly declared tests with literal titles, tags, and named `test.step()` blocks.
- Common Playwright actions, assertions, and accessible locators.
- The Aon example project’s page objects and plain-text test data when those files are present locally.

The reader parses source from the current editor buffer. It does not require a TypeScript build, a running test suite, or an AI account. Dynamic test generation, computed test titles, and arbitrary custom helpers can require source review. Reading a spec stays local. The optional updater contacts GitHub for releases and packages.

## Develop and package

Use Node.js 22 or later. Run `npm ci`, then `npm test`. Run `npm run package` to generate a VSIX from the current version in `package.json`.

For a new GitHub release, package the extension, create a release tagged `vMAJOR.MINOR.PATCH`, and attach the VSIX named `playwright-to-no-code-MAJOR.MINOR.PATCH.vsix` before publishing it. The updater reads only the latest stable release.

See [Marketplace publishing](MARKETPLACE.md) for the Microsoft publisher setup and distribution options.

## License

[MIT](LICENSE)
