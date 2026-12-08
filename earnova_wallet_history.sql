-- ═══════════════════════════════════════════════════════════════════
-- Cash Dollar — ওয়ালেটে "আয় ও উইথড্র" তালিকা দেখানোর অনুমতি (update25)
-- Supabase → SQL Editor-এ একবার Run করো। আগের কিছু মুছবে না।
-- ═══════════════════════════════════════════════════════════════════
-- ধাপ ১: আগে দেখো postback_logs-এ RLS চালু আছে কিনা:
--   select relrowsecurity from pg_class where relname = 'postback_logs';
--   (true = চালু, false = বন্ধ)
--
-- ধাপ ২: নিচের অংশ Run করো (শুধু policy যোগ করে, RLS চালু/বন্ধ করে না):

DO $$
BEGIN
  IF to_regclass('public.postback_logs') IS NOT NULL THEN
    -- প্রতিটা ইউজার শুধু নিজের সারি পড়তে পারবে
    EXECUTE 'DROP POLICY IF EXISTS user_read_own_postbacks ON public.postback_logs';
    EXECUTE 'CREATE POLICY user_read_own_postbacks ON public.postback_logs
             FOR SELECT TO authenticated USING (uid = auth.uid())';

    -- অ্যাডমিন সব দেখতে/বদলাতে পারবে (is_admin_user() থাকলে)
    IF to_regprocedure('public.is_admin_user()') IS NOT NULL THEN
      EXECUTE 'DROP POLICY IF EXISTS admin_full_postback_logs ON public.postback_logs';
      EXECUTE 'CREATE POLICY admin_full_postback_logs ON public.postback_logs
               FOR ALL TO authenticated USING (public.is_admin_user()) WITH CHECK (public.is_admin_user())';
    END IF;
  END IF;
END $$;

-- ⚠️ ধাপ ১-এ false এলে (RLS বন্ধ), তখন যেকোনো ইউজার সবার postback দেখতে পারে।
-- কিন্তু RLS চালু করলে তোমার postback গ্রহণকারী (Cloudflare Worker ইত্যাদি) যদি anon key দিয়ে লেখে,
-- তা বন্ধ হয়ে যাবে। তাই চালু করার আগে আমাকে জানাও — আমি আগে দেখে নেব।
