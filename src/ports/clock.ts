/** Clock port — injected so time-dependent logic is deterministic in tests. */
export interface Clock {
  now(): Date;
}
