import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../src/theme/tokens';
import FeedScreen from './index';
import PostScreen from './post';
import InboxScreen from './inbox';
import ProfileScreen from './profile';

export type TabKey = 'feed' | 'post' | 'inbox' | 'profile';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'feed', label: 'Feed' },
  { key: 'post', label: 'Post' },
  { key: 'inbox', label: 'Inbox' },
  { key: 'profile', label: 'Profile' },
];

/**
 * 4-Tab Expo Router Layout: Feed, Post, Inbox, Profile.
 */
export default function TabsLayout() {
  const [activeTab, setActiveTab] = useState<TabKey>('feed');

  return (
    <View style={styles.container}>
      <View style={styles.body}>
        {activeTab === 'feed' && <FeedScreen />}
        {activeTab === 'post' && <PostScreen />}
        {activeTab === 'inbox' && <InboxScreen />}
        {activeTab === 'profile' && <ProfileScreen />}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingVertical: 12,
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabLabel: { fontSize: 13, color: theme.colors.textMuted, fontWeight: '600' },
  tabLabelActive: { color: theme.colors.primary, fontWeight: '700' },
});
