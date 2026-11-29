import { activeDurationMs, evaluateGoal, formatDuration, sessionRecommendation, weekdayIndex } from '@threshold/core';
import { router } from 'expo-router';
import { Alert, View } from 'react-native';
import { BarChart } from '../../components/charts';
import { AppText, Button, Card, Chip, Divider, GoalBar, HeroNumber, Hint, Screen, SectionHeader, Stat } from '../../components/ui';
import { describeAssociation } from '../insights/observations';
import { DrinkRow, InterventionCard, PaceCard, QuickLogBar } from '../session/components';
import { PhysiologyCard } from '../session/PhysiologyCard';
import { useLivePace, useQuickLog, useRecentBeverages } from '../session/useSessionData';
import { useAnalytics } from '../../hooks/useAnalytics';
import { useNow } from '../../hooks/useNow';
import { definitionFor, formatClock, formatNumber } from '../../lib/format';
import { useAppStore } from '../../stores/appStore';
import { useSessionStore } from '../../stores/sessionStore';
import { colors, spacing } from '../../theme';
import { greeting, standardDrinkExplainer } from './explain';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function EmergencyLink() {
  return <Button label="Emergency info" icon="cross.case.fill" variant="danger" onPress={() => router.push('/emergency')} accessibilityHint="Signs of alcohol poisoning and who to call" />;
}

/** No night in progress: one big, obvious action, then a glance at the week. */
function StartTonight() {
  const prefs = useAppStore((s) => s.preferences);
  const goals = useAppStore((s) => s.goals);
  const start = useSessionStore((s) => s.start);
  const analytics = useAnalytics(8);
  const now = useNow(60_000);
  const def = definitionFor(prefs);
  const a = analytics.data;

  const weekly = a ? evaluateGoal(a.currentWeek.standardDrinks, goals.maxStandardDrinksPerWeek) : null;
  const afGoal = goals.alcoholFreeDaysPerWeek;
  const afMet = a && afGoal !== null ? a.currentWeek.alcoholFreeDays >= afGoal : false;
  const lastSession = a?.sessions.find((s) => s.endedAt !== null);
  const needsCheckin = lastSession && now - (lastSession.endedAt ?? 0) < 36 * 3_600_000 && !a?.checkins.some((c) => c.sessionId === lastSession.sessionId);
  const observation = a ? describeAssociation(a.sleepVsPeakPace, { exposureHigh: 'more concentrated drinking', outcome: 'sleep quality', higherIsBetter: true }) : null;

  return (
    <Screen>
      <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
        <AppText variant="title1" accessibilityRole="header">
          {greeting(now)}
        </AppText>
        <AppText color={colors.textSecondary}>If you’re drinking tonight, start the night here and add drinks as you go. Threshold keeps an eye on your pace and your goals.</AppText>
      </View>

      <Card tone="accent">
        <Button
          label="Start tonight"
          icon="moon.stars.fill"
          size="large"
          onPress={async () => {
            const r = await start();
            if (!r.ok) Alert.alert('Couldn’t start the night', r.errors[0]?.message ?? 'Please try again.');
          }}
          testID="today-start-evening"
        />
        <Hint>You can also start from your Apple Watch.</Hint>
      </Card>

      {needsCheckin && lastSession ? (
        <Card
          title="How are you feeling this morning?"
          subtitle="A 30-second check-in about last night."
          icon="sunrise.fill"
          tone="accent"
          onPress={() => router.push({ pathname: '/checkin', params: { sessionId: lastSession.sessionId } })}
        />
      ) : null}

      <SectionHeader title="This week" />
      <Card tone={afMet ? 'goal' : 'default'}>
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat
            label="Alcohol-free days"
            value={a ? String(a.currentWeek.alcoholFreeDays) : '—'}
            caption={afGoal !== null ? (afMet ? `Goal of ${afGoal} reached` : `Your goal: ${afGoal}`) : `of ${a?.currentWeek.elapsedDays ?? 0} so far`}
          />
          <Stat
            label="Drinks this week"
            value={a ? formatNumber(a.currentWeek.standardDrinks) : '—'}
            unit={def.labelPlural}
            caption={weekly?.goal !== null && weekly?.goal !== undefined ? `Your goal: ${formatNumber(weekly.goal)}` : undefined}
          />
        </View>
        {a ? (
          <BarChart
            data={a.last7Days.map((d) => ({ label: DAY_LABELS[weekdayIndex(d.date)] ?? '', value: d.standardDrinks, highlight: d.date === a.today }))}
            unit={def.labelPlural}
            accessibilityLabel="Drinks recorded on each of the last 7 days"
            height={100}
          />
        ) : null}
        {a && a.unknownStrengthDrinks > 0 ? <Hint>{a.unknownStrengthDrinks} drink(s) of unknown strength aren’t counted in these totals.</Hint> : null}
      </Card>

      <Card
        title="Your goals"
        icon="target"
        onPress={() => router.push('/settings/goals')}
        subtitle={
          [
            goals.maxStandardDrinksPerSession !== null ? `Up to ${formatNumber(goals.maxStandardDrinksPerSession)} per night` : null,
            goals.maxStandardDrinksPerWeek !== null ? `${formatNumber(goals.maxStandardDrinksPerWeek)} per week` : null,
            afGoal !== null ? `${afGoal} alcohol-free days` : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Set personal goals to get reminders that fit you'
        }
      />

      {observation ? (
        <Card title="Something we noticed" icon="lightbulb" tone="info">
          <AppText>{observation}</AppText>
        </Card>
      ) : null}

      <Divider />
      <EmergencyLink />
    </Screen>
  );
}

/** A night is in progress: the total, the add buttons, pace, and tonight's drinks. */
function TonightDashboard() {
  const session = useSessionStore((s) => s.session);
  const drinks = useSessionStore((s) => s.drinks);
  const interventions = useSessionStore((s) => s.interventions);
  const { pause, resume, end, acknowledgeIntervention } = useSessionStore.getState();
  const pace = useLivePace();
  const now = useNow(30_000);
  const { def, logBeverage, logWater } = useQuickLog();
  const recent = useRecentBeverages();
  if (!session || !pace) return null;

  const pending = interventions.filter((i) => i.delivered && i.acknowledgedAt === null).slice(-1);
  const visibleDrinks = [...drinks].filter((d) => d.deletedAt === null).sort((a, b) => b.consumedAt - a.consumedAt);
  const goal = session.goalSnapshot.maxStandardDrinksPerSession;
  const last = pace.timeSinceLastDrinkMs;
  const total = pace.totalStandardDrinks;

  const confirmEnd = () =>
    Alert.alert('End tonight?', 'You can still edit tonight’s drinks later.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End night',
        style: 'destructive',
        onPress: async () => {
          const r = await end();
          if (r.ok) router.push({ pathname: '/session/[id]', params: { id: r.value.id } });
        },
      },
    ]);

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm }}>
        <View style={{ gap: spacing.xxs, flex: 1 }}>
          <AppText variant="title1" accessibilityRole="header">
            Tonight
          </AppText>
          <AppText color={colors.textSecondary}>
            Started {formatClock(session.startedAt)} · {formatDuration(activeDurationMs(session, now))}
          </AppText>
        </View>
        {session.status === 'paused' ? <Chip label="Paused" /> : null}
      </View>

      <Card tone="accent">
        <HeroNumber
          value={formatNumber(total)}
          label={total === 1 ? def.label : def.labelPlural}
          caption={
            pace.totalDrinks === 0
              ? 'Nothing added yet'
              : `${pace.totalDrinks} drink${pace.totalDrinks === 1 ? '' : 's'}${last !== null ? ` · last one ${formatDuration(last)} ago` : ''}${pace.totalUnknownStrength > 0 ? ` · ${pace.totalUnknownStrength} of unknown strength` : ''}`
          }
        />
        {goal !== null ? (
          <GoalBar
            value={total}
            goal={goal}
            label={total > goal + 1e-9 ? `${formatNumber(total - goal)} over your goal of ${formatNumber(goal)}` : `${formatNumber(total)} of your ${formatNumber(goal)} for tonight`}
          />
        ) : null}
        <Hint>{standardDrinkExplainer(def)}</Hint>
      </Card>

      {pending.map((p) => (
        <InterventionCard key={p.id} event={p} onAcknowledge={() => void acknowledgeIntervention(p.id, false)} onDismiss={() => void acknowledgeIntervention(p.id, true)} />
      ))}

      <QuickLogBar recent={recent.data ?? []} onLog={(b) => void logBeverage(b)} onWater={() => void logWater()} onMore={() => router.push('/log-drink')} />

      <PaceCard pace={pace} def={def} goals={session.goalSnapshot} summary={sessionRecommendation(pace, session.goalSnapshot, def)} />
      <PhysiologyCard />

      <SectionHeader title={`Tonight’s drinks (${visibleDrinks.length})`} />
      <Card>
        {visibleDrinks.length === 0 ? (
          <AppText color={colors.textSecondary}>Drinks you add will appear here. Tap one to change or remove it.</AppText>
        ) : (
          visibleDrinks.map((d) => <DrinkRow key={d.id} drink={d} def={def} onPress={() => router.push({ pathname: '/edit-drink/[id]', params: { id: d.id } })} />)
        )}
      </Card>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {session.status === 'paused' ? (
          <Button label="Resume" icon="play.fill" variant="secondary" onPress={() => void resume()} style={{ flex: 1 }} />
        ) : (
          <Button label="Pause" icon="pause.fill" variant="secondary" onPress={() => void pause()} style={{ flex: 1 }} />
        )}
        <Button label="End night" icon="stop.fill" variant="secondary" onPress={confirmEnd} style={{ flex: 1 }} testID="end-session" />
      </View>
      <Divider />
      <EmergencyLink />
      <AppText variant="footnote" color={colors.textTertiary}>
        Threshold estimates nothing about blood alcohol and can’t tell whether you’re able to drive. If you’ve been drinking, don’t drive.
      </AppText>
    </Screen>
  );
}

export function TonightScreen() {
  const session = useSessionStore((s) => s.session);
  return session ? <TonightDashboard /> : <StartTonight />;
}
