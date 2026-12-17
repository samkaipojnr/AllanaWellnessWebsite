import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES = ['/', '/privacy.html', '/terms.html', '/cookies.html', '/refund-policy.html'];
const ORIGIN = 'http://127.0.0.1:8771';

function track(page) {
  const errors = [];
  const external = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(ORIGIN) && !r.url().startsWith('data:')) external.push(r.url()); });
  return { errors, external };
}

async function revealAll(page) {
  await page.evaluate(() => document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in')));
  await page.waitForTimeout(1100);
}

for (const path of PAGES) {
  test.describe('page ' + path, () => {
    test('loads clean: no errors, cookies, storage or external requests', async ({ page, context }) => {
      const t = track(page);
      const res = await page.goto(path);
      expect(res.status()).toBe(200);
      await page.waitForLoadState('networkidle');
      await page.mouse.wheel(0, 4000);
      await page.waitForTimeout(400);
      expect(t.errors).toEqual([]);
      expect(t.external).toEqual([]);
      expect(await context.cookies()).toEqual([]);
      const storage = await page.evaluate(() => localStorage.length + sessionStorage.length);
      expect(storage).toBe(0);
    });

    test('structure: lang, one h1, skip link, landmarks, title, description', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('lang', 'en-NZ');
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('a.skip-link')).toHaveAttribute('href', '#main');
      await expect(page.locator('main#main')).toHaveCount(1);
      await expect(page.locator('header.site-header')).toHaveCount(1);
      await expect(page.locator('footer.site-footer')).toHaveCount(1);
      expect((await page.title()).length).toBeGreaterThan(10);
      expect(await page.locator('meta[name=description]').getAttribute('content')).toBeTruthy();
      // heading levels never skip
      const levels = await page.$$eval('h1,h2,h3,h4,h5,h6', (hs) => hs.map((h) => Number(h.tagName[1])));
      for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
    });

    test('footer website details and legal links', async ({ page }) => {
      await page.goto(path);
      const f = page.locator('footer.site-footer');
      for (const txt of ['Allana Wellness', '[Legal entity name]', '[NZBN / Company number]', 'Auckland, New Zealand', '[Venue / business address]', '[Email address]', '[Phone number]', '© 2026 Allana Wellness. All rights reserved.']) {
        await expect(f).toContainText(txt);
      }
      for (const href of ['privacy.html', 'terms.html', 'cookies.html', 'refund-policy.html']) {
        await expect(f.locator('a[href="' + href + '"]')).toHaveCount(1);
      }
      const res = await Promise.all(['privacy.html', 'terms.html', 'cookies.html', 'refund-policy.html'].map((h) => page.request.get('/' + h)));
      res.forEach((r) => expect(r.status()).toBe(200));
    });

    test('all images have alt attributes', async ({ page }) => {
      await page.goto(path);
      const missing = await page.$$eval('img', (imgs) => imgs.filter((i) => !i.hasAttribute('alt')).map((i) => i.src));
      expect(missing).toEqual([]);
      await page.$$eval('img', (imgs) => imgs.forEach((i) => { i.loading = 'eager'; }));
      const broken = await page.$$eval('img', (imgs) => Promise.all(imgs.map((i) => i.decode().then(() => null, () => i.src)))).then((a) => a.filter(Boolean));
      expect(broken).toEqual([]);
    });

    for (const width of [320, 390]) {
      test('no horizontal overflow at ' + width + 'px', async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await revealAll(page);
        const sw = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(sw).toBeLessThanOrEqual(width);
        const wide = await page.evaluate((w) => Array.from(document.querySelectorAll('main *, footer *, header *'))
          .filter((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.right > w + 1 && cs.position !== 'fixed' && !el.closest('.hero-art') && !el.closest('[hidden]'); })
          .map((el) => el.tagName + '.' + el.className).slice(0, 5), width);
        expect(wide).toEqual([]);
      });
    }

    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      test('axe WCAG 2.1 A/AA at ' + vp.width + 'px', async ({ page }) => {
        await page.setViewportSize(vp);
        await page.goto(path);
        await revealAll(page);
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        const summary = results.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | '));
        expect(summary).toEqual([]);
      });
    }
  });
}

test('legal pages show draft notice and last-updated date', async ({ page }) => {
  for (const p of PAGES.slice(1)) {
    await page.goto(p);
    await expect(page.locator('.draft-notice')).toContainText('Draft for review');
    await expect(page.locator('.updated')).toHaveText('Last updated 17 December 2026');
  }
  await page.goto('/privacy.html');
  for (const t of ['Privacy Act 2020', 'IPP 3A', '1 May 2026', 'IPP 12', '20 working days', 'Unsolicited Electronic Messages Act 2007', 'privacy.org.nz', '[Privacy Officer name]']) await expect(page.locator('main')).toContainText(t);
  await page.goto('/terms.html');
  for (const t of ['Health & wellbeing disclaimer', 'Consumer Guarantees Act 1993', 'Fair Trading Act 1986', 'laws of New Zealand']) await expect(page.locator('main')).toContainText(t);
});

test.describe('enquiry form', () => {
  test('consent is required (JS): blocks submit and announces errors', async ({ page }) => {
    const t = track(page);
    await page.goto('/#enquire');
    await page.fill('#f-name', 'Test Person');
    await page.fill('#f-email', 'test@example.com');
    await page.click('#enquiry-form button[type=submit]');
    await expect(page.locator('#error-summary')).toBeVisible();
    await expect(page.locator('#error-summary')).toBeFocused();
    await expect(page.locator('#f-consent')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#f-consent-error')).toContainText('Privacy Policy');
    await expect(page.locator('#form-status')).toHaveText('');
    expect(page.url()).not.toContain('test%40example.com');
    expect(page.url()).not.toContain('Test');
    // now consent and submit: placeholder endpoint sends nothing
    await page.check('#f-consent');
    await page.click('#enquiry-form button[type=submit]');
    await expect(page.locator('#form-status')).toContainText('not connected yet');
    await expect(page.locator('#error-summary')).toBeHidden();
    expect(t.external).toEqual([]);
    await expect(page.locator('#f-consent')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#f-marketing')).not.toBeChecked();
  });

  test('consent and marketing boxes start unchecked and are separate', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#f-consent')).not.toBeChecked();
    await expect(page.locator('#f-marketing')).not.toBeChecked();
    await expect(page.locator('#f-marketing')).not.toHaveAttribute('required', /.*/);
    await expect(page.locator('#enquiry-form')).toHaveAttribute('method', 'post');
    await expect(page.locator('label[for=f-consent] a[href="privacy.html"]')).toHaveCount(1);
    await expect(page.locator('label[for=f-consent] a[href="terms.html"]')).toHaveCount(1);
  });

  test('invalid email is flagged with aria-invalid and message', async ({ page }) => {
    await page.goto('/');
    await page.fill('#f-name', 'Test');
    await page.fill('#f-email', 'nope');
    await page.check('#f-consent');
    await page.click('#enquiry-form button[type=submit]');
    await expect(page.locator('#f-email')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#f-email-error')).toContainText('valid email');
  });

  test('workshop CTA prefills the form', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-workshop="workshop-2"]').click();
    await expect(page.locator('#f-workshop')).toHaveValue('workshop-2');
    await expect(page.locator('#f-name')).toBeFocused();
    await expect(page.locator('#enquire')).toBeInViewport();
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('consent blocks native submission and PII never enters the URL', async ({ page }) => {
    const posts = [];
    page.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });
    await page.goto('/');
    await page.fill('#f-name', 'No Script');
    await page.fill('#f-email', 'noscript@example.com');
    await page.click('#enquiry-form button[type=submit]');
    await page.waitForTimeout(500);
    expect(posts).toEqual([]);
    expect(page.url()).not.toContain('noscript');
    expect(await page.$eval('#f-consent', (el) => el.validity.valueMissing)).toBe(true);
    // content (reveals, FAQ answers) is visible without JS
    await expect(page.locator('#faq-a5')).toBeVisible();
    await expect(page.locator('#philosophy-title')).toBeVisible();
  });
});

test.describe('keyboard', () => {
  test('skip link and tab order reach main content and form', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.locator('a.skip-link')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
    // keyboard-only form completion
    await page.locator('#f-name').focus();
    await page.keyboard.type('Key Board');
    await page.keyboard.press('Tab');
    await expect(page.locator('#f-email')).toBeFocused();
    await page.keyboard.type('kb@example.com');
    await page.keyboard.press('Tab'); // phone
    await page.keyboard.press('Tab'); // select
    await expect(page.locator('#f-workshop')).toBeFocused();
    await page.keyboard.press('Tab'); // message
    await page.keyboard.press('Tab'); // consent
    await expect(page.locator('#f-consent')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.locator('#f-consent')).toBeChecked();
    await page.keyboard.press('Tab'); // Privacy Policy link in consent label
    await expect(page.locator('label[for=f-consent] a[href="privacy.html"]')).toBeFocused();
    await page.keyboard.press('Tab'); // Terms link
    await page.keyboard.press('Tab');
    await expect(page.locator('#f-marketing')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#enquiry-form button[type=submit]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#form-status')).toContainText('not connected yet');
    // focus is visibly outlined
    await page.locator('#f-name').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const outline = await page.$eval('#f-name', (el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
  });

  test('FAQ accordion works with keyboard', async ({ page }) => {
    await page.goto('/');
    const q = page.locator('#faq-q1');
    await expect(q).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#faq-a1')).toBeHidden();
    await q.focus();
    await page.keyboard.press('Enter');
    await expect(q).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#faq-a1')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.locator('#faq-a1')).toBeHidden();
  });

  test('mobile menu: opens, traps focus, closes on Escape and restores focus', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const toggle = page.locator('.menu-toggle');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#mobile-menu')).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#mobile-menu .menu-close')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#mobile-menu a.btn')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#mobile-menu .menu-close')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#mobile-menu')).toBeHidden();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // link closes the menu
    await toggle.click();
    await page.locator('#mobile-menu a[href="#faq"]').click();
    await expect(page.locator('#mobile-menu')).toBeHidden();
  });
});

test('reduced motion: content visible immediately', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(ORIGIN + '/');
  const hidden = await page.$$eval('[data-reveal]', (els) => els.filter((e) => getComputedStyle(e).opacity !== '1').length);
  expect(hidden).toBe(0);
  await ctx.close();
});
