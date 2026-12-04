ALTER TABLE "admin_announcements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feature_flags" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "admin_announcements" FROM anon, authenticated;
REVOKE ALL ON TABLE "feature_flags" FROM anon, authenticated;
