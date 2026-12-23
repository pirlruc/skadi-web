/** Run tasks one after the other. A task that fails does not stop the next one. */
export function makeQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = last.then(task);
    // The caller gets the error. The queue only waits for the end.
    last = run.then(
      () => null,
      () => null,
    );
    return run;
  };
}
