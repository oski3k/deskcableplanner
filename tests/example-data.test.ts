import { expect, it } from 'vitest';
import { creatorProject } from '../src/data/sample';
import frozen from './fixtures/example-desk.json';

/** The author arranged the example data. The file next to it is a frozen copy: it is updated only at the author's request. */
it('the data of the example desk is identical to what the author arranged', () => {
  expect(JSON.parse(JSON.stringify(creatorProject()))).toEqual(frozen);
});
