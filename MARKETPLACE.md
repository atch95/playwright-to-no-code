# Publish on the VS Code Marketplace

1. Sign in to the [Visual Studio Marketplace publisher portal](https://marketplace.visualstudio.com/manage) with a Microsoft account. Create or select your publisher. The package uses `atch95` as the intended publisher ID. If that ID is unavailable, set `publisher` in `package.json` to the ID you control and rebuild the VSIX. Choose the publisher ID carefully because it forms part of the extension’s identity.
2. Run `npm ci`, `npm test`, and `npm run package` from the repository. For the first listing, upload the resulting `.vsix` using **New extension → Visual Studio Code** in the publisher portal. The Marketplace validates the package before listing it.
3. Increment `version` before uploading each new build. VS Code can deliver future versions automatically to Marketplace installs. Keep using GitHub releases for users who installed the VSIX directly.

For automated Marketplace releases, use Microsoft's [GitHub Actions trusted publishing](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing) setup. This requires an authorized Marketplace publisher and a publishing policy linked to your GitHub workflow. Manual uploads can be done in the publisher portal.
