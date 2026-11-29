import { formatDuration, type PaceSnapshot } from '@threshold/core';
import type { Beverage, DrinkEvent, InterventionEvent, SessionGoalSnapshot, StandardDrinkDefinition } from '@threshold/shared-types';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText, Button, Card, Chip, Hint, IconBadge, Stat } from '../../components/ui';
import { describeServing, formatClock, formatNumber, formatStandardDrinks } from '../../lib/format';
import { colors, minTouchTarget, radii, spacing } from '../../theme';
import { CATEGORY_ICONS } from './icons';

export function DrinkRow({ drink, def, onPress }: { drink: DrinkEvent; def: StandardDrinkDefinition; onPress?: () => void }) {
  const amount = !drink.isAlcoholic ? 'No alcohol' : drink.standardDrinks === null ? 'Strength unknown' : formatStandardDrinks(drink.standardDrinks, def);
  const portion = drink.fractionConsumed < 1 ? `${Math.round(drink.fractionConsumed * 100)}% of ${describeServing(drink.servingInput)}` : describeServing(drink.servingInput);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${drink.beverageName}, ${amount}, at ${formatClock(drink.consumedAt)}`}
      accessibilityHint={onPress ? 'Edit or delete this drink' : undefined}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: minTouchTarget + 8, paddingVertical: spacing.xs }, pressed && { opacity: 0.7 }]}
    >
      <IconBadge name={CATEGORY_ICONS[drink.category]} color={drink.isAlcoholic ? colors.accent : colors.info} background={drink.isAlcoholic ? colors.accentTint : colors.infoTint} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText variant="body">{drink.beverageName}</AppText>
        <AppText variant="footnote" color={colors.textSecondary}>
          {formatClock(drink.consumedAt)} · {portion}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: spacing.xxs }}>
        <AppText variant="callout" color={drink.isAlcoholic ? colors.textPrimary : colors.info}>
          {amount}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {drink.confirmation === 'estimated' ? <Chip label="Estimate" tone="estimated" /> : null}
          {drink.source === 'watch' ? <Chip label="Watch" /> : null}
        </View>
      </View>
    </Pressable>
  );
}

export function PaceCard({ pace, def, goals, summary }: { pace: PaceSnapshot; def: StandardDrinkDefinition; goals: SessionGoalSnapshot; summary: string }) {
  return (
    <Card title="Your pace" icon="timer">
      <AppText>{summary}</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        <Stat label="Last hour" value={formatNumber(pace.windows[60].standardDrinks)} unit={def.labelPlural} />
        <Stat label="Usual gap" value={pace.meanIntervalMs === null ? '—' : formatDuration(pace.meanIntervalMs)} caption={pace.meanIntervalMs === null ? 'after 2 drinks' : 'between drinks'} />
      </View>
      {pace.rapidConsumption ? (
        <AppText variant="callout" color={colors.accent}>
          Your drinks are close together right now.
        </AppText>
      ) : pace.intervalTrend === 'shortening' ? (
        <AppText variant="callout" color={colors.accent}>
          The gaps between drinks are getting shorter.
        </AppText>
      ) : null}
      {pace.windows[60].unknownStrengthCount > 0 ? (
        <Hint>{pace.windows[60].unknownStrengthCount} recent drink(s) of unknown strength aren’t in these numbers.</Hint>
      ) : null}
      {goals.paceGoalMinutesBetweenDrinks ? <Hint icon="target">Your pacing goal: about {goals.paceGoalMinutesBetweenDrinks} min between drinks.</Hint> : null}
    </Card>
  );
}

export function InterventionCard({ event, onAcknowledge, onDismiss }: { event: InterventionEvent; onAcknowledge: () => void; onDismiss: () => void }) {
  return (
    <Card title={event.title} icon="bell.badge" tone="accent" accessibilityLabel={`${event.title}. ${event.body}`}>
      <AppText color={colors.textPrimary}>{event.body}</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="Got it" variant="secondary" onPress={onAcknowledge} style={{ flex: 1 }} />
        <Button label="Dismiss" variant="ghost" onPress={onDismiss} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

/** Big add buttons plus one-tap "again" chips for recent drinks. */
export function QuickLogBar({ recent, onLog, onWater, onMore }: { recent: Beverage[]; onLog: (b: Beverage) => void; onWater: () => void; onMore: () => void }) {
  const again = recent.filter((b) => b.category !== 'water').slice(0, 6);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label="Add a drink" icon="plus" onPress={onMore} style={{ flex: 2 }} size="large" />
        <Button label="Water" icon="drop.fill" variant="secondary" onPress={onWater} style={{ flex: 1 }} size="large" accessibilityHint="Logs a glass of water" />
      </View>
      {again.length > 0 ? (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="caption" color={colors.textTertiary}>
            ONE-TAP AGAIN
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {again.map((b) => (
              <Pressable
                key={b.id}
                onPress={() => onLog(b)}
                accessibilityRole="button"
                accessibilityLabel={`Log ${b.name}, ${describeServing(b.defaultServing)}`}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    minHeight: minTouchTarget + 4,
                    paddingHorizontal: spacing.md,
                    borderRadius: radii.pill,
                    backgroundColor: colors.surfaceRaised,
                    borderWidth: 1,
                    borderColor: colors.border,
                  },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <IconBadge name={CATEGORY_ICONS[b.category]} size={26} color={colors.accent} background={colors.accentTint} />
                <View>
                  <AppText variant="callout">{b.name}</AppText>
                  <AppText variant="caption" color={colors.textTertiary}>
                    {describeServing(b.defaultServing)}
                  </AppText>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
