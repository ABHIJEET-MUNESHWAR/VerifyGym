import type { DomainEvent } from "../domain/events.js";
import type { EventBus } from "../ports/event-bus.js";

/** A single leaderboard row: an agent's performance on one environment. */
export interface LeaderboardEntry {
  readonly agentId: string;
  readonly environmentId: string;
  readonly attempts: number;
  readonly solves: number;
  readonly bestReward: number;
  readonly avgReward: number;
}

export interface GymSummary {
  readonly environments: number;
  readonly episodesStarted: number;
  readonly episodesVerified: number;
  readonly solveRate: number;
  readonly avgReward: number;
  readonly leaderboard: readonly LeaderboardEntry[];
}

interface MutableEntry {
  agentId: string;
  environmentId: string;
  attempts: number;
  solves: number;
  bestReward: number;
  totalReward: number;
}

/**
 * LeaderboardProjection — the read side (Query) of the CQRS split. It is built
 * exclusively by subscribing to domain events; it never reads from the write
 * store. This keeps reads fast and lets the read model be reshaped freely.
 */
export class LeaderboardProjection {
  private environments = 0;
  private episodesStarted = 0;
  private episodesVerified = 0;
  private rewardSum = 0;
  private solves = 0;
  private readonly entries = new Map<string, MutableEntry>();

  constructor(bus: EventBus) {
    bus.subscribe((e) => this.apply(e));
  }

  apply(e: DomainEvent): void {
    switch (e.type) {
      case "EnvironmentRegistered":
        this.environments += 1;
        break;
      case "EpisodeStarted":
        this.episodesStarted += 1;
        break;
      case "EpisodeVerified": {
        this.episodesVerified += 1;
        this.rewardSum += e.reward;
        if (e.solved) this.solves += 1;
        const key = `${e.agentId}::${e.environmentId}`;
        const entry =
          this.entries.get(key) ??
          {
            agentId: e.agentId,
            environmentId: e.environmentId,
            attempts: 0,
            solves: 0,
            bestReward: 0,
            totalReward: 0,
          };
        entry.attempts += 1;
        entry.solves += e.solved ? 1 : 0;
        entry.bestReward = Math.max(entry.bestReward, e.reward);
        entry.totalReward += e.reward;
        this.entries.set(key, entry);
        break;
      }
      default:
        break;
    }
  }

  summary(): GymSummary {
    const leaderboard = [...this.entries.values()]
      .map(
        (m): LeaderboardEntry => ({
          agentId: m.agentId,
          environmentId: m.environmentId,
          attempts: m.attempts,
          solves: m.solves,
          bestReward: round(m.bestReward),
          avgReward: round(m.attempts === 0 ? 0 : m.totalReward / m.attempts),
        }),
      )
      .sort((a, b) => b.bestReward - a.bestReward);

    return {
      environments: this.environments,
      episodesStarted: this.episodesStarted,
      episodesVerified: this.episodesVerified,
      solveRate: this.episodesVerified === 0 ? 0 : round(this.solves / this.episodesVerified),
      avgReward: this.episodesVerified === 0 ? 0 : round(this.rewardSum / this.episodesVerified),
      leaderboard,
    };
  }
}

function round(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}
