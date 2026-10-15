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
  const name = userName && userName !== "User" ? userName : "there";
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your CleanDoc Pro Lifetime Upgrade is Live!</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f7f9f7;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #172b26;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      width: 100%;
      table-layout: fixed;
      background-color: #f7f9f7;
      padding: 40px 0;
    }
    .container {
      max-width: 580px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #dbe5dc;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 20px rgba(18, 48, 38, 0.05);
    }
    .header {
      background: linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%);
      padding: 36px 32px 32px;
      text-align: center;
      color: #ffffff;
    }
    .badge {
      display: inline-block;
      background: rgba(255, 255, 255, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.3);
      padding: 4px 14px;
      border-radius: 50px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 12px;
    }
    .header h1 {
      margin: 0 0 8px;
      font-size: 26px;
      font-weight: 800;
      color: #ffffff;
    }
    .header p {
      margin: 0;
      font-size: 15px;
      color: #d8f3dc;
    }
    .body-content {
      padding: 32px;
      font-size: 15px;
      line-height: 1.65;
      color: #2d3748;
    }
    .greeting {
      font-size: 17px;
      font-weight: 700;
      color: #172b26;
      margin-bottom: 16px;
    }
    .features-card {
      background: #f0f7f3;
      border: 1px solid #c7e2d2;
      border-radius: 12px;
      padding: 20px 24px;
      margin: 24px 0;
    }
    .feature-item {
      display: flex;
      margin-bottom: 12px;
      font-size: 14px;
      color: #1b4332;
    }
    .feature-item:last-child {
      margin-bottom: 0;
    }
    .feature-icon {
      margin-right: 10px;
      font-weight: bold;
      color: #2d6a4f;
    }
    .btn-container {
      text-align: center;
      margin: 32px 0 24px;
    }
    .btn {
      display: inline-block;
      background: #2d6a4f;
      color: #ffffff !important;
      font-size: 15px;
      font-weight: 700;
      text-decoration: none;
      padding: 14px 32px;
      border-radius: 10px;
      box-shadow: 0 4px 12px rgba(45, 106, 79, 0.25);
    }
    .footer {
      background: #fafbfa;
      border-top: 1px solid #e5ede7;
      padding: 24px 32px;
      font-size: 12px;
      line-height: 1.6;
      color: #718096;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <span class="badge">🎁 Founder's Gift</span>
        <h1>CleanDoc Pro Lifetime</h1>
        <p>A special thank you for being an early CleanDoc user</p>
      </div>

      <div class="body-content">
        <div class="greeting">Hey ${name},</div>
        <p>As one of our first early supporters, we wanted to give you something special before our new subscription tier goes fully live.</p>
        <p><strong>Your account has been officially upgraded to CleanDoc Pro Lifetime at no cost — forever.</strong></p>

        <div class="features-card">
          <div class="feature-item">
            <span class="feature-icon">✓</span>
            <div><strong>50 Document Uploads:</strong> More than triple the free 15-doc capacity for all your practicals, notes & assignments.</div>
          </div>
          <div style="height: 10px;"></div>
          <div class="feature-item">
            <span class="feature-icon">✓</span>
            <div><strong>Zero Monthly Fees:</strong> Never pay ₹37/month or ₹370/year — your account remains unlocked forever.</div>
          </div>
          <div style="height: 10px;"></div>
          <div class="feature-item">
            <span class="feature-icon">✓</span>
            <div><strong>Global Auto-Sort:</strong> Drop assignments and practicals anywhere and CleanDoc organizes them by subject automatically.</div>
          </div>
          <div style="height: 10px;"></div>
          <div class="feature-item">
            <span class="feature-icon">✓</span>
            <div><strong>Ad-Free Experience:</strong> Clean, distraction-free document viewer and code extractor.</div>
          </div>
        </div>

        <p>No action or credit card is required on your part. Your status is already active on your dashboard.</p>

        <div class="btn-container">
          <a href="https://cleandoc.tech/dashboard" class="btn" target="_blank">Open Your CleanDoc Dashboard →</a>
        </div>

        <p style="margin-top: 28px; font-size: 14px; color: #4a5568;">
          Cheers,<br>
          <strong>Tanmay Bhadre</strong><br>
          Founder, CleanDoc
        </p>
      </div>

      <div class="footer">
        CleanDoc &bull; The smart document organizer for engineering & college students.<br>
        <a href="https://cleandoc.tech" style="color: #2d6a4f; text-decoration: none;">cleandoc.tech</a>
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
    const res = await ResendClient.emails.send({
      from: fromEmail,
      to,
      subject,
      html
    });
    return { provider: "resend", result: res };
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
        // Small delay to respect rate limits
        await new Promise(r => setTimeout(r, 200));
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
