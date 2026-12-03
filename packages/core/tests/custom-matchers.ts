import { expect } from "vite-plus/test";

expect.extend({
  arrayMatching(received, expected) {
    if (!Array.isArray(received) || !Array.isArray(expected)) {
      return {
        pass: false,
        message: () => "Received and expected must be arrays",
      };
    }

    if (received.length !== expected.length) {
      return {
        pass: false,
        message: () => `Expected ${received.length} items, but got ${expected.length}`,
      };
    }

    const regexpUsed = new Set<RegExp>();

    for (const stringToTest of received) {
      if (typeof stringToTest !== "string") {
        return {
          pass: false,
          message: () => `Expected ${stringToTest} to be a string`,
        };
      }

      const regexp = expected.find(
        (candidate) => !regexpUsed.has(candidate) && candidate.test(stringToTest),
      );
      if (!regexp) {
        return {
          pass: false,
          message: () => `Expected ${String(received)} to match ${String(expected)}`,
        };
      }
      regexpUsed.add(regexp);
    }

    return {
      pass: true,
      message: () => `Expected ${String(received)} not to match ${String(expected)}`,
    };
  },
});
