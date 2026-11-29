import { SymbolView, type SFSymbol } from 'expo-symbols';
import { View } from 'react-native';
import { colors } from '../../theme';

export type IconName = SFSymbol;

/** SF Symbol icon. Decorative by default (hidden from VoiceOver); give it meaning through nearby text. */
export function Icon({ name, size = 20, color = colors.brass, weight = 'medium' }: { name: IconName; size?: number; color?: string; weight?: 'regular' | 'medium' | 'semibold' | 'bold' }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SymbolView name={name} size={size} tintColor={color} weight={weight} type="hierarchical" />
    </View>
  );
}

/** Icon on a soft round badge, used at the start of rows and cards. */
export function IconBadge({ name, color = colors.brass, background = colors.brassTint, size = 36 }: { name: IconName; color?: string; background?: string; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: background, alignItems: 'center', justifyContent: 'center' }}
    >
      <SymbolView name={name} size={size * 0.5} tintColor={color} weight="semibold" type="hierarchical" />
    </View>
  );
}
