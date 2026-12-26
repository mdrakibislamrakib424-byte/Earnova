-- ═══════════════════════════════════════════════════════════
-- 12_levels_1050.sql  (update36) — সব গেমে ১০৫০ লেভেল
--   lineflow, arrow, tile, blocks, jigsaw — প্রতিটির সর্বোচ্চ লেভেল = 1050
-- • শুধু game_catalog-এর max_level বদলায়। কারো আগের অগ্রগতি/ব্যালেন্স অক্ষত
-- • আগে 09, 10, 11 চালানো থাকতে হবে। বারবার চালালেও নিরাপদ।
-- ═══════════════════════════════════════════════════════════
INSERT INTO public.game_catalog(game, max_level, active) VALUES
  ('lineflow',1050,true),('arrow',1050,true),('tile',1050,true),('blocks',1050,true),('jigsaw',1050,true)
ON CONFLICT (game) DO UPDATE SET max_level = EXCLUDED.max_level, active = true;

-- যাচাই: 5 দেখালে ঠিক আছে
SELECT count(*) AS games_ready FROM public.game_catalog
 WHERE game IN ('lineflow','arrow','tile','blocks','jigsaw') AND active AND max_level = 1050;
