const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL || "https://xzhpduhbcbujziblbyhu.supabase.co";
const supabaseKey =
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseKey) {
  throw new Error("Configure a server-side SUPABASE_SECRET_KEY before starting CleanDoc.");
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false
  }
});

module.exports = {
  supabase,
  createClient,
  supabaseUrl,
  supabaseKey,
  BUCKET_NAME: process.env.SUPABASE_BUCKET || "cleandoc-files"
};
