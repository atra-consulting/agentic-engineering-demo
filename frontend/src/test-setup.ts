// Ab Node 25 bringt Node ein eigenes globales localStorage mit. Ohne --localstorage-file liefert es undefined
// und überdeckt das localStorage der jsdom-Umgebung. Hier die Storage-Objekte aus jsdom wieder einsetzen,
// damit die Tests unabhängig von der Node-Version laufen.
const jsdomInstance = (globalThis as { jsdom?: { window: Window } }).jsdom;

if (jsdomInstance) {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(globalThis, name, {
      value: jsdomInstance.window[name],
      configurable: true,
      writable: true,
    });
  }
}
