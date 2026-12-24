import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ListingCategory } from '@pass-it-on/shared';
import { theme } from '../theme/tokens';

const RADIUS_OPTIONS = [1000, 3000, 5000, 10000];
const CATEGORY_OPTIONS: Array<ListingCategory | undefined> = [
  undefined,
  'furniture',
  'kitchen',
  'electronics',
  'books',
  'kids_baby',
  'clothing',
  'household',
];

interface FilterBarProps {
  radiusMeters: number;
  category?: ListingCategory;
  onRadiusChange: (radius: number) => void;
  onCategoryChange: (cat?: ListingCategory) => void;
}

export function FilterBar({
  radiusMeters,
  category,
  onRadiusChange,
  onCategoryChange,
}: FilterBarProps) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row}>
        {RADIUS_OPTIONS.map((r) => {
          const active = r === radiusMeters;
          return (
            <Pressable
              key={r}
              onPress={() => onRadiusChange(r)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {r / 1000} km
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row}>
        {CATEGORY_OPTIONS.map((c) => {
          const active = c === category;
          return (
            <Pressable
              key={c ?? 'all'}
              onPress={() => onCategoryChange(c)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {c ? c.replace('_', ' ') : 'All Free'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing.md,
  },
  row: {
    marginBottom: theme.spacing.xs,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginRight: theme.spacing.xs,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    color: theme.colors.text,
    fontSize: 13,
    textTransform: 'capitalize',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
