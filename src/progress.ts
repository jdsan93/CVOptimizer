export type ProgressReporter = (message: string) => void;

export function startProgress(write: ProgressReporter) {
  const start = performance.now();
  let reminder: NodeJS.Timeout | undefined;

  function print(message: string) {
    const elapsed = ((performance.now() - start) / 1_000).toFixed(1);
    write(`[CVOptimizer +${elapsed}s] ${message}`);
  }

  return {
    report(message: string) {
      clearInterval(reminder);
      print(message);
      reminder = setInterval(() => print(`Still in progress. ${message}`), 15_000).unref();
    },
    stop() {
      clearInterval(reminder);
    },
  };
}
