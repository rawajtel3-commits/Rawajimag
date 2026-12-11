const videoBlobMap = new Map<string, Blob>();

export function registerVideoBlob(objectUrl: string, blob: Blob): void {
  videoBlobMap.set(objectUrl, blob);
}

export function getCachedVideoBlob(objectUrl: string): Blob | undefined {
  return videoBlobMap.get(objectUrl);
}
