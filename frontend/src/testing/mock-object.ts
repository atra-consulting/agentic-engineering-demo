import type { MockedObject } from 'vitest';

/**
 * Typisiert ein Objekt aus vi.fn()-Mocks als MockedObject<T>.
 *
 * Das Gegenstück zu jasmine.createSpyObj: Es müssen nur die Methoden angegeben werden, die der
 * Test braucht. Alle übrigen Members des Services bleiben bewusst unbelegt.
 */
export function mockObject<T>(
  methods: Partial<Record<keyof NoInfer<T>, unknown>>,
): MockedObject<T> {
  return methods as unknown as MockedObject<T>;
}
