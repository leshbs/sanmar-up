export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

/** Deterministic clock for tests (contract: fake clock). */
export class FakeClock implements Clock {
  private current: number;

  constructor(start: Date | string | number = new Date()) {
    this.current = new Date(start).getTime();
  }

  now(): Date {
    return new Date(this.current);
  }

  set(value: Date | string | number): void {
    this.current = new Date(value).getTime();
  }

  advanceMs(ms: number): void {
    this.current += ms;
  }

  advanceHours(hours: number): void {
    this.advanceMs(hours * 60 * 60 * 1000);
  }
}
