/** True only for errors that unambiguously mean the provider token is invalid. */
export function isInvalidZernioTokenError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /(?:oauth|meta|facebook|instagram).*(?:190|invalid|expired|revoked|no longer accepts)|(?:access|refresh)[ _-]?token.*(?:invalid|expired|revoked|no longer accepts)|token.*(?:invalid|expired|revoked)/i.test(text);
}

export function zernioErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Meta's 24-hour messaging window error is a client/domain error, not an upstream outage. */
export function isMessagingWindowClosedError(error: unknown): boolean {
  const value = error as any;
  const text = zernioErrorText(error);
  const serialized = (() => { try { return JSON.stringify(value); } catch { return ""; } })();
  return /2534022|outside of allowed window|24.?hour.*window|allowed window/i.test(`${text} ${serialized}`);
}
