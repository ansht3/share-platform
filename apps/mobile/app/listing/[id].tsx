import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../src/lib/api-client';
import { queryKeys } from '../../src/lib/query-client';
import { theme } from '../../src/theme/tokens';

export default function ListingDetailScreen({ listingId }: { listingId: string }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const listingQuery = useQuery({
    queryKey: queryKeys.listing(listingId),
    queryFn: () => apiClient.getListing(listingId),
  });

  const claimMutation = useMutation({
    mutationFn: () =>
      apiClient.createClaim(listingId, { note: note.trim() }, `claim-${listingId}-${Date.now()}`),
    onSuccess: () => {
      setNote('');
      setFeedback('Claim request sent! Chat unlocks once the giver approves your pickup window.');
      void qc.invalidateQueries({ queryKey: queryKeys.myClaims });
    },
    onError: (err) => {
      setFeedback(err instanceof Error ? err.message : 'Unable to request claim');
    },
  });

  const listing = listingQuery.data?.listing;
  if (!listing) {
    return (
      <View style={styles.container}>
        <Text style={styles.muted}>Loading free item…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>FREE · {listing.distanceBadge ?? 'Nearby'}</Text>
      </View>
      <Text style={styles.title}>{listing.title}</Text>
      <Text style={styles.description}>{listing.description}</Text>

      {listing.giver ? (
        <View style={styles.giverBox}>
          <Text style={styles.giverName}>{listing.giver.displayName}</Text>
          <Text style={styles.muted}>
            {Math.round(listing.giver.reliabilityScore)}% reliable · {listing.giver.itemsGivenCount} items passed on
          </Text>
        </View>
      ) : null}

      <TextInput
        style={styles.input}
        placeholder="Tell the giver when you can pick up (no first-click hoarding)"
        value={note}
        onChangeText={setNote}
      />

      <Pressable
        style={styles.claimBtn}
        disabled={claimMutation.isPending || note.trim().length < 3}
        onPress={() => claimMutation.mutate()}
      >
        <Text style={styles.claimText}>
          {claimMutation.isPending ? 'Sending Request…' : 'Request Free Pickup'}
        </Text>
      </Pressable>

      {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.md },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
    marginBottom: 8,
  },
  badgeText: { color: theme.colors.primary, fontWeight: '700', fontSize: 12 },
  title: { fontSize: 22, fontWeight: '800', color: theme.colors.text, marginBottom: 8 },
  description: { fontSize: 15, color: theme.colors.text, marginBottom: theme.spacing.md },
  giverBox: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  giverName: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.textMuted, fontSize: 13 },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    padding: 12,
    marginBottom: theme.spacing.sm,
  },
  claimBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    alignItems: 'center',
  },
  claimText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  feedback: { marginTop: theme.spacing.sm, color: theme.colors.primary, fontSize: 13 },
});
