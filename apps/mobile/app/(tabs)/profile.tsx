import Constants from 'expo-constants';
import type { NotificationFrequency } from '@threshold/shared-types';
import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText, Card, Hint, ListRow, Screen, SectionHeader } from '../../components/ui';
import { featureFlags } from '../../config/featureFlags';
import { WatchStatusRow } from '../../features/profile/WatchStatusRow';
import { definitionFor, formatNumber } from '../../lib/format';
import { useAppStore } from '../../stores/appStore';
import { colors, spacing } from '../../theme';

const REMINDERS: Record<NotificationFrequency, string> = { minimal: 'Few reminders', standard: 'Standard reminders', frequent: 'More reminders' };

export default function You() {
  const prefs = useAppStore((s) => s.preferences);
  const goals = useAppStore((s) => s.goals);
  const encrypted = useAppStore((s) => s.encryptedStorage);
  const def = definitionFor(prefs);
  const goalParts = [
    goals.maxStandardDrinksPerSession !== null ? `${formatNumber(goals.maxStandardDrinksPerSession)} a night` : null,
    goals.maxStandardDrinksPerWeek !== null ? `${formatNumber(goals.maxStandardDrinksPerWeek)} a week` : null,
    goals.alcoholFreeDaysPerWeek !== null ? `${goals.alcoholFreeDaysPerWeek} alcohol-free days` : null,
  ].filter(Boolean);
  return (
    <Screen>
      <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
        <AppText variant="title1" accessibilityRole="header">
          You
        </AppText>
        <AppText color={colors.textSecondary}>Your goals, your watch and your data.</AppText>
      </View>

      <SectionHeader title="Your plan" />
      <Card>
        <ListRow icon="target" title="Goals" subtitle={goalParts.length ? goalParts.join(' · ') : 'No goals set yet'} onPress={() => router.push('/settings/goals')} />
        <ListRow
          icon="slider.horizontal.3"
          title="Preferences"
          subtitle={`${def.labelPlural} (${def.gramsEthanol} g) · ${REMINDERS[prefs.notificationFrequency]}${prefs.quietMode ? ' · quiet mode' : ''}`}
          onPress={() => router.push('/settings/preferences')}
        />
      </Card>

      <SectionHeader title="Apple Watch" />
      <Card>
        <WatchStatusRow />
      </Card>

      <SectionHeader title="Privacy & data" />
      <Card>
        <ListRow icon="hand.raised.fill" title="Permissions" subtitle="Apple Health, notifications, motion" onPress={() => router.push('/settings/privacy')} />
        <ListRow icon="square.and.arrow.up" title="Export or delete your data" subtitle="Download a copy, or erase everything" onPress={() => router.push('/settings/data')} />
        {featureFlags.cloudSync ? <ListRow icon="icloud" title="Cloud backup" subtitle={prefs.cloudSyncEnabled ? 'On' : 'Off'} onPress={() => router.push('/settings/sync')} /> : null}
        <Hint icon={encrypted ? 'lock.fill' : 'lock.open'}>{encrypted ? 'Your data is encrypted on this phone.' : 'Encryption isn’t available in this build.'}</Hint>
      </Card>

      <SectionHeader title="Safety" />
      <Card tone="safety">
        <ListRow icon="cross.case.fill" destructive title="Emergency info" subtitle="Signs of alcohol poisoning and who to call" onPress={() => router.push('/emergency')} />
      </Card>

      {featureFlags.gestureResearchMode ? (
        <>
          <SectionHeader title="Research" />
          <Card>
            <ListRow icon="waveform" title="Gesture research recording" subtitle="Internal builds only — consenting participants" onPress={() => router.push('/settings/research')} />
          </Card>
        </>
      ) : null}

      <SectionHeader title="About" />
      <Card>
        <ListRow icon="info.circle" title="About Threshold" subtitle={`Version ${Constants.expoConfig?.version ?? '—'} · Comeback Technologies LLC`} onPress={() => router.push('/settings/about')} />
      </Card>
    </Screen>
  );
}
