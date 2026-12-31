<img src="assets/logo.png" alt="WCAG Accessibility Toolkit logo" width="96">

# WCAG Accessibility Toolkit

WCAG 2.2 accessibility guidance and an MCP server that scans live pages and HTML snippets with Playwright and axe-core. Level AA is the default. Automated scans report detectable violations and checks needing review; they do not establish full WCAG conformance.

![Page scan listing three accessibility violations on a sample page](assets/previews/preview-1.png)

*Output of the real server for a sample page, shortened.*

## Preview

| | | |
|---|---|---|
| <img src="assets/previews/preview-1.png" alt="WCAG Accessibility Toolkit preview 1" /> | <img src="assets/previews/preview-2.png" alt="WCAG Accessibility Toolkit preview 2" /> | <img src="assets/previews/preview-3.png" alt="WCAG Accessibility Toolkit preview 3" /> |
| <img src="assets/previews/preview-4.png" alt="WCAG Accessibility Toolkit preview 4" /> | <img src="assets/previews/preview-5.png" alt="WCAG Accessibility Toolkit preview 5" /> | <img src="assets/previews/preview-6.png" alt="WCAG Accessibility Toolkit preview 6" /> |

## Features

- `audit_page`: run axe-core on an HTTP(S) page using Playwright.
- `audit_html`: scan supplied HTML in a browser context with external network requests blocked.
- `inspect_accessibility_tree`: return a Playwright ARIA snapshot for a URL ([example](assets/previews/preview-2.png)).
- `check_contrast`: calculate WCAG contrast ratios for opaque hex colors ([example](assets/previews/preview-3.png)).
- `search_criteria`: search a small sample catalog of five WCAG criteria.
- `generate_report`: format supplied findings for an audit summary.
- `skills/wcag-audit`: audit workflow and guidance for AI coding agents.

The audit output includes rule IDs, impact, affected selectors and DOM snippets, automated status, and axe-core's incomplete checks for manual review. Axe tag scopes are useful filters but do not map perfectly to standalone WCAG 2.2 conformance levels. A no-violations result is not a conformance claim.

## Requirements and setup

- Node.js 20 or newer
- Chromium browser installed for Playwright

The package is not published on npm, so install it from source:

```sh
git clone https://github.com/qalvinahmad/wcag-mcp.git
cd wcag-mcp
npm ci
npx playwright install chromium
npm run build
npm test
```

Start the MCP server over stdio:

```sh
npm start
```

Example MCP client configuration:

```json
{
  "mcpServers": {
    "wcag-accessibility-toolkit": {
      "command": "node",
      "args": ["/absolute/path/to/wcag-mcp/dist/src/cli.js"]
    }
  }
}
```

## MCP tool examples

`audit_page` accepts a URL and optional level (`A`, `AA`, or `AAA`) and timeout in milliseconds. It uses axe-core tags for the selected level and returns violations plus checks requiring manual review. The scan starts after the page has loaded and, for up to 5 seconds, waits for its network traffic to stop. The result includes the final address, the HTTP status and `warnings`, for example when the server returned an error page.

The page is opened from your computer, so local addresses such as `http://localhost:3000` work. Only let your assistant scan addresses you trust.

`audit_html` accepts an HTML string and optional level. The input is limited to 1 MB. HTTP requests and WebSockets are blocked while it is evaluated, so external styles and images are not applied. Scripts in the HTML still run inside the browser. A fragment without `<html>`, `<head>` or a doctype is not checked for a page title or page language ([example](assets/previews/preview-4.png)).

`inspect_accessibility_tree` accepts a URL and returns a browser ARIA snapshot. It is a debugging aid, not a screen-reader simulation.

`check_contrast` accepts `foreground` and `background` as opaque `#RGB` or `#RRGGBB` values. Transparent colors are rejected because their effective color depends on the composited background. The result covers AA and AAA for normal and large text, and the ratio is rounded down.

`search_criteria` accepts a criterion ID, level, or search phrase. The local catalog holds five criteria, not the full WCAG success-criteria database; see the official [WCAG 2.2 Quick Reference](https://www.w3.org/WAI/WCAG22/quickref/).

`generate_report` accepts findings and returns a concise text report.

## Audit limitations

axe-core detects a useful subset of accessibility issues. It cannot verify all WCAG success criteria or judge context-dependent content such as whether alternative text is meaningful. Review incomplete results, test keyboard and screen-reader behavior, and evaluate applicable criteria manually. The selected level scopes axe rule tags; it is not an exhaustive criterion-level conformance filter. axe-core has one WCAG 2.2 rule, target size, which is Level AA. Do not claim 100% WCAG compliance based on automated results alone.

## Tech stack

TypeScript · Node.js · Model Context Protocol · Playwright · axe-core · Zod · Vitest

## How it works

1. Your MCP client starts the server as a local process and talks to it over standard input and output.
2. For `audit_page`, it opens the address in a headless Chromium browser on your computer and waits for the page to load and settle.
3. axe-core runs inside the page with the rules for the level you chose: A, AA or AAA.
4. The result is split into two lists: violations, with the affected elements, and checks that a person has to review.
5. Warnings are added when the scan may not describe the page you meant, for example after a server error.

`audit_html` does the same for a piece of HTML, with the network switched off. `check_contrast` is a calculation and opens no browser.

## Documentation

- [Documentation](docs/README.md): features, platforms and how to try it
- [Changelog](CHANGELOG.md): what changed and when

## Reference projects

This implementation was informed by the criterion-based workflow and skill structure in [digital-accessibility-skill](https://github.com/Gabriel-Dalton/digital-accessibility-skill), the WCAG 2.2 review boundaries in [wcag-ai-skill](https://github.com/Raze-Systems/wcag-ai-skill), the normalized audit output and Playwright/axe integration described by [accessibility-mcp](https://github.com/Duds/accessibility-mcp), and the focused scan-tool approach in [playwright-accessibility-mcp-server](https://github.com/deepakkamboj/playwright-accessibility-mcp-server). The project integrates [axe-core](https://github.com/dequelabs/axe-core) as its scanning engine. These projects are references; their source files are not copied into this repository.

## License

[MIT](LICENSE). This is an independent project, not affiliated with or endorsed by W3C or Deque Systems. axe-core and Playwright are installed as dependencies under their own licenses.

| | |
|---|---|
| ![](assets/previews/preview-5.png) | ![](assets/previews/preview-6.png) |

[Watch the demo video](assets/demo.mp4)
