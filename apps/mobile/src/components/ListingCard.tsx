import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@pass-it-on/shared';
import { theme } from '../theme/tokens';

interface ListingCardProps {
  listing: PublicListing;
  onPress: (id: string) => void;
}

export function ListingCard({ listing, onPress }: ListingCardProps) {
  return (
    <Pressable style={styles.card} onPress={() => onPress(listing.id)}>
      <View style={styles.headerRow}>
        <View style={styles.freeBadge}>
          <Text style={styles.freeBadgeText}>FREE</Text>
        </View>
        {listing.distanceBadge ? (
          <Text style={styles.distance}>{listing.distanceBadge}</Text>
        ) : null}
      </View>

      <Text style={styles.title}>{listing.title}</Text>
      <Text style={styles.description} numberOfLines={2}>
        {listing.description}
      </Text>

      <View style={styles.footerRow}>
        <Text style={styles.meta}>
          {listing.category.replace('_', ' ')} · {listing.condition.replace('_', ' ')}
        </Text>
        {listing.giver ? (
          <Text style={styles.reliability}>
            {listing.giver.displayName} · {Math.round(listing.giver.reliabilityScore)}% reliable
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  freeBadge: {
    backgroundColor: theme.colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: theme.radius.pill,
  },
  freeBadgeText: {
    color: theme.colors.primary,
    fontWeight: '700',
    fontSize: 12,
  },
  distance: {
    color: theme.colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    color: theme.colors.text,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  description: {
    color: theme.colors.textMuted,
    fontSize: 14,
    marginBottom: theme.spacing.sm,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meta: {
    color: theme.colors.textMuted,
    fontSize: 12,
    textTransform: 'capitalize',
  },
  reliability: {
    color: theme.colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
});
