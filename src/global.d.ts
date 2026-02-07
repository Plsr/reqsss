export {};

declare global {
  interface Window {
    reqsssApi: {
      get: (url: string) => Promise<string>;
    };
  }
}
