import { chromium } from 'playwright';
import {
  type AuditLevel,
  type AuditPageResult,
  scanPageContent,
} from './audit-page.js';

export async function auditHtml(
  html: string,
  options: { level?: AuditLevel } = {},
): Promise<AuditPageResult> {
  if (html.trim().length === 0) {
    throw new Error('HTML input must not be empty.');
  }
  if (Buffer.byteLength(html, 'utf8') > 1_000_000) {
    throw new Error('HTML input must be no larger than 1 MB.');
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    // Routes do not cover WebSockets, so those are closed separately.
    await context.routeWebSocket(/.*/, (socket) => socket.close());
    await context.route('**/*', (route) => route.abort());
    await context.setOffline(true);
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 10_000 });

    const fragment = !/<(!doctype|html|head)[\s>]/i.test(html);
    const result = await scanPageContent(page, 'HTML snippet', options.level ?? 'AA', { fragment });
    if (fragment) {
      result.warnings.push('The input is a fragment, so the page title and page language were not checked.');
    }

    return result;
  } finally {
    await browser.close();
  }
}
