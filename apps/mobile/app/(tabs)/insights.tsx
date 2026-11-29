import { formatDuration } from '@threshold/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { BarChart, CalendarHeatmap } from '../../components/charts';
import { AppText, Button, Card, Chip, Hint, ListRow, Screen, SectionHeader, SegmentedControl, Stat } from '../../components/ui';
import { describeAssociation } from '../../features/insights/observations';
import { useAnalytics } from '../../hooks/useAnalytics';
import { useMeasurementSeries, useSleepNights } from '../../hooks/useHealth';
import { definitionFor, formatDateKey, formatDay, formatNumber } from '../../lib/format';
import { useAppStore } from '../../stores/appStore';
import { colors, spacing } from '../../theme';

type Range = '4' | '12' | '26';
const RANGE_LABEL: Record<Range, string> = { '4': 'last 4 weeks', '12': 'last 12 weeks', '26': 'last 6 months' };

export default function Progress() {
  const prefs = useAppStore((s) => s.preferences);
  const goals = useAppStore((s) => s.goals);
  const [range, setRange] = useState<Range>('12');
  const [detail, setDetail] = useState(false);
  const q = useAnalytics(Number(range));
  const sleep = useSleepNights(Number(range) * 7);
  const rhr = useMeasurementSeries('resting_heart_rate', Number(range) * 7);
  const hrv = useMeasurementSeries('hrv_sdnn', Number(range) * 7);
  const def = definitionFor(prefs);
  const a = q.data;

  const header = (
    <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
      <AppText variant="title1" accessibilityRole="header">
        Progress
      </AppText>
      <AppText color={colors.textSecondary}>How your weeks are going against your goals.</AppText>
    </View>
  );

  if (!a) {
    return (
      <Screen>
        {header}
        <AppText color={colors.textSecondary}>Loading your history…</AppText>
      </Screen>
    );
  }

  const ended = a.sessions.filter((s) => s.endedAt !== null && s.drinks > 0);
  const avgPerSession = ended.length ? ended.reduce((s, x) => s + x.standardDrinks, 0) / ended.length : null;
  const totalDays = a.weeks.reduce((s, w) => s + w.elapsedDays, 0);
  const afDays = a.weeks.reduce((s, w) => s + w.alcoholFreeDays, 0);
  const weeksMetAf = a.adherence.filter((w) => w.alcoholFreeGoalMet).length;
  const weeksMetMax = a.adherence.filter((w) => w.weeklyGoalMet).length;
  const weeksJudgedAf = a.adherence.filter((w) => w.alcoholFreeGoalMet !== null).length;
  const weeksJudgedMax = a.adherence.filter((w) => w.weeklyGoalMet !== null).length;
  const sleepObs = describeAssociation(a.sleepVsPeakPace, { exposureHigh: 'more concentrated drinking', outcome: 'sleep quality', higherIsBetter: true });
  const sevObs = describeAssociation(a.severityVsTotal, { exposureHigh: 'more recorded drinks', outcome: 'next-day symptom severity', higherIsBetter: false });
  const nights = (sleep.data ?? []).filter((n) => n.asleepMinutes > 0).slice(-14);
  const weekLabel = (from: string) => formatDateKey(from).split(',')[1]?.trim() ?? from;

  return (
    <Screen>
      {header}
      <SegmentedControl
        accessibilityLabel="Time range"
        options={[
          { value: '4', label: '4 weeks' },
          { value: '12', label: '12 weeks' },
          { value: '26', label: '6 months' },
        ]}
        value={range}
        onChange={setRange}
      />

      <Card title={`The ${RANGE_LABEL[range]}`} icon="chart.bar.fill" tone={weeksMetAf + weeksMetMax > 0 ? 'goal' : 'accent'}>
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <Stat label="Alcohol-free" value={String(afDays)} caption={`of ${totalDays} days`} />
          <Stat label="Nights out" value={String(ended.length)} />
          <Stat label="Per night" value={avgPerSession === null ? '—' : formatNumber(avgPerSession)} unit={def.labelPlural} />
        </View>
        {goals.maxStandardDrinksPerWeek !== null && weeksJudgedMax > 0 ? (
          <Hint icon="target">
            Weekly goal met in {weeksMetMax} of {weeksJudgedMax} weeks.
          </Hint>
        ) : null}
        {goals.alcoholFreeDaysPerWeek !== null && weeksJudgedAf > 0 ? (
          <Hint icon="target">
            Alcohol-free days goal met in {weeksMetAf} of {weeksJudgedAf} weeks.
          </Hint>
        ) : null}
        {a.estimatedDrinks > 0 || a.unknownStrengthDrinks > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {a.estimatedDrinks > 0 ? <Chip label={`${a.estimatedDrinks} estimated`} tone="estimated" /> : null}
            {a.unknownStrengthDrinks > 0 ? <Chip label={`${a.unknownStrengthDrinks} strength unknown`} tone="missing" /> : null}
          </View>
        ) : null}
      </Card>

      <Card title="Drinks each week" subtitle={`In ${def.labelPlural}`} icon="wineglass.fill">
        <BarChart
          data={a.weeks.map((w, i) => ({ label: weekLabel(w.from), value: w.standardDrinks, highlight: i === a.weeks.length - 1 }))}
          unit={def.labelPlural}
          referenceLine={goals.maxStandardDrinksPerWeek !== null ? { value: goals.maxStandardDrinksPerWeek, label: 'your weekly goal' } : null}
          accessibilityLabel="Recorded standard drinks per week"
        />
      </Card>

      <Card title="Alcohol-free days each week" subtitle="Days with no drinks recorded" icon="leaf.fill">
        <BarChart
          data={a.weeks.map((w, i) => ({ label: weekLabel(w.from), value: w.alcoholFreeDays, highlight: i === a.weeks.length - 1 }))}
          unit="days"
          color={colors.goalComplete}
          referenceLine={goals.alcoholFreeDaysPerWeek !== null ? { value: goals.alcoholFreeDaysPerWeek, label: 'your alcohol-free goal' } : null}
          accessibilityLabel="Alcohol-free days per week"
          formatValue={(v) => String(v)}
        />
      </Card>

      <Card title="Calendar" subtitle="Darker days had more drinks" icon="calendar">
        <CalendarHeatmap cells={a.heatmap} accessibilityLabel="Calendar of recorded drinking days" />
      </Card>

      <Card title="Something we noticed" icon="lightbulb" tone="info">
        {sleepObs || sevObs ? (
          <View style={{ gap: spacing.sm }}>
            {sleepObs ? <AppText>{sleepObs}</AppText> : null}
            {sevObs ? <AppText>{sevObs}</AppText> : null}
          </View>
        ) : (
          <AppText color={colors.textSecondary}>Nothing yet. Patterns show up after about 10 morning check-ins.</AppText>
        )}
      </Card>

      {detail ? (
        <>
          <SectionHeader title="More detail" />
          <Card title="Busiest hour each night" subtitle={`${def.labelPlural} in any 60 minutes`} icon="timer">
            <BarChart data={a.paceHistogram.map((b) => ({ label: b.label.replace(' per hour', ''), value: b.count }))} unit="nights" accessibilityLabel="Distribution of peak hourly pace" formatValue={(v) => String(v)} height={120} />
          </Card>
          <Card title="Minutes between drinks" icon="hourglass">
            <BarChart data={a.intervalHistogram.map((b) => ({ label: b.label.replace(' min', ''), value: b.count }))} unit="gaps" accessibilityLabel="Distribution of minutes between drinks" formatValue={(v) => String(v)} height={120} />
          </Card>

          {nights.length > 0 ? (
            <Card title="Hours asleep" subtitle="From Apple Health" icon="bed.double.fill" tone="info">
              <BarChart data={nights.map((n) => ({ label: formatDateKey(n.night).split(' ')[0] ?? '', value: n.asleepMinutes / 60 }))} unit="hours asleep" color={colors.info} accessibilityLabel="Hours asleep per night" height={120} />
              <Hint>Nights without sleep data aren’t shown.</Hint>
            </Card>
          ) : null}

          {(rhr.data ?? []).length > 0 ? (
            <Card title="Resting heart rate" subtitle="From Apple Health" icon="heart.fill" tone="info">
              <BarChart data={(rhr.data ?? []).slice(-14).map((m) => ({ label: formatDay(m.startAt).split(' ')[0] ?? '', value: m.value }))} unit="bpm" color={colors.info} accessibilityLabel="Daily resting heart rate" formatValue={(v) => String(Math.round(v))} height={110} />
            </Card>
          ) : null}

          {(hrv.data ?? []).length > 0 ? (
            <Card title="Heart rate variability" subtitle="From Apple Health (SDNN)" icon="waveform.path.ecg" tone="info">
              <BarChart data={(hrv.data ?? []).slice(-21).map((m) => ({ label: formatDay(m.startAt).split(' ')[0] ?? '', value: m.value }))} unit="ms" color={colors.info} accessibilityLabel="Heart rate variability readings" formatValue={(v) => String(Math.round(v))} height={110} />
              <Hint>This jumps around a lot from day to day. Look at the trend, not single days.</Hint>
            </Card>
          ) : null}
        </>
      ) : (
        <Button label="Show more detail" icon="chevron.down" variant="ghost" onPress={() => setDetail(true)} />
      )}

      <SectionHeader title="Past nights" />
      <Card>
        {a.sessions.length === 0 ? (
          <AppText color={colors.textSecondary}>No nights recorded in this period.</AppText>
        ) : (
          a.sessions.slice(0, 30).map((s) => (
            <ListRow
              key={s.sessionId}
              icon="moon.fill"
              title={formatDay(s.startedAt)}
              subtitle={`${formatNumber(s.standardDrinks)} ${def.labelPlural} · ${s.drinks} drink${s.drinks === 1 ? '' : 's'} · ${formatDuration(s.activeDurationMs)}${s.endedAt === null ? ' · still going' : ''}`}
              onPress={() => router.push({ pathname: '/session/[id]', params: { id: s.sessionId } })}
            />
          ))
        )}
      </Card>
    </Screen>
  );
}
