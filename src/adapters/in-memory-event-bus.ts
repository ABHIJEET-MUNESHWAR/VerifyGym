import type { DomainEvent } from "../domain/events.js";
import type { EventBus, EventHandler } from "../ports/event-bus.js";
import type { Logger } from "../observability/logger.js";

/**
 * In-process event bus (Observer). Handlers are invoked sequentially and
 * isolated: one failing subscriber never blocks the publisher or its peers —
 * errors are logged, not propagated (at-least-once, fire-and-forget semantics).
 * Swap for Kafka/NATS in production without touching the write model.
 */
export class InMemoryEventBus implements EventBus {
  private readonly handlers: EventHandler[] = [];

  constructor(private readonly logger: Logger) {}

  subscribe(handler: EventHandler): void {
    this.handlers.push(handler);
  }

  async publish(event: DomainEvent): Promise<void> {
    for (const handler of this.handlers) {
      try {
        await handler(event);
      } catch (e) {
        this.logger.error(
          { err: e, eventType: event.type, eventId: event.id },
          "event handler failed",
        );
      }
    }
  }
}
