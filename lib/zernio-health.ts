/** True only for errors that unambiguously mean the provider token is invalid. */
export function isInvalidZernioTokenError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /(?:oauth|meta|facebook|instagram).*(?:190|invalid|expired|revoked|no longer accepts)|(?:access|refresh)[ _-]?token.*(?:invalid|expired|revoked|no longer accepts)|token.*(?:invalid|expired|revoked)/i.test(text);
}

export function zernioErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
