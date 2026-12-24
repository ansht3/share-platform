import React, { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChatMessageDto } from '@pass-it-on/shared';
import { apiClient } from '../../src/lib/api-client';
import { queryKeys } from '../../src/lib/query-client';
import { theme } from '../../src/theme/tokens';

interface PickupChatScreenProps {
  claimId: string;
  isGiver?: boolean;
}

/**
 * Unlocked 1-on-1 Pickup Chat featuring optimistic messaging and one-tap
 * "Mark as Given" and "Report No-Show" anti-flaking controls.
 */
export default function PickupChatScreen({ claimId, isGiver = true }: PickupChatScreenProps) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const messagesQuery = useQuery({
    queryKey: queryKeys.messages(claimId),
    queryFn: () => apiClient.getMessages(claimId),
  });

  const sendMutation = useMutation({
    mutationFn: (body: string) => apiClient.sendMessage(claimId, body),
    onMutate: async (body: string) => {
      await qc.cancelQueries({ queryKey: queryKeys.messages(claimId) });
      const prev = qc.getQueryData<{ messages: ChatMessageDto[] }>(queryKeys.messages(claimId));
      const optimistic: ChatMessageDto = {
        id: `optimistic-${Date.now()}`,
        claimId,
        senderId: 'me',
        body,
        createdAt: new Date().toISOString(),
      };
      qc.setQueryData(queryKeys.messages(claimId), {
        messages: [...(prev?.messages ?? []), optimistic],
      });
      return { prev };
    },
    onError: (_err, _body, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKeys.messages(claimId), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.messages(claimId) }),
  });

  const completeMutation = useMutation({
    mutationFn: () => apiClient.completeClaim(claimId, `complete-${claimId}`),
    onSuccess: () => {
      setActionBanner('Marked as Given! Reliability & completion counters updated.');
      void qc.invalidateQueries({ queryKey: queryKeys.myClaims });
    },
  });

  const noShowMutation = useMutation({
    mutationFn: () => apiClient.reportNoShow(claimId, `noshow-${claimId}`),
    onSuccess: () => {
      setActionBanner('No-Show reported. Listing reverted to available for other neighbors.');
      void qc.invalidateQueries({ queryKey: queryKeys.myClaims });
      void qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Pickup Chat</Text>

      {isGiver ? (
        <View style={styles.giverControls}>
          <Pressable
            style={styles.givenBtn}
            onPress={() => completeMutation.mutate()}
          >
            <Text style={styles.givenText}>Mark as Given</Text>
          </Pressable>
          <Pressable
            style={styles.noShowBtn}
            onPress={() => noShowMutation.mutate()}
          >
            <Text style={styles.noShowText}>Report No-Show</Text>
          </Pressable>
        </View>
      ) : null}

      {actionBanner ? <Text style={styles.banner}>{actionBanner}</Text> : null}

      <FlatList
        style={styles.list}
        data={messagesQuery.data?.messages ?? []}
        keyExtractor={(m) => m.id}
        renderItem={({ item }) => (
          <View style={styles.bubble}>
            <Text style={styles.bubbleText}>{item.body}</Text>
          </View>
        )}
      />

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Coordinate pickup window..."
        />
        <Pressable
          style={styles.sendBtn}
          onPress={() => {
            if (!draft.trim()) return;
            sendMutation.mutate(draft.trim());
            setDraft('');
          }}
        >
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.md },
  heading: { fontSize: 20, fontWeight: '800', color: theme.colors.text, marginBottom: 8 },
  giverControls: { flexDirection: 'row', gap: 10, marginBottom: theme.spacing.sm },
  givenBtn: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    paddingVertical: 10,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
  },
  givenText: { color: '#FFFFFF', fontWeight: '700' },
  noShowBtn: {
    flex: 1,
    backgroundColor: theme.colors.dangerSoft,
    paddingVertical: 10,
    borderRadius: theme.radius.sm,
    alignItems: 'center',
  },
  noShowText: { color: theme.colors.danger, fontWeight: '700' },
  banner: {
    backgroundColor: theme.colors.primarySoft,
    color: theme.colors.primary,
    padding: 10,
    borderRadius: theme.radius.sm,
    marginBottom: theme.spacing.sm,
    fontSize: 13,
    fontWeight: '600',
  },
  list: { flex: 1 },
  bubble: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 10,
    borderRadius: theme.radius.md,
    marginBottom: 8,
  },
  bubbleText: { color: theme.colors.text, fontSize: 14 },
  composer: { flexDirection: 'row', gap: 8, paddingTop: 8 },
  input: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sendBtn: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: theme.radius.sm,
  },
  sendText: { color: '#FFFFFF', fontWeight: '700' },
});
