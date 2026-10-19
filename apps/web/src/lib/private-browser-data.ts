export function clearPrivateBrowserData() {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith("bulk-preview:")) sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be disabled. It must never prevent session revocation.
  }
}
