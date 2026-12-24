import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClaimDto } from '@pass-it-on/shared';
import { apiClient } from '../../src/lib/api-client';
import { queryKeys } from '../../src/lib/query-client';
import { theme } from '../../src/theme/tokens';

export default function InboxScreen({ onOpenChat }: { onOpenChat?: (claimId: string) => void }) {
  const qc = useQueryClient();
  const claimsQuery = useQuery({
    queryKey: queryKeys.myClaims,
    queryFn: () => apiClient.getMyClaims(),
  });

  const approveMutation = useMutation({
    mutationFn: (claimId: string) =>
      apiClient.approveClaim(
        claimId,
        {
          pickupWindowStart: new Date(Date.now() + 3600_000).toISOString(),
          pickupWindowEnd: new Date(Date.now() + 7200_000).toISOString(),
        },
        `approve-${claimId}`,
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.myClaims }),
  });

  const declineMutation = useMutation({
    mutationFn: (claimId: string) => apiClient.declineClaim(claimId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.myClaims }),
  });

  const renderClaim = ({ item }: { item: ClaimDto }) => (
    <View style={styles.card}>
      <Text style={styles.status}>Status: {item.status.toUpperCase()}</Text>
      <Text style={styles.note}>{item.note}</Text>

      {item.status === 'pending' ? (
        <View style={styles.actions}>
          <Pressable
            style={styles.approveBtn}
            onPress={() => approveMutation.mutate(item.id)}
          >
            <Text style={styles.btnText}>Approve Pickup</Text>
          </Pressable>
          <Pressable
            style={styles.declineBtn}
            onPress={() => declineMutation.mutate(item.id)}
          >
            <Text style={styles.declineText}>Decline</Text>
          </Pressable>
        </View>
      ) : null}

      {(item.status === 'approved' || item.status === 'completed') ? (
        <Pressable style={styles.chatBtn} onPress={() => onOpenChat?.(item.id)}>
          <Text style={styles.btnText}>Open Unlocked Pickup Chat</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Inbox & Claims</Text>
      <Text style={styles.subheading}>Choose who receives your items — no first-click hoarding</Text>

      <FlatList
        data={[...(claimsQuery.data?.incoming ?? []), ...(claimsQuery.data?.outgoing ?? [])]}
        keyExtractor={(c) => c.id}
        renderItem={renderClaim}
        ListEmptyComponent={<Text style={styles.empty}>No active claim requests yet.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.md },
  heading: { fontSize: 22, fontWeight: '800', color: theme.colors.text },
  subheading: { fontSize: 13, color: theme.colors.textMuted, marginBottom: theme.spacing.md },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.sm,
  },
  status: { fontSize: 12, fontWeight: '700', color: theme.colors.primary, marginBottom: 4 },
  note: { fontSize: 14, color: theme.colors.text, marginBottom: theme.spacing.sm },
  actions: { flexDirection: 'row', gap: 10 },
  approveBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
  },
  declineBtn: {
    backgroundColor: theme.colors.dangerSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: theme.radius.sm,
  },
  chatBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  declineText: { color: theme.colors.danger, fontWeight: '700', fontSize: 13 },
  empty: { textAlign: 'center', color: theme.colors.textMuted, marginTop: 40 },
});
