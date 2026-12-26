import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import { Credit } from '../src/ui/Credit';

it('the footer renders and links to the author (a component that rendered itself once froze the whole app)', () => {
  const html = renderToString(<Credit />); expect(html).toContain('github.com'); expect(html.match(/class="cord"/g)).toHaveLength(2);
});
