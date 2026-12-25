import { AxeBuilder } from '@axe-core/playwright';
import { chromium, type Page } from 'playwright';

export type AuditLevel = 'A' | 'AA' | 'AAA';

export type AuditPageOptions = {
  level?: AuditLevel;
  timeout?: number;
};

export type AuditPageResult = {
  url: string;
  /** Address and HTTP status of the page that was scanned, after redirects. */
  finalUrl?: string;
  httpStatus?: number | null;
  /** Reasons the scan may not describe the page you meant to audit. */
  warnings: string[];
  standard: 'WCAG 2.2';
  level: AuditLevel;
  automatedStatus: 'violations_found' | 'no_violations_detected';
  summary: {
    violations: number;
    affectedNodes: number;
    passedRules: number;
    needsReviewRules: number;
  };
  violations: Array<{
    id: string;
    impact: string | null;
    description: string;
    help: string;
    helpUrl: string;
    wcagTags: string[];
    nodes: Array<{
      target: string[];
      html: string;
      failureSummary: string | null;
    }>;
  }>;
  needsManualReview: Array<{
    id: string;
    description: string;
    help: string;
    helpUrl: string;
    nodes: number;
  }>;
  limitation: string;
};

const WCAG_TAGS: Record<AuditLevel, string[]> = {
  // axe-core has no WCAG 2.2 Level A tag; wcag22aa holds only Level AA rules.
  A: ['wcag2a', 'wcag21a'],
  AA: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
  AAA: ['wcag2a', 'wcag2aa', 'wcag2aaa', 'wcag21a', 'wcag21aa', 'wcag21aaa', 'wcag22aa'],
};

// Rules about the whole document, which a fragment cannot satisfy.
const DOCUMENT_RULES = ['document-title', 'html-has-lang'];

const SETTLE_TIMEOUT_MS = 5_000;

type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>;

export async function auditPage(
  url: string,
  options: AuditPageOptions = {},
): Promise<AuditPageResult> {
  const level = options.level ?? 'AA';
  const parsedUrl = new URL(url);

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Only http and https URLs can be audited.');
  }

  const timeout = options.timeout ?? 30_000;
  if (!Number.isInteger(timeout) || timeout < 1_000 || timeout > 120_000) {
    throw new Error('Audit timeout must be an integer between 1000 and 120000 milliseconds.');
  }

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const { finalUrl, httpStatus, warnings } = await openPage(page, parsedUrl.href, timeout);
    const result = await scanPageContent(page, parsedUrl.href, level);

    return { ...result, finalUrl, httpStatus, warnings };
  } finally {
    await browser.close();
  }
}

/** Opens a URL and waits for client-side rendering to finish where possible. */
export async function openPage(
  page: Page,
  url: string,
  timeout: number,
): Promise<{ finalUrl: string; httpStatus: number | null; warnings: string[] }> {
  const warnings: string[] = [];
  const response = await page.goto(url, { waitUntil: 'load', timeout });

  // Pages that poll or stream never become idle, so this wait is best effort.
  const settled = await page
    .waitForLoadState('networkidle', { timeout: Math.min(SETTLE_TIMEOUT_MS, timeout) })
    .then(() => true, () => false);
  if (!settled) {
    warnings.push('The page was still using the network when it was scanned. Content that loads later is not covered.');
  }

  const httpStatus = response?.status() ?? null;
  if (httpStatus !== null && httpStatus >= 400) {
    warnings.push(`The server answered with HTTP ${httpStatus}, so this is probably an error page and not the page you meant to scan.`);
  }

  return { finalUrl: page.url(), httpStatus, warnings };
}

export async function scanPageContent(
  page: Page,
  source: string,
  level: AuditLevel = 'AA',
  options: { fragment?: boolean } = {},
): Promise<AuditPageResult> {
  const builder = new AxeBuilder({ page }).withTags(WCAG_TAGS[level]);
  if (options.fragment) {
    builder.disableRules(DOCUMENT_RULES);
  }
  const results = await builder.analyze();

  return normalizeAxeResults(results, source, level);
}

export function normalizeAxeResults(
  results: AxeResults,
  url: string,
  level: AuditLevel,
): AuditPageResult {
  const violations = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact ?? null,
    description: violation.description,
    help: violation.help,
    helpUrl: violation.helpUrl,
    wcagTags: violation.tags.filter((tag) => tag.startsWith('wcag')),
    nodes: violation.nodes.map((node) => ({
      target: node.target.map(String),
      html: node.html,
      failureSummary: node.failureSummary ?? null,
    })),
  }));
  const needsManualReview = results.incomplete.map((item) => ({
    id: item.id,
    description: item.description,
    help: item.help,
    helpUrl: item.helpUrl,
    nodes: item.nodes.length,
  }));

  return {
    url,
    warnings: [],
    standard: 'WCAG 2.2',
    level,
    automatedStatus: violations.length > 0 ? 'violations_found' : 'no_violations_detected',
    summary: {
      violations: violations.length,
      affectedNodes: violations.reduce((total, violation) => total + violation.nodes.length, 0),
      passedRules: results.passes.length,
      needsReviewRules: needsManualReview.length,
    },
    violations,
    needsManualReview,
    limitation: 'Automated results cover only detectable rules. Axe tag scopes do not map perfectly to standalone WCAG 2.2 conformance levels. Review incomplete checks and perform manual and assistive-technology testing before making conformance claims.',
  };
}
