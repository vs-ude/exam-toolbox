export interface FileTracker {
  name: string;
  /** Stored path relative to the storage root, e.g. 'uploads/<hash>.png'. */
  path: string;
  refs: string[];
  timeToLive: number;
}
