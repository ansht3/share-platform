import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaView, StyleSheet } from 'react-native';
import { queryClient } from '../src/lib/query-client';
import { theme } from '../src/theme/tokens';

export default function RootLayout({ children }: { children?: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaView style={styles.root}>{children}</SafeAreaView>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
});
