const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL || "https://xzhpduhbcbujziblbyhu.supabase.co";
const supabaseKey =
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "";

if (!supabaseKey) {
  console.warn("[CLEANDOC WARNING] SUPABASE_KEY environment variable is missing in .env!");
}

const supabase = createClient(supabaseUrl, supabaseKey);

module.exports = {
  supabase,
  BUCKET_NAME: process.env.SUPABASE_BUCKET || "cleandoc-files"
};
