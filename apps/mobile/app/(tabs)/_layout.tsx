import { Redirect, Tabs } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ColorValue } from 'react-native';
import { useAppStore } from '../../stores/appStore';
import { colors, fonts } from '../../theme';

function icon(name: SFSymbol) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <SymbolView name={name} tintColor={typeof color === 'string' ? color : colors.textTertiary} size={size} type="hierarchical" />;
  }
  return TabIcon;
}

/** Four places: Tonight (the main thing), Mornings, Progress, and You. */
export default function TabsLayout() {
  const onboarded = useAppStore((s) => s.onboardingCompleted);
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.serif, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Tonight', tabBarIcon: icon('moon.stars.fill') }} />
      <Tabs.Screen name="recovery" options={{ title: 'Mornings', tabBarIcon: icon('sunrise.fill') }} />
      <Tabs.Screen name="insights" options={{ title: 'Progress', tabBarIcon: icon('chart.line.uptrend.xyaxis') }} />
      <Tabs.Screen name="profile" options={{ title: 'You', tabBarIcon: icon('person.crop.circle') }} />
      <Tabs.Screen name="session" options={{ href: null }} />
    </Tabs>
  );
}
