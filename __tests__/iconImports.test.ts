import Cancel01 from '@hugeicons/core-free-icons/dist/esm/Cancel01Icon';
import Heart from '@hugeicons/core-free-icons/dist/esm/HeartIcon';
import Sent from '@hugeicons/core-free-icons/dist/esm/SentIcon';

test('individual icon imports contain the expected drawable paths', () => {
  expect(Cancel01[0][1].d).toBe('M18 6L6.00081 17.9992M17.9992 18L6 6.00085');
  expect(Heart[0][1].d).toMatch(/^M10\.4107 19\.9679/);
  expect(Sent[1][1].d).toBe('M11.4999 12.5L14.9999 9');
});
