/**
 * Wartet, bis alle anstehenden Microtasks (Promises, Observable-Ketten über Promises) abgearbeitet sind.
 *
 * Ersatz für `tick()` ohne Argument aus `fakeAsync`: Der Vitest-Runner läuft ohne ProxyZone,
 * daher steht `fakeAsync` nicht zur Verfügung. Ein Macrotask-Umlauf lässt alle Microtasks vorher durchlaufen.
 */
export function flushMicrotasks(): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}
