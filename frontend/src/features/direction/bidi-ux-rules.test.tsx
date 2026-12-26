import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { MarkdownViewer } from '../rendering/MarkdownViewer';
import {
  applyDominanceDirection,
  detectDocumentDirection,
  getTextDirection,
} from './autoDirection';

describe('Bidi UX Rules Specification (RTL/LTR Markdown Reader)', () => {
  describe('1. Document Direction Detection (majority of prose blocks)', () => {
    it('returns rtl for a Persian document that starts with an English heading', () => {
      const md = `
# Architecture Overview

این سند معماری سیستم را توضیح می‌دهد.

هدف اصلی جداسازی لایه رابط کاربری و هسته است.

تمام عملیات فایل در سمت Go انجام می‌شود.
      `;
      expect(detectDocumentDirection(md)).toBe('rtl');
    });

    it('ignores YAML front matter, fenced code blocks, URLs, and file paths', () => {
      const md = `---
title: English Front Matter Title
author: Developer
description: Lots of English words in metadata
---

\`\`\`ts
const veryLongCodeBlock = "with many English identifiers and comments";
function doSomething() { return true; }
\`\`\`

برای دانلود به https://example.com/some/very/long/english/url/path مراجعه کنید.

فایل در مسیر /home/user/projects/markdown-viewer/src/index.ts قرار دارد.
      `;
      expect(detectDocumentDirection(md)).toBe('rtl');
    });

    it('returns ltr for a predominantly English document with occasional Persian words', () => {
      const md = `
# System Architecture

The presentation layer is built with React and TypeScript.

The core layer is implemented in Go with strict security boundaries.

Single word: سلام.
      `;
      expect(detectDocumentDirection(md)).toBe('ltr');
    });
  });

  describe('2. Block Detection (~30% Persian word threshold & stripping)', () => {
    it('resolves "React یک کتابخانه..." to rtl despite starting with Latin', () => {
      expect(
        getTextDirection('React یک کتابخانه برای ساخت رابط کاربری است.', 'ltr', 'p')
      ).toBe('rtl');
    });

    it('resolves mostly English paragraph with one Persian word (<30%) to ltr', () => {
      expect(
        getTextDirection('This is a long English paragraph with one کلمه.', 'rtl', 'p')
      ).toBe('ltr');
    });

    it('strips URLs and file paths before evaluating direction', () => {
      expect(
        getTextDirection(
          'مستندات در https://developer.apple.com/design/human-interface-guidelines/right-to-left است.',
          'ltr',
          'p'
        )
      ).toBe('rtl');
      expect(
        getTextDirection(
          'فایل /usr/local/share/applications/lumark.desktop موجود است.',
          'ltr',
          'p'
        )
      ).toBe('rtl');
    });

    it('falls back to document direction when block has only digits/emojis/punctuation', () => {
      expect(getTextDirection('12345678', 'rtl', 'p')).toBe('rtl');
      expect(getTextDirection('12345678', 'ltr', 'p')).toBe('ltr');
      expect(getTextDirection('🚨 2026-12-26', 'rtl', 'p')).toBe('rtl');
    });
  });

  describe('3. Explicit Author dir Precedence', () => {
    it('does not overwrite explicit author dir on paragraphs or headings', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <p id="explicit-ltr" dir="ltr">این یک پاراگراف فارسی با dir="ltr" صریح است.</p>
        <p id="explicit-rtl" dir="rtl">This is an English paragraph explicitly marked dir="rtl".</p>
        <h2 id="explicit-h2" dir="ltr">تیتر فارسی با جهت صریح</h2>
      `;

      applyDominanceDirection(container, 'rtl');

      const pLtr = container.querySelector('#explicit-ltr') as HTMLElement;
      expect(pLtr.getAttribute('dir')).toBe('ltr');
      expect(pLtr.style.textAlign).toBe('left');

      const pRtl = container.querySelector('#explicit-rtl') as HTMLElement;
      expect(pRtl.getAttribute('dir')).toBe('rtl');
      expect(pRtl.style.textAlign).toBe('right');

      const h2 = container.querySelector('#explicit-h2') as HTMLElement;
      expect(h2.getAttribute('dir')).toBe('ltr');
    });
  });

  describe('4. Paragraphs & Headings', () => {
    it('aligns paragraphs independently from content in an RTL document', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <p id="fa-p">این بخش دربارهٔ معماری برنامه است.</p>
        <p id="en-p">The presentation layer is built with React and TypeScript. It talks to the Go core through a small, typed bridge.</p>
      `;

      applyDominanceDirection(container, 'rtl');

      const faP = container.querySelector('#fa-p') as HTMLElement;
      expect(faP.getAttribute('dir')).toBe('rtl');
      expect(faP.style.textAlign).toBe('right');

      const enP = container.querySelector('#en-p') as HTMLElement;
      expect(enP.getAttribute('dir')).toBe('ltr');
      expect(enP.style.textAlign).toBe('left');
    });

    it('keeps heading alignment matching doc direction while setting text direction from content', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <h2 id="fa-h2">۱. فهرست وظایف</h2>
        <h2 id="en-h2">Security Boundaries</h2>
      `;

      applyDominanceDirection(container, 'rtl');

      const faH2 = container.querySelector('#fa-h2') as HTMLElement;
      expect(faH2.getAttribute('dir')).toBe('rtl');
      expect(faH2.style.textAlign).toBe('right');

      const enH2 = container.querySelector('#en-h2') as HTMLElement;
      expect(enH2.getAttribute('dir')).toBe('ltr');
      expect(enH2.style.textAlign).toBe('right');
    });
  });

  describe('5. Lists: Mixed, Pure English, Nested Sub-lists, and <bdi> Isolation', () => {
    it('never sets dir on <li> and wraps opposite-direction inline content in <bdi>', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <ul id="mixed">
          <li id="li-fa">نصب وابستگی‌ها</li>
          <li id="li-en">Run unit tests.</li>
          <li id="li-fa-2">ساخت خروجی نهایی</li>
        </ul>
      `;

      applyDominanceDirection(container, 'rtl');

      const ul = container.querySelector('#mixed') as HTMLElement;
      expect(ul.getAttribute('dir')).toBe('rtl');
      expect(ul.style.textAlign).toBe('right');

      const liFa = container.querySelector('#li-fa') as HTMLElement;
      const liEn = container.querySelector('#li-en') as HTMLElement;
      expect(liFa.getAttribute('dir')).toBeNull();
      expect(liEn.getAttribute('dir')).toBeNull();

      // Opposite-direction English item content is wrapped in <bdi dir="ltr">
      const bdi = liEn.querySelector('bdi[dir="ltr"]') as HTMLElement | null;
      expect(bdi).not.toBeNull();
      expect(bdi?.textContent).toBe('Run unit tests.');
    });

    it('makes a purely English top-level list LTR even inside an RTL document', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <ol id="en-only">
          <li>Install the dependencies.</li>
          <li>Run the build.</li>
        </ol>
      `;

      applyDominanceDirection(container, 'rtl');

      const ol = container.querySelector('#en-only') as HTMLElement;
      expect(ol.getAttribute('dir')).toBe('ltr');
      expect(ol.style.textAlign).toBe('left');
      ol.querySelectorAll('li').forEach((li) => {
        expect(li.getAttribute('dir')).toBeNull();
      });
    });

    it('keeps nested sub-list inheriting parent list direction (RTL parent -> English sub-list)', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <ul id="parent-fa">
          <li>آماده‌سازی محیط
            <ul id="child-en">
              <li id="child-li-1">Install <code>libgtk-4-dev</code></li>
              <li id="child-li-2">Configure the Go toolchain.</li>
            </ul>
          </li>
        </ul>
      `;

      applyDominanceDirection(container, 'rtl');

      const parent = container.querySelector('#parent-fa') as HTMLElement;
      const child = container.querySelector('#child-en') as HTMLElement;
      expect(parent.getAttribute('dir')).toBe('rtl');
      expect(child.getAttribute('dir')).toBe('rtl');

      const childLi1 = container.querySelector('#child-li-1') as HTMLElement;
      expect(childLi1.getAttribute('dir')).toBeNull();
      expect(childLi1.querySelector('bdi[dir="ltr"]')).not.toBeNull();
    });

    it('keeps nested sub-list inheriting parent list direction (LTR parent -> Persian sub-list)', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <ol id="parent-en">
          <li>Primary Application Architecture:
            <ul id="child-fa">
              <li id="fa-sub-1">لایهٔ هسته اجرایی با زبان Go پیاده‌سازی شده است.</li>
              <li id="en-sub-2">Presentation layer built with React and TypeScript.</li>
            </ul>
          </li>
          <li>Security Boundaries:</li>
        </ol>
      `;

      applyDominanceDirection(container, 'rtl');

      const parent = container.querySelector('#parent-en') as HTMLElement;
      const child = container.querySelector('#child-fa') as HTMLElement;
      expect(parent.getAttribute('dir')).toBe('ltr');
      expect(child.getAttribute('dir')).toBe('ltr');

      // Persian item inside LTR sub-list has NO dir on <li>, uses <bdi dir="rtl">
      const faSub1 = container.querySelector('#fa-sub-1') as HTMLElement;
      expect(faSub1.getAttribute('dir')).toBeNull();
      expect(faSub1.querySelector('bdi[dir="rtl"]')).not.toBeNull();
    });
  });

  describe('6. Blockquotes (standalone vs inside list)', () => {
    it('sets standalone blockquote direction from its own content', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <blockquote id="en-bq">Exception handling must never expose internal memory dumps to end users.</blockquote>
        <blockquote id="fa-bq">این یک نقل‌قول فارسی است.</blockquote>
      `;

      applyDominanceDirection(container, 'rtl');

      const enBq = container.querySelector('#en-bq') as HTMLElement;
      expect(enBq.getAttribute('dir')).toBe('ltr');
      expect(enBq.style.textAlign).toBe('left');

      const faBq = container.querySelector('#fa-bq') as HTMLElement;
      expect(faBq.getAttribute('dir')).toBe('rtl');
      expect(faBq.style.textAlign).toBe('right');
    });

    it('keeps blockquote inside a list inheriting list container direction while inner <p> follows content', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <ul id="rtl-list">
          <li>نکتهٔ دوم:
            <blockquote id="nested-bq"><p id="nested-p">Never expose stack traces.</p></blockquote>
          </li>
        </ul>
      `;

      applyDominanceDirection(container, 'rtl');

      const list = container.querySelector('#rtl-list') as HTMLElement;
      const nestedBq = container.querySelector('#nested-bq') as HTMLElement;
      const nestedP = container.querySelector('#nested-p') as HTMLElement;

      expect(list.getAttribute('dir')).toBe('rtl');
      expect(nestedBq.getAttribute('dir')).toBe('rtl');
      expect(nestedP.getAttribute('dir')).toBe('ltr');
    });
  });

  describe('7. Tables', () => {
    it('sets direction on the whole <table> based on header + majority rows', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <table id="fa-table">
          <thead><tr><th>قابلیت</th><th>فرمان</th><th>زمان</th></tr></thead>
          <tbody>
            <tr><td>آزمون</td><td><code>npm run test</code></td><td>۱۲ ثانیه</td></tr>
            <tr><td>Lint</td><td><code>golangci-lint run</code></td><td>۴۰ ثانیه</td></tr>
          </tbody>
        </table>
        <table id="en-table">
          <thead><tr><th>Feature</th><th>Command</th><th>Duration</th></tr></thead>
          <tbody>
            <tr><td>Tests</td><td><code>npm run test</code></td><td>12s</td></tr>
            <tr><td>Lint</td><td><code>golangci-lint run</code></td><td>40s</td></tr>
          </tbody>
        </table>
      `;

      applyDominanceDirection(container, 'rtl');

      expect(container.querySelector('#fa-table')?.getAttribute('dir')).toBe('rtl');
      expect(container.querySelector('#en-table')?.getAttribute('dir')).toBe('ltr');
    });

    it('never sets auto dir on <th>/<td> and isolates opposite-direction cells with <bdi>', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <div class="table-wrapper" id="tw">
          <table id="mixed-fa-table">
            <thead>
              <tr>
                <th id="h-fa">عملیات</th>
                <th id="h-en1">Local Admin</th>
                <th id="h-en2">Online Admin</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td id="c-fa">خواندن محتوا</td>
                <td id="c-en">Filesystem</td>
                <td id="c-mixed-fa">ایجاد Commit</td>
              </tr>
              <tr>
                <td id="c-en-row">Affiliate Programs</td>
                <td id="c-code"><code>content/articles/</code></td>
                <td id="c-mixed-rtl">Astro + React در صورت نیاز</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;

      applyDominanceDirection(container, 'rtl');

      const table = container.querySelector('#mixed-fa-table') as HTMLElement;
      expect(table.getAttribute('dir')).toBe('rtl');

      const wrapper = container.querySelector('#tw') as HTMLElement;
      expect(wrapper.getAttribute('dir')).toBe('rtl');

      // No auto dir attribute on any th/td so column alignment stays consistent
      table.querySelectorAll('th, td').forEach((cell) => {
        expect(cell.getAttribute('dir')).toBeNull();
      });

      // Opposite-direction header & cell text wrapped in <bdi dir="ltr">
      const hEn1 = container.querySelector('#h-en1') as HTMLElement;
      expect(hEn1.querySelector('bdi[dir="ltr"]')?.textContent).toBe('Local Admin');

      const cEn = container.querySelector('#c-en') as HTMLElement;
      expect(cEn.querySelector('bdi[dir="ltr"]')?.textContent).toBe('Filesystem');

      const cEnRow = container.querySelector('#c-en-row') as HTMLElement;
      expect(cEnRow.querySelector('bdi[dir="ltr"]')?.textContent).toBe('Affiliate Programs');

      // Mixed RTL-dominant cells (>=30% Persian words) stay RTL (no ltr <bdi> wrapper)
      const cMixedFa = container.querySelector('#c-mixed-fa') as HTMLElement;
      expect(cMixedFa.querySelector('bdi[dir="ltr"]')).toBeNull();

      const cMixedRtl = container.querySelector('#c-mixed-rtl') as HTMLElement;
      expect(cMixedRtl.querySelector('bdi[dir="ltr"]')).toBeNull();
    });

    it('maps GFM :--- and ---: to logical start/end inside RTL tables', () => {
      const container = document.createElement('div');
      container.innerHTML = `
        <table id="rtl-aligned">
          <thead>
            <tr>
              <th id="th-start" style="text-align: left;">قابلیت</th>
              <th id="th-center" style="text-align: center;">وضعیت</th>
              <th id="th-end" style="text-align: right;">توضیح</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td id="td-start" style="text-align: left;">SQLite / Database</td>
              <td id="td-center" style="text-align: center;">OK</td>
              <td id="td-end" style="text-align: right;">حذف از معماری</td>
            </tr>
          </tbody>
        </table>
      `;

      applyDominanceDirection(container, 'rtl');

      expect(container.querySelector('#rtl-aligned')?.getAttribute('dir')).toBe('rtl');
      expect((container.querySelector('#th-start') as HTMLElement).style.textAlign).toBe('start');
      expect((container.querySelector('#th-center') as HTMLElement).style.textAlign).toBe('center');
      expect((container.querySelector('#th-end') as HTMLElement).style.textAlign).toBe('end');
      expect((container.querySelector('#td-start') as HTMLElement).style.textAlign).toBe('start');
      expect((container.querySelector('#td-end') as HTMLElement).style.textAlign).toBe('end');
    });
  });

  describe('8. CSS Rules for Task Lists, Inline Code, Explicit Overrides, and Tables', () => {
    const cssPath = path.resolve(__dirname, '../rendering/markdown.css');
    const cssContent = fs.readFileSync(cssPath, 'utf-8');

    it('wraps nested sub-lists inside task list items onto a new line below parent text', () => {
      expect(cssContent).toMatch(/\.markdown-content\s+li\.task-list-item\s*\{[^}]*flex-wrap:\s*wrap/);
      expect(cssContent).toMatch(
        /\.markdown-content\s+li\.task-list-item\s*>\s*ul[\s\S]*?flex-basis:\s*100%/
      );
    });

    it('uses logical padding-inline-start for task list container', () => {
      expect(cssContent).toMatch(/\.markdown-content\s+ul\.contains-task-list\s*\{[^}]*padding-inline-start:\s*0/);
    });

    it('uses logical text-align: start for default tables', () => {
      expect(cssContent).toMatch(/\.markdown-content\s+table\s*\{[^}]*text-align:\s*start/);
    });

    it('isolates inline code as LTR', () => {
      expect(cssContent).toMatch(
        /\.markdown-content\s+code:not\(pre code\)\s*\{[^}]*direction:\s*ltr\s*!important;[^}]*unicode-bidi:\s*isolate/
      );
    });

    it('scopes RTL plaintext rule so it does not override explicit dir="ltr" or dir="rtl"', () => {
      expect(cssContent).not.toMatch(
        /\.markdown-content\[dir="rtl"\]\s*:is\(p,\s*h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6,\s*blockquote\)/
      );
    });
  });

  describe('9. End-to-End MarkdownViewer Integration', () => {
    it('renders mixed Persian/English document with correct container and <bdi> isolation', () => {
      const md = `
# Architecture Overview

این سند الگوهای پیچیدهٔ فهرست‌ها و عناصر تودرتو را آزمایش می‌کند.

The presentation layer is built with React and TypeScript. It communicates with the Go core through a typed bridge.

- نصب وابستگی‌ها
- Run unit tests.
  - Install \`libgtk-4-dev\`
  - Configure the Go toolchain.
- ساخت خروجی نهایی

1. Install the dependencies.
2. Run the build.
      `;

      const { container } = render(
        <MarkdownViewer content={md} directionPreference="auto" dominanceBidi={true} />
      );

      // Paragraphs independent
      const paragraphs = Array.from(container.querySelectorAll('p'));
      expect(paragraphs[0]).toHaveAttribute('dir', 'rtl');
      expect(paragraphs[1]).toHaveAttribute('dir', 'ltr');

      // Mixed top-level list: rtl with English item wrapped in <bdi dir="ltr">
      const uls = Array.from(container.querySelectorAll('ul'));
      const mixedUl = uls[0];
      expect(mixedUl).toHaveAttribute('dir', 'rtl');

      // Nested English sub-list inherits parent RTL direction
      const nestedUl = mixedUl.querySelector('ul');
      expect(nestedUl).toHaveAttribute('dir', 'rtl');
      const nestedItems = Array.from(nestedUl?.querySelectorAll('li') || []);
      expect(nestedItems[0].getAttribute('dir')).toBeNull();
      expect(nestedItems[0].querySelector('bdi[dir="ltr"]')).not.toBeNull();

      // Pure English top-level ordered list is LTR
      const ol = container.querySelector('ol');
      expect(ol).toHaveAttribute('dir', 'ltr');
    });
  });
});
