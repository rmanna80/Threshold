import { BEVERAGE_TEMPLATES, MINUTE_MS } from '@threshold/core';
import type { BeverageCategory } from '@threshold/shared-types';
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText, Button, Card, IconBadge, ListRow, Screen, SectionHeader } from '../components/ui';
import { featureFlags } from '../config/featureFlags';
import { DraftEditor, draftIsValid } from '../features/session/DraftEditor';
import { draftFromBeverage, draftFromTemplate, ensureBeverage, measurementFromDraft, type DrinkDraft } from '../features/session/drinkInput';
import { CATEGORY_ICONS, MENU_LABELS } from '../features/session/icons';
import { useRecentBeverages } from '../features/session/useSessionData';
import { definitionFor, describeServing } from '../lib/format';
import { getServices } from '../services/container';
import { useAppStore } from '../stores/appStore';
import { useDraftStore } from '../stores/draftStore';
import { useSessionStore } from '../stores/sessionStore';
import { colors, radii, spacing } from '../theme';

const MENU: BeverageCategory[] = ['beer', 'wine', 'spirits', 'cocktail', 'hard_seltzer', 'cider', 'mixed_drink', 'nonalcoholic', 'water'];

const BLANK: DrinkDraft = {
  beverageId: null,
  templateKey: null,
  name: '',
  category: 'custom',
  serving: { value: 12, unit: 'fl_oz_us' },
  abvPercent: null,
  fractionConsumed: 1,
  useTypicalRecipe: false,
  estimate: null,
  minutesAgo: 0,
};

function Header({ title, onBack, backLabel = 'Close' }: { title: string; onBack: () => void; backLabel?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <AppText variant="title2" accessibilityRole="header" style={{ flex: 1 }}>
        {title}
      </AppText>
      <Button label={backLabel} variant="ghost" onPress={onBack} />
    </View>
  );
}

function Tile({ category, onPress }: { category: BeverageCategory; onPress: () => void }) {
  const alcoholic = category !== 'water' && category !== 'nonalcoholic';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={MENU_LABELS[category]}
      style={({ pressed }) => [
        {
          width: '48%',
          flexGrow: 1,
          minHeight: 96,
          borderRadius: radii.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.md,
          gap: spacing.sm,
          justifyContent: 'space-between',
        },
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
      ]}
    >
      <IconBadge name={CATEGORY_ICONS[category]} size={40} color={alcoholic ? colors.accent : colors.info} background={alcoholic ? colors.accentTint : colors.infoTint} />
      <AppText variant="headline">{MENU_LABELS[category]}</AppText>
    </Pressable>
  );
}

export default function LogDrink() {
  const prefs = useAppStore((s) => s.preferences);
  const session = useSessionStore((s) => s.session);
  const { start, logDrink } = useSessionStore.getState();
  const recent = useRecentBeverages();
  const qc = useQueryClient();
  const def = definitionFor(prefs);
  const [category, setCategory] = useState<BeverageCategory | null>(null);
  const [draft, setDraft] = useState<DrinkDraft | null>(null);
  const [busy, setBusy] = useState(false);

  // Pick up a draft produced by the label scanner.
  useFocusEffect(
    useCallback(() => {
      const scanned = useDraftStore.getState().draft;
      if (scanned) {
        setDraft(scanned);
        useDraftStore.getState().set(null);
      }
    }, [setDraft]),
  );

  const submit = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      const { repos, clock } = getServices();
      const beverageId = await ensureBeverage(repos, draft, clock.now());
      const r = await logDrink({
        beverage: { id: beverageId, name: draft.name, category: draft.category === 'custom' ? 'custom' : draft.category },
        measurement: measurementFromDraft(draft, def),
        consumedAt: draft.minutesAgo > 0 ? clock.now() - draft.minutesAgo * MINUTE_MS : undefined,
        source: draft.templateKey === 'label_scan' ? 'label_scan' : 'manual',
      });
      if (!r.ok) {
        Alert.alert('Couldn’t add this drink', r.errors.map((e) => e.message).join('\n'));
        return;
      }
      void qc.invalidateQueries({ queryKey: ['beverages'] });
      router.back();
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title="Start the night first" onBack={() => router.back()} />
        <AppText color={colors.textSecondary}>Drinks belong to a night so Threshold can follow your pace. Start one and you’re ready to add drinks.</AppText>
        <Button
          label="Start tonight"
          icon="moon.stars.fill"
          size="large"
          onPress={async () => {
            const r = await start();
            if (!r.ok) Alert.alert('Couldn’t start the night', r.errors[0]?.message ?? '');
          }}
        />
      </Screen>
    );
  }

  if (draft) {
    return (
      <Screen
        edges={['top', 'bottom']}
        footer={
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button label="Back" variant="secondary" onPress={() => setDraft(null)} style={{ flex: 1 }} />
            <Button label="Add drink" icon="plus" onPress={submit} loading={busy} disabled={!draftIsValid(draft, def)} style={{ flex: 2 }} testID="confirm-log" />
          </View>
        }
      >
        <Header title={draft.name || 'Something else'} onBack={() => router.back()} />
        <DraftEditor draft={draft} onChange={setDraft} def={def} allowTime editableName={draft.templateKey === null || draft.templateKey === 'label_scan'} />
      </Screen>
    );
  }

  if (category) {
    const items = BEVERAGE_TEMPLATES.filter((t) => t.category === category);
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title={MENU_LABELS[category]} onBack={() => setCategory(null)} backLabel="Back" />
        <AppText color={colors.textSecondary}>Pick the closest one — you can change the size and strength next.</AppText>
        <Card>
          {items.map((t) => (
            <ListRow
              key={t.key}
              icon={CATEGORY_ICONS[t.category]}
              iconColor={category === 'water' || category === 'nonalcoholic' ? colors.info : colors.accent}
              title={t.name}
              subtitle={`${describeServing(t.defaultServing)}${t.abvPercent !== null ? ` · ${t.abvPercent}%` : t.typicalRecipe ? ' · typical recipe' : ''}`}
              onPress={() => setDraft(draftFromTemplate(t))}
            />
          ))}
        </Card>
      </Screen>
    );
  }

  const usual = (recent.data ?? []).slice(0, 5);
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="Add a drink" onBack={() => router.back()} />

      {usual.length > 0 ? (
        <>
          <SectionHeader title="Your usual" />
          <Card>
            {usual.map((b) => (
              <ListRow
                key={b.id}
                icon={CATEGORY_ICONS[b.category]}
                iconColor={b.category === 'water' || b.category === 'nonalcoholic' ? colors.info : colors.accent}
                title={b.name}
                subtitle={`${describeServing(b.defaultServing)}${b.abvPercent !== null ? ` · ${b.abvPercent}%` : ''}`}
                onPress={() => setDraft(draftFromBeverage(b))}
              />
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="The menu" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {MENU.map((c) => (
          <Tile key={c} category={c} onPress={() => setCategory(c)} />
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {featureFlags.labelScanning ? <Button label="Scan a label" icon="camera.viewfinder" variant="secondary" onPress={() => router.push('/scan-label')} style={{ flex: 1 }} /> : null}
        <Button
          label="Something else"
          icon="pencil"
          variant="secondary"
          onPress={() => setDraft({ ...BLANK, serving: prefs.unitSystem === 'metric' ? { value: 330, unit: 'ml' } : BLANK.serving })}
          style={{ flex: 1 }}
        />
      </View>
    </Screen>
  );
}
