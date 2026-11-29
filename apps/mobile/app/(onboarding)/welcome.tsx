import { router } from 'expo-router';
import { View } from 'react-native';
import { AppText, Card, IconBadge, type IconName } from '../../components/ui';
import { OnboardingStep } from '../../features/onboarding/OnboardingStep';
import { colors, spacing } from '../../theme';

const FEATURES: readonly { icon: IconName; title: string; body: string }[] = [
  { icon: 'plus.circle.fill', title: 'Add drinks in a tap', body: 'From your phone or your Apple Watch.' },
  { icon: 'timer', title: 'Keep your own pace', body: 'Gentle reminders based on the goals you set.' },
  { icon: 'sunrise.fill', title: 'Check in the next morning', body: 'See how your nights affect your sleep and how you feel.' },
  { icon: 'chart.bar.fill', title: 'Watch your progress', body: 'Weekly totals and alcohol-free days, at a glance.' },
];

export default function Welcome() {
  return (
    <OnboardingStep
      step="welcome"
      icon="wineglass.fill"
      title="Welcome to Threshold"
      subtitle="A private way to keep track of your drinking, pace yourself, and drink less if you want to."
      primaryLabel="Get started"
      onPrimary={() => router.push('/eligibility')}
    >
      <Card>
        {FEATURES.map((f) => (
          <View key={f.title} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <IconBadge name={f.icon} color={colors.accent} />
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="headline">{f.title}</AppText>
              <AppText variant="footnote" color={colors.textSecondary}>
                {f.body}
              </AppText>
            </View>
          </View>
        ))}
      </Card>
      <Card title="What Threshold is not" icon="exclamationmark.shield" tone="info">
        <View style={{ gap: spacing.sm }}>
          <AppText color={colors.textSecondary}>• It does not measure blood alcohol and cannot tell you whether you are sober.</AppText>
          <AppText color={colors.textSecondary}>• It can never tell you whether it is safe to drive. If you have been drinking, don’t drive.</AppText>
          <AppText color={colors.textSecondary}>• It does not define a safe amount to drink or guarantee you won’t feel unwell.</AppText>
          <AppText color={colors.textSecondary}>• It is not medical care. If someone may have alcohol poisoning, call emergency services.</AppText>
        </View>
      </Card>
      <AppText variant="footnote" color={colors.textTertiary}>
        Your data stays on this phone unless you choose to turn on cloud backup.
      </AppText>
    </OnboardingStep>
  );
}
