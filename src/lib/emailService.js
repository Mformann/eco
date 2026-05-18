import transporter, { isMailerConfigured } from "./mailer.js";
import logger from "./logger.js";
import prisma from "./prisma.js";

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Public-facing base URL used for guest tracking links.
 * Prefers an explicit `PUBLIC_BASE_URL` (e.g. for split admin/storefront hosts),
 * falls back to `FRONTEND_URL`, then localhost dev. Trailing slashes stripped.
 */
function getPublicBaseUrl() {
  return (
    process.env.PUBLIC_BASE_URL ||
    process.env.FRONTEND_URL ||
    "http://localhost:5173"
  ).replace(/\/+$/, "");
}

/**
 * Build the "Track your order" snippets injected into guest order emails.
 * Returns empty strings when `order` is not a guest order with a token.
 */
function buildGuestTrackingBlocks(order) {
  const isGuestOrder = Boolean(order?.isGuest && order?.guestToken);
  if (!isGuestOrder) {
    return {
      isGuestOrder: false,
      trackingUrl: "",
      trackingHtmlBlock: "",
      trackingTextBlock: "",
    };
  }
  const trackingUrl = `${getPublicBaseUrl()}/order/track?token=${encodeURIComponent(order.guestToken)}`;
  const trackingHtmlBlock = `
  <div style="margin:24px 0;padding:16px;border:1px solid #e5e7eb;border-radius:8px;background:#f9fafb;">
    <p style="margin:0 0 8px;font-weight:600;">Track your order</p>
    <p style="margin:0 0 12px;font-size:14px;color:#374151;">Save this link — you can check your order status any time without signing in.</p>
    <a href="${trackingUrl}" style="color:#2563eb;text-decoration:underline;word-break:break-all;">${trackingUrl}</a>
  </div>`;
  const trackingTextBlock = `\n\nTrack your order (save this link):\n${trackingUrl}\n`;
  return {
    isGuestOrder: true,
    trackingUrl,
    trackingHtmlBlock,
    trackingTextBlock,
  };
}

// Cache store name to avoid a DB query on every email
let _cachedStoreName = null;
let _cacheExpiry = 0;

async function getStoreName() {
  if (_cachedStoreName && Date.now() < _cacheExpiry) return _cachedStoreName;
  try {
    const settings = await prisma.storeSettings.findUnique({
      where: { id: "default" },
      select: { companyName: true },
    });
    _cachedStoreName = settings?.companyName || "PackCatalog";
  } catch {
    _cachedStoreName = "PackCatalog";
  }
  _cacheExpiry = Date.now() + 5 * 60 * 1000; // cache 5 min
  return _cachedStoreName;
}

function getFrom(storeName) {
  return process.env.SMTP_FROM || `"${storeName}" <noreply@packcatalog.com>`;
}

/** Escape HTML special characters to prevent XSS in email templates */
function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendContactNotification({
  name,
  company,
  email,
  phone,
  message,
  productInterest,
}) {
  if (!isMailerConfigured) {
    logger.warn(
      "[Email] SMTP not configured — skipping sendContactNotification",
    );
    return;
  }
  const storeName = await getStoreName();

  const adminHtml = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">New Quote Request</h2>
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:8px;font-weight:bold;width:140px">Name</td><td style="padding:8px">${esc(name)}</td></tr>
        <tr style="background:#f9f9f9"><td style="padding:8px;font-weight:bold">Company</td><td style="padding:8px">${esc(company) || "—"}</td></tr>
        <tr><td style="padding:8px;font-weight:bold">Email</td><td style="padding:8px"><a href="mailto:${esc(email)}">${esc(email)}</a></td></tr>
        <tr style="background:#f9f9f9"><td style="padding:8px;font-weight:bold">Phone</td><td style="padding:8px">${esc(phone) || "—"}</td></tr>
        <tr><td style="padding:8px;font-weight:bold">Product Interest</td><td style="padding:8px">${esc(productInterest) || "—"}</td></tr>
        <tr style="background:#f9f9f9"><td style="padding:8px;font-weight:bold;vertical-align:top">Message</td><td style="padding:8px">${esc(message)}</td></tr>
      </table>
    </div>`;

  const adminText = `New Quote Request\n\nName: ${name}\nCompany: ${company || "—"}\nEmail: ${email}\nPhone: ${phone || "—"}\nProduct Interest: ${productInterest || "—"}\nMessage: ${message}`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to: process.env.NOTIFY_EMAIL || process.env.SMTP_USER,
    replyTo: email,
    subject: `New Quote Request from ${name}${company ? ` (${company})` : ""}`,
    text: adminText,
    html: adminHtml,
  });

  await sleep(1000); // respect Mailtrap sandbox rate limit (1 email/sec)

  const replyHtml = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">Thanks for reaching out, ${esc(name)}!</h2>
      <p>We've received your enquiry and will get back to you within 1–2 business days.</p>
      <h3 style="color:#444">Your message:</h3>
      <blockquote style="border-left:4px solid #ddd;padding-left:16px;color:#555">${esc(message)}</blockquote>
      <p style="color:#888;font-size:13px">— The ${storeName} Team</p>
    </div>`;

  const replyText = `Thanks for reaching out, ${name}!\n\nWe've received your enquiry and will get back to you within 1–2 business days.\n\nYour message:\n${message}\n\n— The ${storeName} Team`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to: email,
    subject: "We received your enquiry — ${storeName}",
    text: replyText,
    html: replyHtml,
  });
}

export async function sendVerificationEmail({ to, name, token }) {
  if (!isMailerConfigured) {
    logger.warn("[Email] SMTP not configured — skipping sendVerificationEmail");
    return;
  }
  const storeName = await getStoreName();

  const verifyUrl = `${FRONTEND_URL}/verify-email?token=${token}`;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">Verify your email address</h2>
      <p>Hi ${esc(name)}, please verify your email address to complete your ${storeName} account setup.</p>
      <p>Click the button below. This link expires in <strong>24 hours</strong>.</p>
      <a href="${verifyUrl}" style="display:inline-block;margin:16px 0;padding:12px 24px;background:#1E3A8A;color:#fff;text-decoration:none;border-radius:4px">Verify Email</a>
      <p style="color:#888;font-size:13px">If you didn't expect this email, you can safely ignore it.</p>
    </div>`;

  const text = `Hi ${name},\n\nVerify your ${storeName} email by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: "Verify your ${storeName} email address",
    text,
    html,
  });
}

export async function sendPasswordResetEmail({ to, name, resetToken }) {
  if (!isMailerConfigured) {
    logger.warn(
      "[Email] SMTP not configured — skipping sendPasswordResetEmail",
    );
    return;
  }
  const storeName = await getStoreName();

  const resetUrl = `${FRONTEND_URL}/reset-password?token=${resetToken}`;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">Reset your password</h2>
      <p>Hi ${esc(name)}, we received a request to reset your ${storeName} password.</p>
      <p>Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
      <a href="${resetUrl}" style="display:inline-block;margin:16px 0;padding:12px 24px;background:#1a1a1a;color:#fff;text-decoration:none;border-radius:4px">Reset Password</a>
      <p style="color:#888;font-size:13px">If you didn't request this, you can safely ignore this email.</p>
    </div>`;

  const text = `Hi ${name},\n\nReset your ${storeName} password by visiting:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email.`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: "Reset your ${storeName} password",
    text,
    html,
  });
}

export async function sendUserInviteEmail({
  to,
  name,
  temporaryPassword,
  verificationToken,
}) {
  if (!isMailerConfigured) {
    logger.warn("[Email] SMTP not configured — skipping sendUserInviteEmail");
    return;
  }
  const storeName = await getStoreName();

  const loginUrl = `${FRONTEND_URL}/admin/login`;
  const verifyUrl = verificationToken
    ? `${FRONTEND_URL}/verify-email?token=${verificationToken}`
    : null;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">You've been invited to ${storeName}</h2>
      <p>Hi ${esc(name)}, an admin has created an account for you on ${storeName}.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0">
        <tr><td style="padding:8px;font-weight:bold;width:160px">Login URL</td><td style="padding:8px"><a href="${loginUrl}">${loginUrl}</a></td></tr>
        <tr style="background:#f9f9f9"><td style="padding:8px;font-weight:bold">Email</td><td style="padding:8px">${to}</td></tr>
        <tr><td style="padding:8px;font-weight:bold">Temporary Password</td><td style="padding:8px;font-family:monospace;font-size:15px">${temporaryPassword}</td></tr>
      </table>
      ${verifyUrl ? `<p>Please also verify your email address:</p><a href="${verifyUrl}" style="display:inline-block;margin:8px 0 16px;padding:10px 20px;background:#1E3A8A;color:#fff;text-decoration:none;border-radius:4px">Verify Email</a>` : ""}
      <p style="color:#888;font-size:13px">Please change your password after your first login.</p>
    </div>`;

  const text = `Hi ${name},\n\nYou've been invited to ${storeName}.\n\nLogin: ${loginUrl}\nEmail: ${to}\nTemporary Password: ${temporaryPassword}\n${verifyUrl ? `\nVerify your email: ${verifyUrl}\n` : ""}\nPlease change your password after your first login.`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: "You have been invited to ${storeName}",
    text,
    html,
  });
}

export async function sendOrderStatusEmail({
  to,
  name,
  order,
  newStatus,
  note,
}) {
  if (!isMailerConfigured) {
    logger.warn("[Email] SMTP not configured — skipping sendOrderStatusEmail");
    return;
  }
  const storeName = await getStoreName();

  const orderUrl = `${FRONTEND_URL}/account/orders/${encodeURIComponent(order.id)}`;
  const safeNote = esc(note);

  const statusMessages = {
    processing: {
      subject: `Your ${storeName} Order #${order.id} is being processed`,
      heading: "Your order is being processed",
      body: "We have started processing your order and will update you once it ships.",
    },
    shipped: {
      subject: `Your ${storeName} Order #${order.id} has been shipped`,
      heading: "Your order has been shipped!",
      body: safeNote
        ? `Your order is on its way! Tracking details: ${safeNote}`
        : "Your order is on its way! You will receive it soon.",
    },
    delivered: {
      subject: `Your ${storeName} Order #${order.id} has been delivered`,
      heading: "Your order has been delivered",
      body: "Your order has been delivered. We hope you enjoy your purchase!",
    },
    cancelled: {
      subject: `Your ${storeName} Order #${order.id} has been cancelled`,
      heading: "Your order has been cancelled",
      body: safeNote
        ? `Your order has been cancelled. ${safeNote}`
        : "Your order has been cancelled. If you have questions, please contact us.",
    },
    refunded: {
      subject: `Your ${storeName} Order #${order.id} — Refund Initiated`,
      heading: "Your order has been cancelled and refunded",
      body: safeNote
        ? `A refund has been initiated for your order. ${safeNote}`
        : "A refund has been initiated for your order. It may take 5-7 business days to reflect in your account.",
    },
  };

  const config = statusMessages[newStatus];
  if (!config) return;

  const { isGuestOrder, trackingUrl, trackingHtmlBlock, trackingTextBlock } =
    buildGuestTrackingBlocks(order);

  // Auth users see the standard "View Order" CTA; guests get the tracking link block instead.
  const ctaHtml = isGuestOrder
    ? trackingHtmlBlock
    : `<p style="margin:16px 0">
        <a href="${orderUrl}" style="display:inline-block;padding:12px 24px;background:#1E3A8A;color:#fff;text-decoration:none;border-radius:4px">View Order</a>
      </p>`;

  const ctaText = isGuestOrder
    ? trackingTextBlock
    : `\n\nView your order: ${orderUrl}`;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">${config.heading}</h2>
      <p>Hi ${esc(name)},</p>
      <p>${config.body}</p>
      ${ctaHtml}
      <p style="color:#888;font-size:13px">Order #${order.id} | Total: INR ${order.amount.toLocaleString("en-IN")}</p>
      <p style="color:#888;font-size:13px">— The ${storeName} Team</p>
    </div>`;

  const text = `Hi ${name},\n\n${config.body}${ctaText}\n\nOrder #${order.id} | Total: INR ${order.amount}\n\n— The ${storeName} Team`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: config.subject,
    text,
    html,
  });
}

// ─── B2B emails ──────────────────────────────────────────────────────────────

/**
 * Daily digest of new products added since the user's last digest timestamp.
 * `products` is an array of { id, name, basePrice, unit, images, slug, createdAt }.
 */
export async function sendNewProductsDigestEmail({ to, name, products }) {
  if (!isMailerConfigured) {
    logger.warn(
      "[Email] SMTP not configured — skipping sendNewProductsDigestEmail",
    );
    return;
  }
  if (!Array.isArray(products) || products.length === 0) return;

  const storeName = await getStoreName();
  const pageUrl = `${FRONTEND_URL}/account/new-products`;
  const preferencesUrl = `${FRONTEND_URL}/account`;

  const rows = products
    .slice(0, 50)
    .map((p) => {
      let img = "";
      try {
        const parsed =
          typeof p.images === "string" ? JSON.parse(p.images) : p.images;
        img = Array.isArray(parsed) ? parsed[0] || "" : "";
      } catch {
        img = "";
      }
      const productUrl = `${FRONTEND_URL}/product/${encodeURIComponent(p.slug || p.id)}`;
      const priceLabel =
        typeof p.basePrice === "number"
          ? `INR ${p.basePrice.toLocaleString("en-IN")}`
          : "";
      return `
      <tr>
        <td style="padding:12px;border-bottom:1px solid #eee;width:96px;vertical-align:top">
          ${
            img
              ? `<img src="${esc(img)}" alt="${esc(p.name || "")}" width="80" style="display:block;border-radius:6px;object-fit:cover" />`
              : '<div style="width:80px;height:60px;background:#f3f4f6;border-radius:6px"></div>'
          }
        </td>
        <td style="padding:12px;border-bottom:1px solid #eee;vertical-align:top">
          <a href="${productUrl}" style="color:#1E3A8A;text-decoration:none;font-weight:600">${esc(p.name || "")}</a>
          <div style="color:#555;font-size:13px;margin-top:4px">${esc(priceLabel)}${p.unit ? ` / ${esc(p.unit)}` : ""}</div>
        </td>
      </tr>`;
    })
    .join("");

  const count = products.length;
  const subject = `${storeName}: ${count} new ${count === 1 ? "product" : "products"} available`;

  const html = `
    <div style="font-family:sans-serif;max-width:620px;margin:auto">
      <h2 style="color:#1a1a1a;margin-bottom:4px">${count} new ${count === 1 ? "product" : "products"} for you</h2>
      <p style="color:#555;margin-top:0">Hi ${esc(name)}, here's what's just landed in the ${storeName} catalog since your last digest.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0">${rows}</table>
      <p style="margin:16px 0">
        <a href="${pageUrl}" style="display:inline-block;padding:10px 20px;background:#1E3A8A;color:#fff;text-decoration:none;border-radius:6px;font-weight:600">View all new products</a>
      </p>
      <p style="color:#888;font-size:12px;border-top:1px solid #eee;padding-top:12px">
        You receive this email because your account is marked as a B2B partner at ${storeName}.
        Manage your preferences at <a href="${preferencesUrl}" style="color:#888">${preferencesUrl}</a>.
      </p>
    </div>`;

  const text =
    `Hi ${name},\n\n${count} new ${count === 1 ? "product is" : "products are"} available at ${storeName}:\n\n` +
    products
      .slice(0, 50)
      .map((p) => `- ${p.name}`)
      .join("\n") +
    `\n\nView all: ${pageUrl}\n\nManage your preferences: ${preferencesUrl}`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject,
    text,
    html,
  });
}

/**
 * Sent when an admin responds to a B2B enquiry (quote request or bulk order).
 */
export async function sendEnquiryResponseEmail({ to, name, enquiry }) {
  if (!isMailerConfigured) {
    logger.warn(
      "[Email] SMTP not configured — skipping sendEnquiryResponseEmail",
    );
    return;
  }
  const storeName = await getStoreName();
  const url = `${FRONTEND_URL}/account/enquiries/${encodeURIComponent(enquiry.id)}`;
  const typeLabel =
    enquiry.type === "bulk" ? "Bulk Order Enquiry" : "Quote Request";

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">Re: ${esc(enquiry.subject)}</h2>
      <p>Hi ${esc(name)}, we've responded to your ${typeLabel.toLowerCase()} (#${esc(enquiry.id)}).</p>
      <div style="background:#f9fafb;border:1px solid #eef2f7;border-radius:8px;padding:14px 16px;margin:16px 0;white-space:pre-wrap;color:#333">${esc(enquiry.adminResponse || "")}</div>
      <p style="margin:16px 0">
        <a href="${url}" style="display:inline-block;padding:10px 20px;background:#1E3A8A;color:#fff;text-decoration:none;border-radius:6px;font-weight:600">View enquiry</a>
      </p>
      <p style="color:#888;font-size:13px">— The ${storeName} Team</p>
    </div>`;

  const text = `Hi ${name},\n\nWe've responded to your ${typeLabel.toLowerCase()} (#${enquiry.id}):\n\n${enquiry.adminResponse || ""}\n\nView: ${url}\n\n— The ${storeName} Team`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: `Re: ${enquiry.subject}`,
    text,
    html,
  });
}

/**
 * Optional email fan-out when an admin publishes an announcement with sendEmail=true.
 */
export async function sendAnnouncementEmail({ to, name, announcement }) {
  if (!isMailerConfigured) {
    logger.warn("[Email] SMTP not configured — skipping sendAnnouncementEmail");
    return;
  }
  const storeName = await getStoreName();
  const url = `${FRONTEND_URL}/account/announcements`;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">${esc(announcement.title)}</h2>
      <p style="color:#555">Hi ${esc(name)},</p>
      <div style="color:#333;line-height:1.6">${esc(announcement.body || "").replace(/\n/g, "<br />")}</div>
      <p style="margin:16px 0">
        <a href="${url}" style="display:inline-block;padding:10px 20px;background:#1E3A8A;color:#fff;text-decoration:none;border-radius:6px;font-weight:600">Open inbox</a>
      </p>
      <p style="color:#888;font-size:13px">— The ${storeName} Team</p>
    </div>`;

  const text = `Hi ${name},\n\n${announcement.title}\n\n${announcement.body || ""}\n\nOpen inbox: ${url}\n\n— The ${storeName} Team`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: `[${storeName}] ${announcement.title}`,
    text,
    html,
  });
}

export async function sendOrderConfirmationEmail({ to, name, order }) {
  if (!isMailerConfigured) {
    logger.warn(
      "[Email] SMTP not configured — skipping sendOrderConfirmationEmail",
    );
    return;
  }
  const storeName = await getStoreName();

  const { trackingHtmlBlock, trackingTextBlock } =
    buildGuestTrackingBlocks(order);

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto">
      <h2 style="color:#1a1a1a">Order Confirmed — #${order.id}</h2>
      <p>Hi ${esc(name)}, thank you for your order. We'll be in touch shortly with further details.</p>
      ${trackingHtmlBlock}
      <p style="color:#888;font-size:13px">— The ${storeName} Team</p>
    </div>`;

  const text = `Hi ${name},\n\nYour order #${order.id} has been confirmed. We'll be in touch shortly.${trackingTextBlock}\n\n— The ${storeName} Team`;

  await transporter.sendMail({
    from: getFrom(storeName),
    to,
    subject: `Your ${storeName} Order #${order.id} is confirmed`,
    text,
    html,
  });
}
