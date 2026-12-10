/** Time is injected so business rules can be tested without waiting for the clock. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
