-- Neighborhood seed data (Brooklyn / Manhattan / San Francisco sample communities)
-- All coordinates are public neighborhood centroids jittered 300-500m from residential blocks.

INSERT INTO users (id, phone_hash, display_name, neighborhood_label, home_h3_res7, items_given_count, reliability_score)
VALUES
  ('11111111-1111-4111-8111-111111111101', repeat('a', 64), 'Maya Lin', 'Park Slope, Brooklyn', '872a1072dffffff', 14, 98.50),
  ('11111111-1111-4111-8111-111111111102', repeat('b', 64), 'Devon Brooks', 'Mission District, SF', '872830828ffffff', 9, 96.00),
  ('11111111-1111-4111-8111-111111111103', repeat('c', 64), 'Priya Patel', 'Astoria, Queens', '872a100d2ffffff', 21, 99.20)
ON CONFLICT (phone_hash) DO NOTHING;

INSERT INTO listings (
  id, giver_id, title, description, category, condition, status,
  photo_urls, pickup_notes, approx_location, approx_lat, approx_lng,
  h3_res7, neighborhood_label, ai_tags
)
VALUES
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111101',
    'Solid Oak Bookshelf (5-Tier)',
    'Sturdy 5-tier oak bookshelf in great shape. Moving apartments and passing it on to a neighbor.',
    'furniture',
    'good',
    'available',
    ARRAY['https://cdn.passiton.local/seed/bookshelf.webp'],
    'Evening porch pickup after 6pm',
    ST_SetSRID(ST_MakePoint(-73.9818, 40.6712), 4326)::geography,
    40.6712,
    -73.9818,
    '872a1072dffffff',
    'Park Slope, Brooklyn',
    ARRAY['wood', 'bookshelf', 'furniture']
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111102',
    'Cast Iron Skillet (12-inch)',
    'Well-seasoned 12-inch cast iron pan. Free to a good kitchen!',
    'kitchen',
    'like_new',
    'available',
    ARRAY['https://cdn.passiton.local/seed/skillet.webp'],
    'Lobby handoff on weekends',
    ST_SetSRID(ST_MakePoint(-122.4194, 37.7599), 4326)::geography,
    37.7599,
    -122.4194,
    '872830828ffffff',
    'Mission District, SF',
    ARRAY['cookware', 'cast-iron', 'kitchen']
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111103',
    'Children Picture Book Bundle (18 books)',
    'Gently read picture books for ages 3-6. All clean with intact pages.',
    'books',
    'good',
    'available',
    ARRAY['https://cdn.passiton.local/seed/books.webp'],
    'Flexible weekday pickup',
    ST_SetSRID(ST_MakePoint(-73.9242, 40.7644), 4326)::geography,
    40.7644,
    -73.9242,
    '872a100d2ffffff',
    'Astoria, Queens',
    ARRAY['books', 'kids', 'reading']
  )
ON CONFLICT (id) DO NOTHING;
