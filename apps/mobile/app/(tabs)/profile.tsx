import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../src/lib/api-client';
import { queryKeys } from '../../src/lib/query-client';
import { theme } from '../../src/theme/tokens';

export default function ProfileScreen() {
  const qc = useQueryClient();
  const [phone, setPhone] = useState('+14155550199');
  const [otp, setOtp] = useState('123456');
  const [otpSent, setOtpSent] = useState(false);

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: () => apiClient.getMe(),
    retry: false,
  });

  const user = meQuery.data?.user;

  if (!user) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>Sign in with Phone OTP</Text>
        <Text style={styles.subheading}>Passwordless auth · Your phone is never stored in plaintext</Text>

        <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="+14155550199" />
        {otpSent ? (
          <>
            <TextInput style={styles.input} value={otp} onChangeText={setOtp} placeholder="6-digit OTP" />
            <Pressable
              style={styles.btn}
              onPress={async () => {
                await apiClient.verifyOtp({
                  phone,
                  code: otp,
                  displayName: 'Neighbor',
                  deviceFingerprint: 'mobile-expo-device-01',
                });
                await qc.invalidateQueries({ queryKey: queryKeys.me });
              }}
            >
              <Text style={styles.btnText}>Verify & Continue</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            style={styles.btn}
            onPress={async () => {
              await apiClient.requestOtp(phone);
              setOtpSent(true);
            }}
          >
            <Text style={styles.btnText}>Send OTP Code</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{user.displayName}</Text>
      <Text style={styles.subheading}>{user.neighborhoodLabel ?? 'Local Neighbor'}</Text>

      <View style={styles.statsCard}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{Math.round(user.reliabilityScore)}%</Text>
          <Text style={styles.statLabel}>Reliability</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{user.itemsGivenCount}</Text>
          <Text style={styles.statLabel}>Given</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{user.itemsReceivedCount}</Text>
          <Text style={styles.statLabel}>Received</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{user.noShowCount}</Text>
          <Text style={styles.statLabel}>No-Shows</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.md },
  heading: { fontSize: 22, fontWeight: '800', color: theme.colors.text },
  subheading: { fontSize: 13, color: theme.colors.textMuted, marginBottom: theme.spacing.md },
  input: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    padding: 12,
    marginBottom: theme.spacing.sm,
  },
  btn: {
    backgroundColor: theme.colors.primary,
    paddingVertical: 14,
    borderRadius: theme.radius.md,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontWeight: '700' },
  statsCard: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  stat: { alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '800', color: theme.colors.primary },
  statLabel: { fontSize: 12, color: theme.colors.textMuted },
});
