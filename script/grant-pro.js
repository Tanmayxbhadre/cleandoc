/**
 * CleanDoc Admin Tool: Grant Pro/Premium Plan to Existing User(s)
 * 
 * Usage:
 *   node script/grant-pro.js <email_or_user_id> [duration_in_months]
 *   node script/grant-pro.js --all [duration_in_months]
 * 
 * Examples:
 *   node script/grant-pro.js student@college.edu
 *   node script/grant-pro.js student@college.edu 12
 *   node script/grant-pro.js --all 6
 */

require("dotenv").config();
const { supabase } = require("../utils/supabase");
const { activateProSubscription } = require("../utils/subscription");
const { PLANS } = require("../utils/plans");

async function grantProToUser(identifier, months = 1) {
  if (!identifier) {
    console.error("❌ Please provide a user email, user ID, or --all");
    console.log("Usage: node script/grant-pro.js <email_or_user_id> [months]");
    process.exit(1);
  }

  const durationMonths = parseInt(months, 10) || 1;
  const now = new Date();
  const expiresAt = new Date();
  expiresAt.setMonth(now.getMonth() + durationMonths);

  if (identifier === "--all") {
    console.log(`\n⏳ Fetching all existing users to grant Pro (${durationMonths} month${durationMonths > 1 ? 's' : ''})...`);
    const { data: users, error } = await supabase.from("users").select("id, email, name");

    if (error || !users || users.length === 0) {
      console.error("❌ Failed to fetch users or no users found:", error?.message);
      process.exit(1);
    }

    console.log(`Found ${users.length} users. Upgrading to Pro...`);
    let count = 0;

    for (const u of users) {
      const { error: updateErr } = await supabase
        .from("users")
        .update({
          plan: "pro",
          subscription_status: "active",
          subscription_id: `admin_granted_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          subscription_start: now.toISOString(),
          subscription_end: expiresAt.toISOString(),
          document_limit: 50,
          updated_at: now.toISOString()
        })
        .eq("id", u.id);

      // Also insert into subscriptions table for history
      await supabase.from("subscriptions").insert({
        user_id: u.id,
        provider: "admin_grant",
        plan: "pro",
        status: "active",
        amount: 0,
        currency: "INR",
        billing_interval: `${durationMonths}_months`,
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        metadata: { grantedBy: "admin_cli", durationMonths }
      });

      if (!updateErr) {
        console.log(`  ✓ Upgraded: ${u.email || u.id} (${u.name || 'User'})`);
        count++;
      } else {
        console.error(`  ✗ Failed for ${u.email}:`, updateErr.message);
      }
    }

    console.log(`\n🎉 Successfully upgraded ${count} users to CleanDoc Pro (50 docs) until ${expiresAt.toLocaleDateString('en-IN')}!\n`);
    process.exit(0);
  }

  // Single user upgrade by email or ID
  const isEmail = identifier.includes("@");
  let query = supabase.from("users").select("id, email, name, plan");

  if (isEmail) {
    query = query.ilike("email", identifier.trim().toLowerCase());
  } else {
    query = query.eq("id", identifier.trim());
  }

  const { data: user, error } = await query.maybeSingle();

  if (error || !user) {
    console.error(`❌ User not found for '${identifier}'.`);
    process.exit(1);
  }

  console.log(`\nFound User: ${user.name || 'User'} (${user.email || user.id}) - Current Plan: ${user.plan || 'free'}`);
  console.log(`Upgrading to CleanDoc Pro for ${durationMonths} month(s) (Valid until: ${expiresAt.toLocaleDateString('en-IN')})...`);

  // Update user in database
  const { error: updateErr } = await supabase
    .from("users")
    .update({
      plan: "pro",
      subscription_status: "active",
      subscription_id: `admin_granted_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      subscription_start: now.toISOString(),
      subscription_end: expiresAt.toISOString(),
      document_limit: 50,
      updated_at: now.toISOString()
    })
    .eq("id", user.id);

  if (updateErr) {
    console.error("❌ Failed to update user table:", updateErr.message);
    process.exit(1);
  }

  // Insert subscription audit record
  await supabase.from("subscriptions").insert({
    user_id: user.id,
    provider: "admin_grant",
    plan: "pro",
    status: "active",
    amount: 0,
    currency: "INR",
    billing_interval: `${durationMonths}_months`,
    started_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
    metadata: { grantedBy: "admin_cli", durationMonths }
  });

  console.log(`\n🎉 Success! User ${user.email} is now CleanDoc Pro with 50 document uploads limit.\n`);
  process.exit(0);
}

const target = process.argv[2];
const months = process.argv[3];

grantProToUser(target, months);
