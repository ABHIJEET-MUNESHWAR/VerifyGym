import type { DomainEvent } from "../domain/events.js";

export type EventHandler = (event: DomainEvent) => void | Promise<void>;

/** In-process publish/subscribe port. Adapters must isolate failing handlers. */
export interface EventBus {
  publish(event: DomainEvent): Promise<void>;
  subscribe(handler: EventHandler): void;
}
