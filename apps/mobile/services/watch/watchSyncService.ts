import {
  ALCOHOL_POISONING_SIGNS,
  BEVERAGE_TEMPLATES,
  DAY_MS,
  EMERGENCY_ACTIONS,
  HOUR_MS,
  addDays,
  dailyTotals,
  emergencyNumberFor,
  localDateKey,
  measureDrink,
  startOfWeek,
  type BeverageTemplate,
} from '@threshold/core';
import type { RecoveryCheckin, StandardDrinkDefinition, UserGoals, UserPreferences } from '@threshold/shared-types';
import { parseWith, recoveryCheckinSchema } from '@threshold/validation';
import type { Repositories } from '../../database/repositories';
import { definitionFor } from '../../lib/format';
import type { Clock } from '../clock';
import type { Outbox } from '../outbox';
import type { SessionService } from '../sessionService';
import { decodeInbound, encodeContext, type WatchBeverage, type WatchCheckinPrompt, type WatchContext, type WatchEmergency, type WatchWeek } from './protocol';
import type { WatchState, WatchTransport } from './watchBridge';

/** How long after a night ends the watch offers the morning check-in (matches the phone). */
const CHECKIN_PROMPT_MS = 48 * HOUR_MS;

/** Effective ABV of a typical-recipe template, computed by the same engine the phone uses. */
function templateAbv(t: BeverageTemplate, def: StandardDrinkDefinition): number | null {
  if (!t.typicalRecipe) return t.abvPercent;
  const r = measureDrink({ serving: t.defaultServing, fractionConsumed: 1, abvPercent: null, components: t.typicalRecipe, compositionIsTypicalRecipe: true, definition: def });
  return r.ok ? r.value.abvPercent : null;
}

export interface WatchSyncOptions {
  /** Gesture prompts may be enabled on the watch only when the feature flag allows it. */
  automaticDetectionAllowed: boolean;
  /** Research recorder settings for the watch (null hides the recorder). */
  getResearchPrefs?: () => { researchRecording: true; participantId: string; dominantHand: 'left' | 'right' } | null;
  /** Queues check-ins from the watch for cloud sync (when enabled). */
  outbox?: Pick<Outbox, 'record'>;
  /** Cancels the pending morning reminder once a check-in arrives from the watch. */
  onCheckinSaved?: (sessionId: string | null) => Promise<void>;
}

/**
 * Keeps the watch in step with the phone:
 *  - Phone → watch: the latest state (open session, its drinks, goals, preferences, recent
 *    beverages) via the WatchConnectivity application context (latest value wins).
 *  - Watch → phone: queued `transferUserInfo` records, persisted by the native inbox until this
 *    service validates, applies (revision-guarded) and acknowledges them.
 */
export class WatchSyncService {
  private processing: Promise<void> | null = null;
  private rerun = false;
  private stops: (() => void)[] = [];
  private checkinListeners = new Set<() => void>();

  constructor(
    private readonly transport: WatchTransport,
    private readonly repos: Repositories,
    private readonly sessions: SessionService,
    private readonly clock: Clock,
    private readonly deviceId: string,
    private readonly getPreferences: () => UserPreferences,
    private readonly getGoals: () => UserGoals,
    private readonly options: WatchSyncOptions = { automaticDetectionAllowed: false },
  ) {}

  get available(): boolean {
    return this.transport.available;
  }

  getState(): Promise<WatchState> {
    return this.transport.getState();
  }

  start(): void {
    if (!this.transport.available) return;
    this.stops.push(this.transport.onMessage(() => void this.processInbox()));
    this.stops.push(this.sessions.subscribe(() => this.pushContext()));
    void this.processInbox();
    void this.pushContext();
  }

  stop(): void {
    for (const s of this.stops) s();
    this.stops = [];
  }

  /** Notified after check-ins from the watch are saved (so screens can refresh). */
  subscribeCheckins(listener: () => void): () => void {
    this.checkinListeners.add(listener);
    return () => this.checkinListeners.delete(listener);
  }

  async buildContext(): Promise<WatchContext> {
    const prefs = this.getPreferences();
    const goals = this.getGoals();
    const def = definitionFor(prefs);
    const open = await this.repos.sessions.getOpen();
    const drinks = open ? await this.repos.drinks.listForSession(open.id, true) : [];
    const recent = await this.repos.beverages.listRecent(8);
    const fromRecent: WatchBeverage[] = recent.map((b) => ({
      id: b.id,
      name: b.name,
      category: b.category,
      servingValue: b.defaultServing.value,
      servingUnit: b.defaultServing.unit,
      abvPercent: b.abvPercent,
    }));
    const defaults: WatchBeverage[] = BEVERAGE_TEMPLATES.filter((t) => t.abvPercent !== null && ['beer_regular_12oz', 'wine_red_5oz', 'spirit_shot_1_5oz', 'seltzer_12oz', 'water_glass'].includes(t.key)).map((t) => ({
      id: `template:${t.key}`,
      name: t.name,
      category: t.category,
      servingValue: t.defaultServing.value,
      servingUnit: t.defaultServing.unit,
      abvPercent: t.abvPercent,
    }));
    const seen = new Set<string>();
    const beverages = [...fromRecent, ...defaults].filter((b) => (seen.has(b.name) ? false : (seen.add(b.name), true))).slice(0, 10);
    const menu: WatchBeverage[] = BEVERAGE_TEMPLATES.map((t) => ({
      id: `template:${t.key}`,
      name: t.name,
      category: t.category,
      servingValue: t.defaultServing.value,
      servingUnit: t.defaultServing.unit,
      abvPercent: templateAbv(t, def),
      typicalRecipe: Boolean(t.typicalRecipe),
      abvVaries: t.abvVaries,
    }));
    const [week, checkinPrompt] = await Promise.all([this.buildWeek(prefs, goals, open?.id ?? null), this.buildCheckinPrompt()]);
    const number = emergencyNumberFor(prefs.emergencyCountry);
    const emergency: WatchEmergency = { number: number.primary, name: number.name, notes: number.notes, signs: [...ALCOHOL_POISONING_SIGNS], actions: [...EMERGENCY_ACTIONS] };
    return {
      generatedAt: this.clock.now(),
      phoneDeviceId: this.deviceId,
      activeSession: open,
      drinks,
      goals: open?.goalSnapshot ?? {
        maxStandardDrinksPerSession: goals.maxStandardDrinksPerSession,
        paceGoalMinutesBetweenDrinks: goals.paceGoalMinutesBetweenDrinks,
      },
      prefs: {
        standardDrinkGrams: def.gramsEthanol,
        label: def.label,
        labelPlural: def.labelPlural,
        notificationFrequency: prefs.notificationFrequency,
        quietMode: prefs.quietMode,
        unitSystem: prefs.unitSystem,
        automaticDetectionEnabled: this.options.automaticDetectionAllowed && prefs.automaticDetectionEnabled,
        ...(this.options.getResearchPrefs?.() ?? {}),
      },
      beverages,
      menu,
      week,
      emergency,
      checkinPrompt,
    };
  }

  /** This week's totals from every session the phone holds except the open one. */
  private async buildWeek(prefs: UserPreferences, goals: UserGoals, openId: string | null): Promise<WatchWeek> {
    const now = this.clock.now();
    const boundary = prefs.dayBoundaryHour;
    const today = localDateKey(now, this.clock.tzOffsetMin(now), boundary);
    const from = startOfWeek(today);
    const to = addDays(from, 6);
    // Sessions never span more than a day or two; 10 days back covers any that touch this week.
    const sessions = (await this.repos.sessions.listBetween(now - 10 * DAY_MS, now + DAY_MS)).filter((x) => x.id !== openId);
    const counted = new Set(sessions.map((x) => x.id));
    const drinks = (await this.repos.drinks.listBetween(now - 9 * DAY_MS, now + DAY_MS)).filter((d) => counted.has(d.sessionId));
    let standardDrinks = 0;
    let unknownStrength = 0;
    const drinkingDays: string[] = [];
    for (const [day, t] of dailyTotals(drinks, boundary)) {
      if (day < from || day > to || t.drinks === 0) continue;
      standardDrinks += t.standardDrinks;
      unknownStrength += t.unknownStrength;
      drinkingDays.push(day);
    }
    return {
      from,
      to,
      dayBoundaryHour: boundary,
      countedSessionIds: [...counted],
      standardDrinks,
      drinkingDays: drinkingDays.sort(),
      unknownStrength,
      maxStandardDrinksPerWeek: goals.maxStandardDrinksPerWeek,
      alcoholFreeDaysPerWeek: goals.alcoholFreeDaysPerWeek,
    };
  }

  private async buildCheckinPrompt(): Promise<WatchCheckinPrompt | null> {
    const now = this.clock.now();
    const recent = await this.repos.sessions.listBetween(now - CHECKIN_PROMPT_MS - 2 * DAY_MS, now + DAY_MS);
    const last = recent
      .filter((x) => x.status === 'ended' && x.endedAt !== null)
      .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
    if (!last || last.endedAt === null || now - last.endedAt >= CHECKIN_PROMPT_MS) return null;
    if (await this.repos.checkins.forSession(last.id)) return null;
    return { sessionId: last.id, endedAt: last.endedAt };
  }

  /**
   * Saves check-ins sent from the watch. A night keeps a single check-in: if the phone already
   * has one for that night under another id, the phone's stays and the watch copy is dropped.
   */
  private async ingestCheckins(raw: unknown[]): Promise<boolean> {
    let changed = false;
    for (const r of raw) {
      const parsed = parseWith(recoveryCheckinSchema, r);
      if (!parsed.ok) continue;
      const c: RecoveryCheckin = parsed.value;
      if (c.sessionId) {
        const existing = await this.repos.checkins.forSession(c.sessionId);
        if (existing && existing.id !== c.id) continue;
      }
      if (await this.repos.checkins.upsert(c)) {
        changed = true;
        await this.options.outbox?.record('recovery_checkin', c, this.clock.now());
        await this.options.onCheckinSaved?.(c.sessionId);
      }
    }
    return changed;
  }

  async pushContext(): Promise<void> {
    if (!this.transport.available) return;
    try {
      await this.transport.updateContext(encodeContext(await this.buildContext()));
    } catch {
      // Watch not paired / app not installed: nothing to do; next change retries.
    }
  }

  /** Serialised so concurrent notifications never apply the same message twice. */
  processInbox(): Promise<void> {
    if (this.processing) {
      this.rerun = true; // a message arrived mid-drain; drain again afterwards
      return this.processing;
    }
    this.processing = (async () => {
      do {
        this.rerun = false;
        await this.drain();
      } while (this.rerun);
    })().finally(() => {
      this.processing = null;
    });
    return this.processing;
  }

  private async drain(): Promise<void> {
    const messages = await this.transport.drainInbox();
    const done: string[] = [];
    let needsContext = false;
    let checkinsChanged = false;
    for (const raw of messages) {
      const decoded = decodeInbound(raw);
      if (!decoded.ok) {
        if (decoded.id) done.push(decoded.id); // drop malformed messages permanently
        continue;
      }
      const m = decoded.message;
      if (m.type === 'request_context') needsContext = true;
      else {
        // Applying is idempotent (revision-guarded), so a crash before acknowledgement is safe:
        // the native inbox will redeliver and the replay changes nothing.
        for (const s of m.sessions) await this.sessions.ingestRemote({ session: s });
        await this.sessions.ingestRemote({ drinks: m.drinks });
        if (m.checkins.length && (await this.ingestCheckins(m.checkins))) checkinsChanged = true;
        needsContext = true;
      }
      await this.repos.processedMessages.markProcessed(m.id, 'watch', this.clock.now());
      done.push(m.id);
    }
    if (done.length) await this.transport.acknowledge(done);
    if (checkinsChanged) for (const l of this.checkinListeners) l();
    if (needsContext) await this.pushContext();
  }
}
