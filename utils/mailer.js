const nodemailer = require("nodemailer");

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass) {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
  }

  return transporter;
}

async function sendPasswordResetEmail(email, resetUrl) {
  const activeTransporter = getTransporter();
  const fromEmail = process.env.FROM_EMAIL || process.env.SMTP_USER || "noreply@cleandoc.app";

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Inter', system-ui, -apple-system, sans-serif; background-color: #0a0c10; color: #e5e7eb; margin: 0; padding: 24px; }
        .container { max-width: 520px; margin: 0 auto; background: #111318; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 32px; }
        .logo { text-align: center; margin-bottom: 24px; font-size: 20px; font-weight: 700; color: #f3f4f6; }
        h1 { font-size: 20px; font-weight: 600; color: #f9fafb; margin-top: 0; margin-bottom: 12px; }
        p { font-size: 14px; line-height: 1.6; color: #9ca3af; margin-bottom: 24px; }
        .btn-wrapper { text-align: center; margin: 32px 0; }
        .btn { display: inline-block; background-color: #4f46e5; color: #ffffff !important; padding: 12px 24px; font-weight: 500; font-size: 15px; border-radius: 8px; text-decoration: none; }
        .footer { font-size: 12px; color: #6b7280; text-align: center; margin-top: 32px; border-top: 1px solid rgba(255, 255, 255, 0.06); padding-top: 16px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="logo">CleanDoc</div>
        <h1>Reset your password</h1>
        <p>We received a request to reset your CleanDoc account password. Click the button below to set a new password. This link is valid for 1 hour.</p>
        <div class="btn-wrapper">
          <a href="${resetUrl}" class="btn" target="_blank">Reset Password</a>
        </div>
        <p>If you did not request a password reset, you can safely ignore this email.</p>
        <div class="footer">
          CleanDoc — Keep practicals, assignments, and notes organized.
        </div>
      </div>
    </body>
    </html>
  `;

  if (!activeTransporter) {
    console.log("\n=======================================================");
    console.log("[CLEANDOC MAILER - DEV MODE]");
    console.log(`To: ${email}`);
    console.log(`Reset Link: ${resetUrl}`);
    console.log("Configure SMTP_HOST, SMTP_USER, SMTP_PASS in .env to send live emails.");
    console.log("=======================================================\n");
    return true;
  }

  try {
    await activeTransporter.sendMail({
      from: `"CleanDoc Support" <${fromEmail}>`,
      to: email,
      subject: "Reset your CleanDoc password",
      html: htmlContent
    });
    return true;
  } catch (error) {
    console.error("[CLEANDOC MAILER ERROR]", error);
    throw error;
  }
}

module.exports = {
  sendPasswordResetEmail
};
