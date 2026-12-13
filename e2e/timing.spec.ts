import { test } from '@playwright/test';
import { fresh, ownAllT5s } from './helpers';
import { writeFileSync, mkdirSync } from 'node:fs';

test('measure input-to-degree and input-to-plan latency', async ({ page }, info) => {
  await fresh(page);
  await ownAllT5s(page);
  const samples: { degree: number; plan: number }[] = [];
  for (const v of ['1000000', '2500000', '4000000', '6000000', '9000000']) {
    const t = await page.evaluate(async (value) => {
      const input = [...document.querySelectorAll('label')].find((l) => l.textContent === 'Pops')!;
      const el = document.getElementById(input.htmlFor) as HTMLInputElement;
      const result = document.getElementById('plan-result')!;
      const degree = document.querySelector('.now__degree')!;
      const before = degree.textContent;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      const t0 = performance.now();
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise<void>((r) => {
        const check = () => (degree.textContent !== before ? r() : requestAnimationFrame(check));
        check();
      });
      const tDegree = performance.now() - t0;
      await new Promise<void>((r) => {
        const check = () =>
          result.getAttribute('aria-busy') === 'false' && result.querySelector('.table, .headline')
            ? r()
            : setTimeout(check, 5);
        setTimeout(check, 30);
      });
      return { degree: tDegree, plan: performance.now() - t0 };
    }, v);
    samples.push(t);
  }
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/timing-${info.project.name}.json`, JSON.stringify(samples, null, 2));
  console.log(`timing ${info.project.name}:`, JSON.stringify(samples));
});
