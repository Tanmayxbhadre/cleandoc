/**
 * CleanDoc Admin Tool: Promote ALL existing users to Lifetime Plan (50 Docs)
 * Usage: node script/promote-lifetime.js
 */

require("dotenv").config();
const { supabase } = require("../utils/supabase");

async function runLifetimePromotion() {
  console.log("\n🚀 Starting CleanDoc Lifetime Promotion for all existing users...");

  const now = new Date();
  const expiresAt = new Date();
  expiresAt.setFullYear(now.getFullYear() + 100); // 100 years perpetual

  // 1. Fetch all users from public.users table
  const { data: users, error: fetchErr } = await supabase
    .from("users")
    .select("id, email, name");

  if (fetchErr || !users) {
    console.error("❌ Failed to fetch users:", fetchErr?.message);
    process.exit(1);
  }

  console.log(`Found ${users.length} user(s) in database.\n`);

  let upgradedCount = 0;

  for (const user of users) {
    const subId = `lifetime_founder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    
    // 2. Update user row
    const { error: userErr } = await supabase
      .from("users")
      .update({
        plan: "pro_lifetime",
        subscription_status: "active",
        subscription_id: subId,
        subscription_start: now.toISOString(),
        subscription_end: expiresAt.toISOString(),
        document_limit: 50,
        updated_at: now.toISOString()
      })
      .eq("id", user.id);

    if (userErr) {
      console.error(`  ✗ Failed to update ${user.email || user.id}:`, userErr.message);
      continue;
    }

    // 3. Record subscription row for history
    await supabase.from("subscriptions").insert({
      user_id: user.id,
      provider: "founder_grant",
      plan: "pro_lifetime",
      status: "active",
      amount: 0,
      currency: "INR",
      billing_interval: "lifetime",
      started_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      metadata: { promotion: "all_existing_users_lifetime_grant" }
    });

    console.log(`  ✓ Upgraded: ${user.email || user.id} (${user.name || 'User'}) → Pro Lifetime (50 docs)`);
    upgradedCount++;
  }

  console.log(`\n🎉 Successfully promoted ${upgradedCount} user(s) to CleanDoc Pro Lifetime (50 docs limit)!\n`);
  process.exit(0);
}

runLifetimePromotion();
