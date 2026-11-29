import { BEVERAGE_TEMPLATES, HOUR_MS, MINUTE_MS, findTemplate, measureDrink, newId, resolveStandardDrinkDefinition } from '@threshold/core';
import type { RecoveryCheckin } from '@threshold/shared-types';
import { decodeInbound } from '../services/watch/protocol';
import { createHarness } from './support/harness';

const US = resolveStandardDrinkDefinition('US');
const beer = { serving: { value: 12, unit: 'fl_oz_us' as const }, abvPercent: 5, fractionConsumed: 1, definition: US };

describe('watch sync service', () => {
  it('pushes the open session, drinks and preferences as application context', async () => {
    const h = await createHarness({ goals: { maxStandardDrinksPerSession: 3 } });
    h.services.watchSync.start();
    await h.services.sessions.startSession({ origin: 'phone' });
    h.clock.advance(MINUTE_MS);
    await h.services.sessions.logDrink({ beverage: { id: null, name: 'Beer', category: 'beer' }, measurement: beer, source: 'manual' });
    await new Promise((r) => setTimeout(r, 10));
    const last = h.watch.contexts[h.watch.contexts.length - 1]!;
    expect(last.v).toBe(1);
    const ctx = JSON.parse(String(last.json));
    expect(ctx.activeSession.status).toBe('active');
    expect(ctx.drinks).toHaveLength(1);
    expect(ctx.prefs.standardDrinkGrams).toBe(14);
    expect(ctx.goals.maxStandardDrinksPerSession).toBe(3);
    // Plist-safe: only string/number values at the top level.
    expect(Object.values(last).every((v) => typeof v === 'string' || typeof v === 'number')).toBe(true);
    h.services.watchSync.stop();
  });

  it('applies watch records idempotently, acknowledges them and drops malformed ones', async () => {
    const phone = await createHarness();
    const watch = await createHarness();
    const s = await watch.services.sessions.startSession({ origin: 'watch' });
    watch.clock.advance(MINUTE_MS);
    const d = await watch.services.sessions.logDrink({ beverage: { id: null, name: 'Beer', category: 'beer' }, measurement: beer, source: 'watch' });
    if (!s.ok || !d.ok) throw new Error();
    phone.clock.set(watch.clock.now());
    const msg = { v: 1, id: 'msg-0000-0001', type: 'records', json: JSON.stringify({ sessions: [s.value], drinks: [d.value] }) };
    phone.watch.inbox.push(msg, { ...msg }, { v: 1, id: 'msg-bad-00001', type: 'records', json: '{not json' }, { v: 99, id: 'msg-future-01', type: 'records', json: '{}' });
    await phone.services.watchSync.processInbox();
    expect(phone.watch.inbox).toHaveLength(0);
    expect(await phone.services.repos.drinks.listForSession(s.value.id)).toHaveLength(1);
    // Redelivery after acknowledgement changes nothing.
    phone.watch.inbox.push(msg);
    await phone.services.watchSync.processInbox();
    expect(await phone.services.repos.drinks.listForSession(s.value.id)).toHaveLength(1);
  });

  it('decodes and validates the wire format', () => {
    expect(decodeInbound({ v: 1, id: 'abcdefgh', type: 'request_context' }).ok).toBe(true);
    expect(decodeInbound({ v: 1, id: 'x', type: 'records' }).ok).toBe(false);
    const big = decodeInbound({ v: 1, id: 'abcdefgh', type: 'records', json: JSON.stringify({ drinks: new Array(600).fill({}) }) });
    expect(big.ok).toBe(false);
  });

  it('sends the full drink menu, with typical-recipe cocktails at the phone’s effective strength', async () => {
    const h = await createHarness();
    const ctx = await h.services.watchSync.buildContext();
    expect(ctx.menu).toHaveLength(BEVERAGE_TEMPLATES.length);
    const margarita = ctx.menu!.find((b) => b.id === 'template:cocktail_margarita')!;
    const t = findTemplate('cocktail_margarita')!;
    const phone = measureDrink({ serving: t.defaultServing, fractionConsumed: 1, abvPercent: null, components: t.typicalRecipe, compositionIsTypicalRecipe: true, definition: US });
    if (!phone.ok) throw new Error();
    expect(margarita.typicalRecipe).toBe(true);
    expect(margarita.abvPercent).toBeCloseTo(phone.value.abvPercent!, 10);
    expect(ctx.menu!.find((b) => b.id === 'template:cocktail_unknown')!.abvPercent).toBeNull();
    expect(ctx.menu!.find((b) => b.id === 'template:whiskey_neat_1_5oz')!.abvVaries).toBe(true);
  });

  it('includes emergency information for the user’s country', async () => {
    const h = await createHarness({ prefs: { emergencyCountry: 'GB' } });
    const ctx = await h.services.watchSync.buildContext();
    expect(ctx.emergency!.number).toBe('999');
    expect(ctx.emergency!.signs.length).toBeGreaterThan(3);
    expect(ctx.emergency!.actions.length).toBeGreaterThan(2);
  });

  it('summarises this week from sessions other than the open one', async () => {
    const h = await createHarness({ goals: { maxStandardDrinksPerWeek: 7, alcoholFreeDaysPerWeek: 3 } });
    const a = await h.services.sessions.startSession({ origin: 'phone' });
    if (!a.ok) throw new Error();
    h.clock.advance(MINUTE_MS);
    await h.services.sessions.logDrink({ beverage: { id: null, name: 'Beer', category: 'beer' }, measurement: beer, source: 'manual' });
    h.clock.advance(MINUTE_MS);
    await h.services.sessions.end(a.value.id);
    h.clock.advance(HOUR_MS);
    const b = await h.services.sessions.startSession({ origin: 'phone' });
    if (!b.ok) throw new Error();
    await h.services.sessions.logDrink({ beverage: { id: null, name: 'Beer', category: 'beer' }, measurement: beer, source: 'manual' });
    const ctx = await h.services.watchSync.buildContext();
    const week = ctx.week!;
    expect(week.from).toBe('2026-11-23');
    expect(week.to).toBe('2026-11-29');
    expect(week.countedSessionIds).toContain(a.value.id);
    expect(week.countedSessionIds).not.toContain(b.value.id);
    expect(week.standardDrinks).toBeCloseTo(1.000008, 5);
    expect(week.drinkingDays).toEqual(['2026-11-27']);
    expect(week.maxStandardDrinksPerWeek).toBe(7);
    expect(week.alcoholFreeDaysPerWeek).toBe(3);
  });

  it('offers the morning check-in for the last ended night until it is answered or 48 h pass', async () => {
    const h = await createHarness();
    const s = await h.services.sessions.startSession({ origin: 'phone' });
    if (!s.ok) throw new Error();
    h.clock.advance(MINUTE_MS);
    await h.services.sessions.end(s.value.id);
    expect((await h.services.watchSync.buildContext()).checkinPrompt).toEqual({ sessionId: s.value.id, endedAt: h.clock.now() });
    h.clock.advance(49 * HOUR_MS);
    expect((await h.services.watchSync.buildContext()).checkinPrompt).toBeNull();
  });

  it('saves check-ins from the watch once per night and notifies listeners', async () => {
    const h = await createHarness();
    const s = await h.services.sessions.startSession({ origin: 'phone' });
    if (!s.ok) throw new Error();
    h.clock.advance(MINUTE_MS);
    await h.services.sessions.end(s.value.id);
    const checkin = (id: string): RecoveryCheckin => ({
      id,
      sessionId: s.value.id,
      localDate: '2026-11-28',
      completedAt: h.clock.now(),
      headache: null,
      fatigue: null,
      nausea: null,
      dizziness: null,
      sleepQuality: 6,
      mentalClarity: null,
      overallSeverity: 3,
      functionalImpairment: null,
      ateBeforeDrinking: null,
      hydrationReported: null,
      revision: 1,
      updatedAt: h.clock.now(),
      deletedAt: null,
    });
    let notified = 0;
    h.services.watchSync.subscribeCheckins(() => (notified += 1));
    const first = checkin(newId());
    const msg = (id: string, checkins: unknown[]) => ({ v: 1, id, type: 'records', json: JSON.stringify({ checkins }) });
    h.watch.inbox.push(msg('msg-chk-0001', [first, { ...first, id: 'not-a-uuid' }]));
    await h.services.watchSync.processInbox();
    expect((await h.services.repos.checkins.forSession(s.value.id))?.id).toBe(first.id);
    expect(notified).toBe(1);
    expect((await h.services.watchSync.buildContext()).checkinPrompt).toBeNull();
    // A second check-in for the same night under a different id is not added.
    h.watch.inbox.push(msg('msg-chk-0002', [checkin(newId())]));
    await h.services.watchSync.processInbox();
    expect(await h.services.repos.checkins.listAll()).toHaveLength(1);
    expect(notified).toBe(1);
  });
});
