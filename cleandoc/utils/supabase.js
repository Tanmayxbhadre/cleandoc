const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL || "https://xzhpduhbcbujziblbyhu.supabase.co";
const supabaseKey =
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh6aHBkdWhiY2J1anppYmxieWh1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NTMzNjQxMCwiZXhwIjoyMTAwOTEyNDEwfQ.akraROI9_WAZdXpfqauwImIZYkAB8Fq9D9aupegYXis";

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
