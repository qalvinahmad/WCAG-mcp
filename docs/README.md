# WCAG Accessibility Toolkit documentation

MCP server that lets an AI assistant scan live pages and HTML for WCAG 2.2 accessibility problems with Playwright and axe-core. It also checks colour contrast, shows the accessibility tree and includes an audit guide for coding agents.

## Contents

- [Try it](#try-it)
- [Features](#features)
- [Platforms and technology](#platforms-and-technology)
- [Source code](#source-code)

## Try it

- To install it yourself, follow the steps in the [README](../README.md).
- Watch the [promo video](../assets/demo.mp4).
- See the screenshots in the [README](../README.md).

## Features

- Scans live pages at WCAG level A, AA or AAA with axe-core
- Scans pasted HTML with HTTP and WebSocket traffic blocked
- Warns when the page is an error page or is still loading
- Lists checks that need manual review next to the violations
- Shows the accessibility tree of a page
- Colour contrast check for normal and large text
- Audit guide for AI coding agents

## Platforms and technology

| | |
|---|---|
| Version | 0.1.0 |
| Category | Developer Tools |
| Platforms | macOS, Windows, Linux |
| Built with | TypeScript, Node.js, Model Context Protocol, Playwright, axe-core, Zod, Vitest |

## Source code

The source code is in this repository. [How it works](../README.md#how-it-works) explains the main steps.

Changes are listed in the [changelog](../CHANGELOG.md).
