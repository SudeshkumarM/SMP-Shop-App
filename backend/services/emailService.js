const nodemailer = require('nodemailer');

let transporter = null;

const getTransporter = () => {
  if (!transporter) {
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_PORT === '465',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });
    }
  }
  return transporter;
};

const sendEmail = async ({ to, subject, html, text }) => {
  const mailer = getTransporter();
  if (!mailer) {
    return { success: false, configured: false, simulated: true };
  }

  try {
    const info = await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'SMP Platform <noreply@smpshop.com>',
      to,
      subject,
      text: text || '',
      html
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('[EMAIL ERROR]', error.message);
    return { success: false, error: error.message };
  }
};

const sendAuthVerificationCode = async ({ to, code }) => {
  const mailer = getTransporter();
  if (!mailer) {
    throw new Error('Email provider is not configured.');
  }

  try {
    const info = await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'SMP Platform <noreply@smpshop.com>',
      to,
      subject: 'SMP verification code',
      text: `Your SMP verification code is ${code}. It expires in 5 minutes. If you did not request it, ignore this email.`,
      html: `<p>Your SMP verification code is <strong>${code}</strong>.</p><p>It expires in 5 minutes. If you did not request it, ignore this email.</p>`
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`[EmailService] Verification email delivery failed (${error.code || 'provider error'}).`);
    throw new Error('Email provider could not send the verification code.');
  }
};

const sendOrderConfirmation = async (order) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
      <h2 style="color: #2563eb; text-align: center;">SMP</h2>
      <h3>Order Confirmation - ${order.orderNumber}</h3>
      <p>Thank you for shopping with us, <strong>${order.customerDetails.name}</strong>!</p>
      <p>Your order has been placed and is currently being processed.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <thead>
          <tr style="background: #f7f7f7;">
            <th style="padding: 8px; text-align: left; border-bottom: 1px solid #ddd;">Item</th>
            <th style="padding: 8px; text-align: center; border-bottom: 1px solid #ddd;">Qty</th>
            <th style="padding: 8px; text-align: right; border-bottom: 1px solid #ddd;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${order.items.map(item => `
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #eee;">${item.productName} (${item.size || 'Standard'})</td>
              <td style="padding: 8px; text-align: center; border-bottom: 1px solid #eee;">${item.quantity}</td>
              <td style="padding: 8px; text-align: right; border-bottom: 1px solid #eee;">₹${item.totalAmount.toFixed(2)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div style="text-align: right; margin-top: 10px;">
        <p><strong>Subtotal:</strong> ₹${order.subtotal.toFixed(2)}</p>
        <p><strong>GST:</strong> ₹${order.totalGst.toFixed(2)}</p>
        <p style="font-size: 1.2rem; color: #2e7d32;"><strong>Grand Total: ₹${order.grandTotal.toFixed(2)}</strong></p>
      </div>
      <p style="margin-top: 20px; font-size: 0.9rem; color: #666;">Delivery Address: ${order.customerDetails.shippingAddress.street}, ${order.customerDetails.shippingAddress.city}, ${order.customerDetails.shippingAddress.state} - ${order.customerDetails.shippingAddress.pincode}</p>
      <p style="text-align: center; margin-top: 30px; font-size: 0.8rem; color: #999;">SMP Elite Fashions & Multi-Shop Platform</p>
    </div>
  `;

  if (order.customerDetails.email) {
    return await sendEmail({
      to: order.customerDetails.email,
      subject: `Order Confirmed: ${order.orderNumber} - SMP`,
      html
    });
  }
};

const sendLoginNotification = async ({ to, name, role, timestamp }) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
      <h2 style="color: #2563eb; text-align: center;">SMP Shop</h2>
      <h3>New Login to Your Account</h3>
      <p>Hello <strong>${name}</strong>,</p>
      <p>A successful login was detected on your SMP Shop account.</p>
      <p><strong>Account Type:</strong> ${role}</p>
      <p><strong>Login Time:</strong> ${new Date(timestamp).toLocaleString()}</p>
      <hr style="margin: 20px 0; border: none; border-top: 1px solid #e0e0e0;">
      <p style="color: #666;">If this was you, no action is required.</p>
      <p style="color: #dc2626;">If you do not recognize this activity, please secure your account immediately.</p>
      <p style="text-align: center; margin-top: 30px; font-size: 0.8rem; color: #999;">SMP Shop Team</p>
    </div>
  `;

  return await sendEmail({
    to,
    subject: 'New Login to Your SMP Shop Account',
    html
  });
};

const isEmailConfigured = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

const sendPasswordResetLink = async ({ to, name = 'Customer', resetUrl, expiresInMinutes = 15 }) => {
  const mailer = getTransporter();
  if (!mailer) {
    const error = new Error('Email service is not configured on the server.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #1E3A70; border-radius: 12px; background: #0F172A; color: #F8FAFC;">
      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="color: #38BDF8; margin: 0;">SMP Shop App</h2>
        <p style="color: #94A3B8; font-size: 13px; margin: 6px 0 0;">Password Recovery Verification</p>
      </div>
      <p style="font-size: 15px;">Hello <strong>${name}</strong>,</p>
      <p style="font-size: 14px; color: #CBD5E1; line-height: 1.6;">
        We received a request to reset the password for your SMP account. Click the button below to choose a new password.
      </p>
      <div style="text-align: center; margin: 28px 0;">
        <a href="${resetUrl}" style="display: inline-block; padding: 12px 28px; background: #2563EB; color: #FFFFFF; text-decoration: none; font-weight: 700; border-radius: 999px;">
          Reset Password
        </a>
      </div>
      <p style="font-size: 12px; color: #94A3B8; line-height: 1.5;">
        This secure link is valid for <strong>${expiresInMinutes} minutes</strong> and can only be used once. If the button does not work, copy and paste this link into your browser:
      </p>
      <p style="font-size: 12px; word-break: break-all; color: #38BDF8;">${resetUrl}</p>
      <hr style="border: none; border-top: 1px solid #334155; margin: 20px 0;" />
      <p style="font-size: 12px; color: #94A3B8; margin: 0;">
        If you did not request a password reset, you can safely ignore this email. Your existing password remains unchanged.
      </p>
    </div>
  `;

  const info = await mailer.sendMail({
    from: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'SMP Platform <noreply@smpshop.com>',
    to,
    subject: 'SMP Shop - Password Reset Verification Link',
    text: `Hello ${name}, reset your SMP password using this single-use link (expires in ${expiresInMinutes} minutes): ${resetUrl}`,
    html
  });

  return { success: true, messageId: info.messageId };
};

module.exports = {
  isEmailConfigured,
  sendEmail,
  sendAuthVerificationCode,
  sendPasswordResetLink,
  sendOrderConfirmation,
  sendLoginNotification
};
