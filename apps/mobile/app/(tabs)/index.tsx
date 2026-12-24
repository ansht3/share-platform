import React, { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ListingCategory } from '@pass-it-on/shared';
import { apiClient } from '../../src/lib/api-client';
import { queryKeys } from '../../src/lib/query-client';
import { FilterBar } from '../../src/components/FilterBar';
import { ListingCard } from '../../src/components/ListingCard';
import { theme } from '../../src/theme/tokens';

const DEFAULT_COORDS = { lat: 40.6712, lng: -73.9818 };

export default function FeedScreen({ onSelectListing }: { onSelectListing?: (id: string) => void }) {
  const [radiusMeters, setRadiusMeters] = useState(5000);
  const [category, setCategory] = useState<ListingCategory | undefined>(undefined);

  const feedQuery = useQuery({
    queryKey: queryKeys.feed(radiusMeters, category),
    queryFn: () =>
      apiClient.getFeed({
        lat: DEFAULT_COORDS.lat,
        lng: DEFAULT_COORDS.lng,
        radiusMeters,
        category,
      }),
  });

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Pass It On</Text>
      <Text style={styles.subheading}>Everything nearby is 100% free · Locations jittered 300–500m</Text>

      <FilterBar
        radiusMeters={radiusMeters}
        category={category}
        onRadiusChange={setRadiusMeters}
        onCategoryChange={setCategory}
      />

      <FlatList
        data={feedQuery.data?.items ?? []}
        keyExtractor={(item) => item.id}
        refreshing={feedQuery.isRefetching}
        onRefresh={() => void feedQuery.refetch()}
        renderItem={({ item }) => (
          <ListingCard listing={item} onPress={(id) => onSelectListing?.(id)} />
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {feedQuery.isLoading ? 'Loading neighborhood items…' : 'No free items in this radius yet.'}
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.md },
  heading: { fontSize: 24, fontWeight: '800', color: theme.colors.text },
  subheading: { fontSize: 13, color: theme.colors.textMuted, marginBottom: theme.spacing.md },
  empty: { textAlign: 'center', color: theme.colors.textMuted, marginTop: 40 },
});
