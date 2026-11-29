import type { DrinkEvent, DrinkingSession, SessionGoalSnapshot, UserPreferences } from '@threshold/shared-types';
import { z } from '@threshold/validation';

/**
 * Phone ⇄ Watch protocol (version 1). WatchConnectivity dictionaries must contain only
 * property-list types (no null), so structured payloads travel as a JSON string under `json`.
 * The Swift side is apps/watch/ThresholdWatch/Connectivity/WatchProtocol.swift.
 */
export const WATCH_PROTOCOL_VERSION = 1;

export interface WatchBeverage {
  id: string;
  name: string;
  category: string;
  servingValue: number;
  servingUnit: string;
  /** For typical-recipe cocktails this is the recipe's effective ABV (same rule as the phone). */
  abvPercent: number | null;
  /** Logged as an estimate from a typical recipe (cocktails). */
  typicalRecipe?: boolean;
  /** Strength differs widely by product. */
  abvVaries?: boolean;
}

/**
 * This week's totals as the phone knows them. Drinks from `countedSessionIds` are included;
 * the watch adds drinks from any other session it holds (the open one, or one the phone has not
 * received yet), so nothing is counted twice.
 */
export interface WatchWeek {
  from: string;
  to: string;
  dayBoundaryHour: number;
  countedSessionIds: string[];
  standardDrinks: number;
  drinkingDays: string[];
  unknownStrength: number;
  maxStandardDrinksPerWeek: number | null;
  alcoholFreeDaysPerWeek: number | null;
}

export interface WatchEmergency {
  number: string;
  name: string;
  notes: string;
  signs: string[];
  actions: string[];
}

/** The most recent ended night still waiting for a morning check-in (shown for 48 h). */
export interface WatchCheckinPrompt {
  sessionId: string;
  endedAt: number;
}

export interface WatchContext {
  generatedAt: number;
  phoneDeviceId: string;
  activeSession: DrinkingSession | null;
  drinks: DrinkEvent[];
  goals: SessionGoalSnapshot;
  prefs: {
    standardDrinkGrams: number;
    label: string;
    labelPlural: string;
    notificationFrequency: UserPreferences['notificationFrequency'];
    quietMode: boolean;
    unitSystem: UserPreferences['unitSystem'];
    automaticDetectionEnabled: boolean;
    /** Present only in research builds while an enrolled participant has recording switched on. */
    researchRecording?: true;
    participantId?: string;
    dominantHand?: 'left' | 'right';
  };
  beverages: WatchBeverage[];
  /** Full drink menu (built-in templates). Optional for older watch builds. */
  menu?: WatchBeverage[];
  week?: WatchWeek;
  emergency?: WatchEmergency;
  checkinPrompt?: WatchCheckinPrompt | null;
}

export function encodeContext(ctx: WatchContext): Record<string, string | number> {
  return { v: WATCH_PROTOCOL_VERSION, json: JSON.stringify(ctx) };
}

const inboundSchema = z.object({
  v: z.number().int(),
  id: z.string().min(8).max(64),
  type: z.enum(['records', 'request_context']),
  sentAt: z.number().optional(),
  json: z.string().max(512_000).optional(),
});

const recordsSchema = z.object({
  sessions: z.array(z.unknown()).max(50).default([]),
  drinks: z.array(z.unknown()).max(500).default([]),
  checkins: z.array(z.unknown()).max(20).default([]),
});

export type InboundWatchMessage =
  | { id: string; type: 'records'; sessions: unknown[]; drinks: unknown[]; checkins: unknown[] }
  | { id: string; type: 'request_context' };

export function decodeInbound(raw: Record<string, unknown>): { ok: true; message: InboundWatchMessage } | { ok: false; error: string; id: string | null } {
  const env = inboundSchema.safeParse(raw);
  const id = typeof raw.id === 'string' ? raw.id : null;
  if (!env.success) return { ok: false, error: 'invalid envelope', id };
  if (env.data.v !== WATCH_PROTOCOL_VERSION) return { ok: false, error: `unsupported protocol version ${env.data.v}`, id };
  if (env.data.type === 'request_context') return { ok: true, message: { id: env.data.id, type: 'request_context' } };
  let parsed: unknown;
  try {
    parsed = JSON.parse(env.data.json ?? '{}');
  } catch {
    return { ok: false, error: 'invalid json', id };
  }
  const body = recordsSchema.safeParse(parsed);
  if (!body.success) return { ok: false, error: 'invalid records body', id };
  return { ok: true, message: { id: env.data.id, type: 'records', sessions: body.data.sessions, drinks: body.data.drinks, checkins: body.data.checkins } };
}
