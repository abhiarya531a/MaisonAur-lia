/* Maison Aurélia — Supabase keys (anon key is public; RLS protects data).
 *
 * 1. Create a project at https://supabase.com
 * 2. SQL Editor → paste and run supabase/schema.sql
 * 3. Authentication → Providers → Email → turn OFF "Confirm email"
 * 4. Paste Project URL and anon public key below
 * 5. Sign up on the site with  admin@maisonaurelia.in  (any strong password)
 *    That email is promoted to admin by the database trigger.
 */
window.MAISON_CONFIG = {
  supabaseUrl: "https://igpjvyhzwlglunizlzgq.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlncGp2eWh6d2xnbHVuaXpsemdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5NDUzMzIsImV4cCI6MjEwOTUyMTMzMn0.0BuIRpV_XqZvpk893wl41pQpCMGcFjoU8bgtdirPBaE",
};
