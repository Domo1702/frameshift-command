import { expect, it } from 'vitest';
import { serialQueue } from './serial-queue';

it('runs tasks per key in order, isolates failures and counts pending work', async () => {
  const queue = serialQueue(),
    order: string[] = [];
  let release!: () => void;
  const first = queue.run('a', () =>
    new Promise<void>((r) => (release = r)).then(() => order.push('a1')),
  );
  const failed = queue.run('a', () => Promise.reject(new Error('refused')));
  const third = queue.run('a', () => Promise.resolve(order.push('a3')));
  const other = queue.run('b', () => Promise.resolve(order.push('b1')));
  await other;
  expect(order).toEqual(['b1']);
  expect(queue.pending()).toBe(3);
  release();
  await first;
  await expect(failed).rejects.toThrow('refused');
  await third;
  expect(order).toEqual(['b1', 'a1', 'a3']);
  await Promise.resolve();
  expect(queue.pending()).toBe(0);
});
