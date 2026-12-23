import assert from "node:assert/strict";
import test from "node:test";
import * as fc from "fast-check";

import { makeQueue } from "./queue.ts";

/** A task that ends after some turns of the event loop, and fails or not. */
const task = fc.record({ turns: fc.nat(3), fails: fc.boolean() });

test("tasks run in the order they came, never two together, and a failure stops none", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(task, { maxLength: 12 }), async (tasks) => {
      const queue = makeQueue();
      const began: number[] = [];
      let running = 0;
      let overlapped = false;
      const results = tasks.map(({ turns, fails }, index) =>
        queue(async () => {
          running += 1;
          overlapped ||= running > 1;
          began.push(index);
          for (let turn = 0; turn < turns; turn += 1) {
            await Promise.resolve();
          }
          running -= 1;
          if (fails) {
            throw new Error(`failed ${index}`);
          }
          return index;
        }).then(
          (value) => ({ value }),
          (error: Error) => ({ error: error.message }),
        ),
      );
      const settled = await Promise.all(results);
      assert.equal(overlapped, false);
      assert.deepEqual(
        began,
        tasks.map((_, index) => index),
      );
      assert.deepEqual(
        settled,
        tasks.map(({ fails }, index) => (fails ? { error: `failed ${index}` } : { value: index })),
      );
    }),
  );
});
