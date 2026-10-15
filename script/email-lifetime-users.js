/**
 * CleanDoc Admin Tool: Email Lifetime Pro Users
 * 
 * Commands:
 *   node script/email-lifetime-users.js --list
 *     -> Lists all eligible Lifetime Pro users in your database.
 * 
 *   node script/email-lifetime-users.js --preview
 *     -> Previews the email text and saves a rendered HTML preview to email-preview.html.
 * 
 *   node script/email-lifetime-users.js --test your-email@example.com
 *     -> Sends a single test email to your personal inbox to inspect formatting.
 * 
 *   node script/email-lifetime-users.js --send
 *     -> Sends the celebration announcement email to all Lifetime Pro users.
 * 
 * Authentication:
 *   Uses either:
 *     1. RESEND_API_KEY in .env (recommended, built-in)
 *     2. SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS in .env)
 */

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { supabase } = require("../utils/supabase");

// Optional mailer integrations
let ResendClient = null;
try {
  const { Resend } = require("resend");
  if (process.env.RESEND_API_KEY) {
    ResendClient = new Resend(process.env.RESEND_API_KEY);
  }
} catch (e) {}

let nodemailer = null;
try {
  nodemailer = require("nodemailer");
} catch (e) {}

function getSmtpTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass && nodemailer) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
  }
  return null;
}

function generateEmailHtml(userName = "Student") {
  const firstName = userName && userName !== "User" ? userName.trim().split(" ")[0] : "Friend";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your CleanDoc Pro Lifetime Access is Active!</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f3f6f4;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #172b26;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      width: 100%;
      background-color: #f3f6f4;
      padding: 40px 16px;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #dce5df;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(18, 48, 38, 0.08);
    }
    .hero {
      background: linear-gradient(145deg, #0f2b22 0%, #1c483a 60%, #285d4b 100%);
      padding: 44px 32px 36px;
      text-align: center;
      color: #ffffff;
      position: relative;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      background: rgba(245, 197, 24, 0.15);
      border: 1px solid rgba(245, 197, 24, 0.4);
      color: #ffd166;
      padding: 6px 16px;
      border-radius: 50px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin-bottom: 16px;
    }
    .hero h1 {
      margin: 0 0 10px;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.25;
      color: #ffffff;
    }
    .hero p {
      margin: 0 auto;
      font-size: 15px;
      color: #cce7db;
      max-width: 440px;
      line-height: 1.5;
    }
    .value-banner {
      background: rgba(255, 255, 255, 0.08);
      border-top: 1px solid rgba(255, 255, 255, 0.12);
      padding: 12px 20px;
      margin-top: 24px;
      font-size: 12px;
      font-weight: 600;
      color: #d1fae5;
      display: flex;
      justify-content: center;
      gap: 16px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .content {
      padding: 36px 36px 28px;
      font-size: 15px;
      line-height: 1.65;
      color: #2d3748;
    }
    .greeting {
      font-size: 18px;
      font-weight: 700;
      color: #0f2b22;
      margin-bottom: 14px;
    }
    .lead-text {
      font-size: 15px;
      color: #3d4a46;
      margin-bottom: 22px;
    }
    .pro-box {
      background: #f4faf6;
      border: 1.5px solid #b7dfc8;
      border-radius: 16px;
      padding: 24px;
      margin: 28px 0;
    }
    .pro-box-title {
      font-size: 13px;
      font-weight: 800;
      color: #1c483a;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      margin-bottom: 18px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .perk-table {
      width: 100%;
      border-collapse: collapse;
    }
    .perk-row td {
      padding: 10px 0;
      vertical-align: top;
      border-bottom: 1px dashed #d7ece0;
    }
    .perk-row:last-child td {
      border-bottom: none;
      padding-bottom: 0;
    }
    .perk-icon {
      width: 28px;
      font-size: 18px;
      line-height: 1;
      padding-top: 2px;
    }
    .perk-title {
      font-size: 14px;
      font-weight: 700;
      color: #0f2b22;
      margin-bottom: 2px;
    }
    .perk-desc {
      font-size: 13px;
      color: #556761;
      line-height: 1.45;
    }
    .cta-container {
      text-align: center;
      margin: 34px 0 28px;
    }
    .cta-btn {
      display: inline-block;
      background: linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%);
      color: #ffffff !important;
      font-size: 16px;
      font-weight: 800;
      text-decoration: none;
      padding: 16px 36px;
      border-radius: 12px;
      box-shadow: 0 6px 20px rgba(27, 67, 50, 0.3);
      letter-spacing: 0.01em;
    }
    .note-card {
      background: #fafbfa;
      border-left: 3px solid #2d6a4f;
      padding: 14px 18px;
      border-radius: 0 10px 10px 0;
      font-size: 13px;
      color: #4a5568;
      margin-top: 24px;
      line-height: 1.5;
    }
    .founder-signoff {
      margin-top: 32px;
      padding-top: 20px;
      border-top: 1px solid #e7ede8;
    }
    .founder-name {
      font-weight: 800;
      color: #0f2b22;
      font-size: 15px;
    }
    .founder-title {
      font-size: 13px;
      color: #687973;
    }
    .footer {
      background: #0f231c;
      color: #8da49b;
      padding: 24px 32px;
      font-size: 12px;
      line-height: 1.6;
      text-align: center;
    }
    .footer a {
      color: #52b788;
      text-decoration: none;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      
      <!-- HERO HEADER -->
      <div class="hero">
        <div style="margin-bottom: 16px;">
          <img src="https://cleandoc.tech/apple-touch-icon.png" alt="CleanDoc" width="68" height="68" style="border-radius: 18px; border: 2.5px solid rgba(255, 255, 255, 0.4); box-shadow: 0 8px 24px rgba(0,0,0,0.35); display: inline-block;">
        </div>
        <span class="pill">🌟 Lifetime Founder VIP</span>
        <h1>You've Been Upgraded to CleanDoc Pro!</h1>
        <p>A personal gift from us before subscriptions go live.</p>
        <div class="value-banner">
          <span>₹555 Value Granted Free</span> &bull; 
          <span>100% Forever Free</span> &bull; 
          <span>50 Documents</span>
        </div>
      </div>

      <!-- BODY -->
      <div class="content">
        <div class="greeting">Hey ${firstName}, 👋</div>
        <p class="lead-text">
          When I started building CleanDoc, my goal was simple: <strong>stop students from losing assignments, digging through cluttered WhatsApp groups, or scrambling for practical code before submissions.</strong>
        </p>
        <p class="lead-text">
          Because you joined CleanDoc early and trusted us from day one, you are part of our founding community. As our way of saying thank you, <strong>your account has been permanently upgraded to CleanDoc Pro Lifetime.</strong>
        </p>

        <!-- PERKS BREAKDOWN -->
        <div class="pro-box">
          <div class="pro-box-title">⚡ What's Unlocked On Your Account:</div>
          <table class="perk-table">
            <tr class="perk-row">
              <td class="perk-icon">📁</td>
              <td>
                <div class="perk-title">50 Document Capacity</div>
                <div class="perk-desc">More than triple the standard 15-file limit. Upload your full semester's worth of practicals, manuals, notes, and PDFs with plenty of room to spare.</div>
              </td>
            </tr>
            <tr class="perk-row">
              <td class="perk-icon">🤖</td>
              <td>
                <div class="perk-title">Zero-Click Intelligent Auto-Sort</div>
                <div class="perk-desc">Drop any file with practical or assignment names into the global dropzone. CleanDoc instantly matches and files it into the right subject section automatically.</div>
              </td>
            </tr>
            <tr class="perk-row">
              <td class="perk-icon">💻</td>
              <td>
                <div class="perk-title">Clean Code Extractor & Viewer</div>
                <div class="perk-desc">Open documents in our high-speed viewer with 1-click syntax-highlighted code extraction for C, C++, Java, Python, and web assignments.</div>
              </td>
            </tr>
            <tr class="perk-row">
              <td class="perk-icon">🛡️</td>
              <td>
                <div class="perk-title">100% Ad-Free Experience</div>
                <div class="perk-desc">Pure focus and zero distractions during late-night exam prep and assignment submissions.</div>
              </td>
            </tr>
            <tr class="perk-row">
              <td class="perk-icon">♾️</td>
              <td>
                <div class="perk-title">₹0 Renewal Forever</div>
                <div class="perk-desc">Never pay the ₹37/month or ₹370/year Pro subscription fee. Your status is perpetual and permanent.</div>
              </td>
            </tr>
          </table>
        </div>

        <p style="font-size: 14.5px; color: #2d3748; line-height: 1.6;">
          Your Pro status is <strong>already active right now</strong>. You don't need to enter payment details, redeem a promo code, or verify anything.
        </p>

        <!-- CTA BUTTON -->
        <div class="cta-container">
          <a href="https://cleandoc.tech/dashboard" class="cta-btn" target="_blank">
            Open CleanDoc Pro Dashboard &rarr;
          </a>
        </div>

        <div class="note-card">
          💡 <strong>Tip:</strong> If you ever have feature suggestions, run into an issue, or want to request support for a specific subject, simply hit <strong>Reply</strong> to this email — it lands directly in my personal inbox!
        </div>

        <!-- SIGNOFF -->
        <div class="founder-signoff">
          <p style="margin: 0 0 14px; font-size: 14px; color: #4a5568;">Proud to have you with us,</p>
          <table style="border-collapse: collapse;">
            <tr>
              <td style="padding-right: 14px; vertical-align: middle;">
                <img src="https://cleandoc.tech/apple-touch-icon.png" alt="Tanmay Bhadre - CleanDoc" width="46" height="46" style="border-radius: 12px; border: 1.5px solid #c7dcce; display: block; box-shadow: 0 3px 10px rgba(0,0,0,0.06);">
              </td>
              <td style="vertical-align: middle;">
                <div class="founder-name">Tanmay Bhadre</div>
                <div class="founder-title">Founder &amp; CEO, CleanDoc &bull; <a href="mailto:ceo@cleandoc.tech" style="color: #2d6a4f; text-decoration: none; font-weight: 600;">ceo@cleandoc.tech</a></div>
              </td>
            </tr>
          </table>
        </div>

      </div>

      <!-- FOOTER -->
      <div class="footer">
        CleanDoc &bull; Built for students, by students.<br>
        Organize practicals, assignments, and notes with zero friction.<br>
        <div style="margin-top: 10px;">
          <a href="https://cleandoc.tech">cleandoc.tech</a> &bull; 
          <a href="https://cleandoc.tech/dashboard">Dashboard</a> &bull; 
          <a href="https://cleandoc.tech/pricing">Pro Plans</a>
        </div>
      </div>

    </div>
  </div>
</body>
</html>`;
}

async function fetchEligibleUsers() {
  const { data: users, error } = await supabase
    .from("users")
    .select("id, email, name, plan, subscription_status")
    .eq("plan", "pro_lifetime");

  if (error) {
    throw new Error(`Failed to query users: ${error.message}`);
  }

  // Filter valid emails
  return (users || []).filter(u => u.email && u.email.includes("@"));
}

async function sendEmail({ to, subject, html }) {
  const fromEmail = process.env.FROM_EMAIL || "CleanDoc <team@cleandoc.tech>";

  // 1. Try Resend if configured
  if (ResendClient) {
    let attempts = 0;
    while (attempts < 3) {
      attempts++;
      const res = await ResendClient.emails.send({
        from: fromEmail,
        to,
        subject,
        html
      });
      if (res.error) {
        if (attempts < 3 && (res.error.statusCode === 429 || (res.error.message && res.error.message.toLowerCase().includes("rate")))) {
          await new Promise(r => setTimeout(r, 1200));
          continue;
        }
        throw new Error(res.error.message);
      }
      return { provider: "resend", result: res };
    }
  }

  // 2. Try SMTP / Nodemailer
  const smtp = getSmtpTransporter();
  if (smtp) {
    const res = await smtp.sendMail({
      from: fromEmail,
      to,
      subject,
      html
    });
    return { provider: "smtp", result: res };
  }

  throw new Error("No mail provider configured. Set RESEND_API_KEY or SMTP credentials in .env");
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] || "--help";

  console.log("\n=======================================================");
  console.log(" CleanDoc Lifetime Pro Email Campaign Tool");
  console.log("=======================================================\n");

  if (mode === "--help" || mode === "-h") {
    console.log("Available Commands:");
    console.log("  node script/email-lifetime-users.js --list");
    console.log("    -> View all users who have received the lifetime plan.\n");
    console.log("  node script/email-lifetime-users.js --preview");
    console.log("    -> Render HTML preview and write to email-preview.html.\n");
    console.log("  node script/email-lifetime-users.js --test <your-email@gmail.com>");
    console.log("    -> Send a test email to your own address.\n");
    console.log("  node script/email-lifetime-users.js --send");
    console.log("    -> Send the notification email to all Lifetime Pro users.\n");
    process.exit(0);
  }

  if (mode === "--preview") {
    const previewPath = path.join(__dirname, "..", "email-preview.html");
    const html = generateEmailHtml("Tanmay");
    fs.writeFileSync(previewPath, html, "utf-8");
    console.log(`✓ Email preview generated!`);
    console.log(`Saved to: ${previewPath}`);
    console.log(`You can open this file in any browser to inspect the visual design.\n`);
    process.exit(0);
  }

  if (mode === "--list") {
    try {
      const users = await fetchEligibleUsers();
      console.log(`Found ${users.length} Lifetime Pro user(s):\n`);
      users.forEach((u, idx) => {
        console.log(`  ${idx + 1}. ${u.name || "User"} <${u.email}> (${u.plan})`);
      });
      console.log(`\nExportable Comma-Separated List (BCC in Gmail/Mailchimp):`);
      console.log(users.map(u => u.email).join(", "));
      console.log("");
    } catch (err) {
      console.error("Error:", err.message);
    }
    process.exit(0);
  }

  if (mode === "--test") {
    const testEmail = args[1];
    if (!testEmail || !testEmail.includes("@")) {
      console.error("❌ Please provide a valid test email address:");
      console.log("Example: node script/email-lifetime-users.js --test yourname@gmail.com\n");
      process.exit(1);
    }

    console.log(`Sending test email to: ${testEmail}...`);
    try {
      await sendEmail({
        to: testEmail,
        subject: "🎁 Your CleanDoc Pro Lifetime Upgrade is Live!",
        html: generateEmailHtml("Tanmay (Test)")
      });
      console.log(`✓ Test email successfully sent to ${testEmail}! Check your inbox.\n`);
    } catch (err) {
      console.error("❌ Failed to send test email:", err.message);
      console.log("\nNote: Make sure your .env has either:");
      console.log("  RESEND_API_KEY=re_xxxx");
      console.log("OR");
      console.log("  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS\n");
    }
    process.exit(0);
  }

  if (mode === "--send") {
    const users = await fetchEligibleUsers();
    if (users.length === 0) {
      console.log("No Lifetime Pro users found in database.");
      process.exit(0);
    }

    console.log(`Found ${users.length} Lifetime Pro users to notify.`);
    console.log("Starting email broadcast...\n");

    let sent = 0;
    let failed = 0;

    for (const u of users) {
      try {
        await sendEmail({
          to: u.email,
          subject: "🎁 Your CleanDoc Pro Lifetime Upgrade is Live!",
          html: generateEmailHtml(u.name || "Student")
        });
        console.log(`  ✓ Sent to: ${u.email}`);
        sent++;
        // Pacing delay to respect Resend's 2 req/sec rate limit
        await new Promise(r => setTimeout(r, 600));
      } catch (err) {
        console.error(`  ✗ Failed for ${u.email}:`, err.message);
        failed++;
      }
    }

    console.log(`\nFinished: ${sent} sent, ${failed} failed.\n`);
    process.exit(0);
  }

  console.log(`Unknown command '${mode}'. Run with --help for options.`);
}

main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});
