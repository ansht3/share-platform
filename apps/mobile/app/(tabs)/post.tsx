import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ItemCondition, ListingCategory } from '@pass-it-on/shared';
import { apiClient } from '../../src/lib/api-client';
import { compressToWebp } from '../../src/lib/image-compression';
import { theme } from '../../src/theme/tokens';

export default function PostScreen() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ListingCategory>('household');
  const [condition] = useState<ItemCondition>('good');
  const [pickupNotes, setPickupNotes] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const postMutation = useMutation({
    mutationFn: async () => {
      // Compress photo client-side (< 1080px WebP) and request R2 presigned URL
      const compressed = await compressToWebp('file:///local/item-photo.jpg', 2400, 1800);
      const presigned = await apiClient.presignWebpUpload(compressed.estimatedBytes);

      // Run Gemini Vision moderation & auto-tagging
      const { moderation } = await apiClient.moderateDraft(
        presigned.publicUrl,
        title,
        description,
      );
      if (!moderation.allowed) {
        throw new Error(moderation.rejectionReason || 'Item blocked by safety moderation');
      }

      return apiClient.createListing({
        title: title.trim() || moderation.suggestedTitle,
        description: description.trim(),
        category: moderation.suggestedCategory || category,
        condition,
        photoUrls: [presigned.publicUrl],
        pickupNotes: pickupNotes.trim() || undefined,
        exactLocation: { lat: 40.6712, lng: -73.9818 },
        aiTags: moderation.tags,
      });
    },
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setPickupNotes('');
      setStatusMessage('Posted for free! Your address was jittered 300–500m for privacy.');
      void qc.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (err) => {
      setStatusMessage(err instanceof Error ? err.message : 'Could not post listing');
    },
  });

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.heading}>Pass Something On</Text>
      <Text style={styles.notice}>
        100% Free Forever · No prices allowed · Exact address stays private until you approve a neighbor.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="What are you giving away?"
        value={title}
        onChangeText={setTitle}
      />
      <TextInput
        style={[styles.input, styles.multiline]}
        placeholder="Describe condition & details"
        multiline
        value={description}
        onChangeText={setDescription}
      />
      <TextInput
        style={styles.input}
        placeholder="Pickup notes (e.g. Porch pickup after 6pm)"
        value={pickupNotes}
        onChangeText={setPickupNotes}
      />

      <View style={styles.categoryRow}>
        {(['furniture', 'kitchen', 'books', 'electronics', 'household'] as ListingCategory[]).map(
          (c) => (
            <Pressable
              key={c}
              onPress={() => setCategory(c)}
              style={[styles.chip, category === c && styles.chipActive]}
            >
              <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
            </Pressable>
          ),
        )}
      </View>

      <Pressable
        style={styles.submitBtn}
        disabled={postMutation.isPending}
        onPress={() => postMutation.mutate()}
      >
        <Text style={styles.submitText}>
          {postMutation.isPending ? 'Compressing WebP & Posting…' : 'Post Free Item'}
        </Text>
      </Pressable>

      {statusMessage ? <Text style={styles.status}>{statusMessage}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.md },
  heading: { fontSize: 22, fontWeight: '800', color: theme.colors.text, marginBottom: 4 },
  notice: { fontSize: 13, color: theme.colors.primary, marginBottom: theme.spacing.md },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    padding: 12,
    marginBottom: theme.spacing.sm,
  },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: theme.spacing.md },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: 12, color: theme.colors.text, textTransform: 'capitalize' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  submitBtn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  status: { marginTop: theme.spacing.md, color: theme.colors.text, fontSize: 13 },
});
