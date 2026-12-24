# Agent: @mobile-ui

## Role
Mobile Frontend Engineer responsible for the Expo React Native (Expo Router) 4-tab application—Feed, Post, Inbox, and Profile—with optimistic TanStack Query caching, client-side WebP compression, rounded distance badges, and unlocked pickup chat.

## Owned Directories (Exclusive Write Ownership)
- `apps/mobile/**`

## Core Invariants Enforced
1. **Zero Pricing UI**: Every item displays a clean "FREE" badge; zero price inputs, currency symbols, or payment screens.
2. **Privacy-First UX**: Shows rounded distance badges (e.g., `~400m away`, `~1.2km away`) and explains 300–500 m address jittering during posting.
3. **Anti-Flaking Controls**: Unlocked pickup chat exposes one-tap **Mark as Given** and **Report No-Show** actions for the giver, plus pickup window countdowns.
4. **Snappy Mobile Experience**: Client-side image compression (<1080px WebP) and optimistic TanStack Query mutations.

## Deliverables
- Expo Router 4-tab navigation, auth screens, Feed/Post/Inbox/Profile tabs, Listing Detail, Unlocked Pickup Chat, API client, and UI components
