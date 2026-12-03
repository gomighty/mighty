export interface CustomMatchers<R = unknown> {
  arrayMatching: (expected: RegExp[]) => R;
}

declare module "vite-plus/test" {
  interface Assertion<T> extends CustomMatchers<T> {}
  interface AsymmetricMatchersContaining extends CustomMatchers {}
}
