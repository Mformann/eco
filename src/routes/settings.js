import express from 'express';
import prisma from '../lib/prisma.js';
import logger from '../lib/logger.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import { validateGstin } from '../lib/gstin.js';
import { validateHsn, validateGstRate, INDIA_STATE_CODES } from '../lib/gst.js';
import { reloadDigestCron } from '../jobs/digestJob.js';

const router = express.Router();
const adminOnly = [requireAuth, requireRole('admin')];

// ─── Public settings (no auth) ───────────────────────────────────────────

// GET /api/settings/public
router.get('/public', async (_req, res) => {
  try {
    const s = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    if (!s) return res.json({});
    const {
      companyName, logo, heroImage, favicon,
      addressLine1, addressLine2, city, state, pincode,
      phone, email, website,
      tagline, description, aboutMission, aboutStats, teamMembers,
      businessHours, businessHoursSub, faqItems,
      socialFacebook, socialInstagram, socialLinkedin, socialTwitter,
      themePrimary, themeAccent, themePatternType,
      themeGradientFrom, themeGradientTo,
      themeAccentGradientFrom, themeAccentGradientTo,
      themeTextColor, themeHeadingColor, themeFontScale, themeFontFamily,
      heroBadge, heroTitle, heroSubtitle, heroMediaUrl, heroMediaType,
      heroButtonText, heroButtonLink, heroButton2Text, heroButton2Link,
      featureHighlights,
      ctaTitle, ctaSubtitle, ctaButtonText, ctaButtonLink,
      ctaButton2Text, ctaButton2Link,
      metaPixelId, googleTagManagerId, gaMeasurementId,
      googleAdsConversionId, googleAdsConversionLabel,
      tiktokPixelId, pinterestTagId, snapchatPixelId,
      linkedinInsightTagId, hotjarSiteId, analyticsEnabled,
    } = s;
    res.json({
      companyName, logo, heroImage, favicon,
      addressLine1, addressLine2, city, state, pincode,
      phone, email, website,
      tagline, description, aboutMission, aboutStats, teamMembers,
      businessHours, businessHoursSub, faqItems,
      socialFacebook, socialInstagram, socialLinkedin, socialTwitter,
      themePrimary, themeAccent, themePatternType,
      themeGradientFrom, themeGradientTo,
      themeAccentGradientFrom, themeAccentGradientTo,
      themeTextColor, themeHeadingColor, themeFontScale, themeFontFamily,
      heroBadge, heroTitle, heroSubtitle, heroMediaUrl, heroMediaType,
      heroButtonText, heroButtonLink, heroButton2Text, heroButton2Link,
      featureHighlights,
      ctaTitle, ctaSubtitle, ctaButtonText, ctaButtonLink,
      ctaButton2Text, ctaButton2Link,
      // Marketing (public so the frontend can inject pixels)
      metaPixelId, googleTagManagerId, gaMeasurementId,
      googleAdsConversionId, googleAdsConversionLabel,
      tiktokPixelId, pinterestTagId, snapchatPixelId,
      linkedinInsightTagId, hotjarSiteId, analyticsEnabled,
    });
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Store Settings ───────────────────────────────────────────────────────

// GET /api/settings/store
router.get('/store', adminOnly, async (_req, res) => {
  try {
    const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    res.json(settings || {});
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings/store
router.put('/store', adminOnly, async (req, res) => {
  try {
    const {
      companyName, logo, heroImage, favicon,
      gstin, sellerState, sellerStateCode,
      addressLine1, addressLine2, city, state, pincode,
      phone, email, website, bankName, bankAccount, bankIfsc,
      tagline, description, aboutMission, aboutStats, teamMembers,
      businessHours, businessHoursSub, businessHoursSchedule, businessTimezone,
      faqItems, botEnabled, botGreeting, botMenuOptions, supportEmail,
      socialFacebook, socialInstagram, socialLinkedin, socialTwitter,
      themePrimary, themeAccent, themePatternType,
      themeGradientFrom, themeGradientTo,
      themeAccentGradientFrom, themeAccentGradientTo, themePresets,
      themeTextColor, themeHeadingColor, themeFontScale, themeFontFamily,
      heroBadge, heroTitle, heroSubtitle, heroMediaUrl, heroMediaType,
      heroButtonText, heroButtonLink, heroButton2Text, heroButton2Link,
      featureHighlights,
      ctaTitle, ctaSubtitle, ctaButtonText, ctaButtonLink,
      ctaButton2Text, ctaButton2Link,
      metaPixelId, googleTagManagerId, gaMeasurementId,
      googleAdsConversionId, googleAdsConversionLabel,
      tiktokPixelId, pinterestTagId, snapchatPixelId,
      linkedinInsightTagId, hotjarSiteId, analyticsEnabled,
      loyaltyEnabled, loyaltyPointsPerRupee, loyaltyRedeemRate, loyaltyMinRedeem,
      digestEnabled, digestHourLocal, digestTimezone,
    } = req.body;

    // Marketing pixel ID format validation (empty allowed — inheritance disabled by blank)
    const PIXEL_VALIDATORS = {
      metaPixelId:          { re: /^\d{10,20}$/,                     hint: 'Meta Pixel ID must be 10–20 digits' },
      googleTagManagerId:   { re: /^GTM-[A-Z0-9]{4,10}$/,             hint: 'GTM ID format: GTM-XXXXXXX' },
      gaMeasurementId:      { re: /^G-[A-Z0-9]{4,20}$/,                hint: 'GA4 measurement ID format: G-XXXXXXX' },
      googleAdsConversionId:{ re: /^AW-\d{6,15}$/,                     hint: 'Google Ads ID format: AW-XXXXXXXXX' },
      tiktokPixelId:        { re: /^[A-Z0-9]{16,32}$/,                 hint: 'TikTok Pixel ID is 16–32 alphanumeric uppercase chars' },
      pinterestTagId:       { re: /^\d{10,20}$/,                       hint: 'Pinterest Tag ID must be 10–20 digits' },
      snapchatPixelId:      { re: /^[a-f0-9-]{20,40}$/i,               hint: 'Snapchat Pixel ID looks like a UUID' },
      linkedinInsightTagId: { re: /^\d{5,15}$/,                        hint: 'LinkedIn Insight Tag Partner ID must be 5–15 digits' },
      hotjarSiteId:         { re: /^\d{5,15}$/,                        hint: 'Hotjar Site ID must be 5–15 digits' },
    };
    const pixelValues = {
      metaPixelId, googleTagManagerId, gaMeasurementId,
      googleAdsConversionId, tiktokPixelId, pinterestTagId,
      snapchatPixelId, linkedinInsightTagId, hotjarSiteId,
    };
    for (const [key, val] of Object.entries(pixelValues)) {
      if (val != null && String(val).trim() !== '' && !PIXEL_VALIDATORS[key].re.test(String(val).trim())) {
        return res.status(400).json({ error: `Invalid ${key}: ${PIXEL_VALIDATORS[key].hint}` });
      }
    }

    if (loyaltyPointsPerRupee != null && (isNaN(Number(loyaltyPointsPerRupee)) || Number(loyaltyPointsPerRupee) < 0)) {
      return res.status(400).json({ error: 'loyaltyPointsPerRupee must be non-negative' });
    }
    if (loyaltyRedeemRate != null && (isNaN(Number(loyaltyRedeemRate)) || Number(loyaltyRedeemRate) <= 0)) {
      return res.status(400).json({ error: 'loyaltyRedeemRate must be greater than zero' });
    }
    if (loyaltyMinRedeem != null && (!Number.isInteger(Number(loyaltyMinRedeem)) || Number(loyaltyMinRedeem) < 1)) {
      return res.status(400).json({ error: 'loyaltyMinRedeem must be a positive integer' });
    }

    // B2B digest validation
    if (digestHourLocal !== undefined && digestHourLocal !== null) {
      const h = Number(digestHourLocal);
      if (!Number.isInteger(h) || h < 0 || h > 23) {
        return res.status(400).json({ error: 'digestHourLocal must be an integer between 0 and 23' });
      }
    }
    if (digestTimezone !== undefined && digestTimezone !== null && typeof digestTimezone !== 'string') {
      return res.status(400).json({ error: 'digestTimezone must be a string' });
    }
    if (digestTimezone !== undefined && digestTimezone !== null && digestTimezone.length > 64) {
      return res.status(400).json({ error: 'digestTimezone must not exceed 64 characters' });
    }

    // Normalize + validate GSTIN (uppercase + trim, 400 on invalid non-empty)
    let safeGstin;
    try {
      safeGstin = validateGstin(gstin);
    } catch (err) {
      if (err.statusCode === 400) return res.status(400).json({ error: err.message });
      throw err;
    }

    const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
    for (const c of [themePrimary, themeAccent, themeGradientFrom, themeGradientTo, themeAccentGradientFrom, themeAccentGradientTo, themeTextColor, themeHeadingColor]) {
      if (c && !HEX_RE.test(c)) {
        return res.status(400).json({ error: `Invalid hex color: ${c}` });
      }
    }

    if (themePatternType && !['solid', 'gradient'].includes(themePatternType)) {
      return res.status(400).json({ error: 'themePatternType must be "solid" or "gradient"' });
    }
    if (themeFontScale !== undefined && !['small', 'medium', 'large'].includes(themeFontScale)) {
      return res.status(400).json({ error: 'themeFontScale must be small, medium, or large' });
    }
    if (themeFontFamily !== undefined && !['Inter', 'Poppins', 'Roboto', 'Open Sans', 'Lato', 'System'].includes(themeFontFamily)) {
      return res.status(400).json({ error: 'themeFontFamily must be one of: Inter, Poppins, Roboto, Open Sans, Lato, System' });
    }

    // Validate JSON string fields before storing
    const jsonFields = { aboutStats, teamMembers, faqItems, featureHighlights, themePresets, businessHoursSchedule, botMenuOptions };
    for (const [field, value] of Object.entries(jsonFields)) {
      if (value != null && typeof value === 'string') {
        try { JSON.parse(value); } catch { return res.status(400).json({ error: `${field} must contain valid JSON` }); }
      }
    }

    // businessHoursSchedule shape validation (if provided as string)
    if (businessHoursSchedule && typeof businessHoursSchedule === 'string') {
      try {
        const sched = JSON.parse(businessHoursSchedule);
        if (!Array.isArray(sched)) throw new Error();
        const DAYS = new Set(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
        for (const row of sched) {
          if (!row || !DAYS.has(String(row.day || '').toLowerCase())) {
            return res.status(400).json({ error: 'businessHoursSchedule contains invalid day' });
          }
          if (row.closed) continue;
          if (row.open && !/^\d{1,2}:\d{2}$/.test(row.open))   return res.status(400).json({ error: 'businessHoursSchedule open time format must be HH:MM' });
          if (row.close && !/^\d{1,2}:\d{2}$/.test(row.close)) return res.status(400).json({ error: 'businessHoursSchedule close time format must be HH:MM' });
        }
      } catch (e) {
        if (e.message?.startsWith('businessHoursSchedule')) throw e;
        return res.status(400).json({ error: 'businessHoursSchedule must be valid JSON array' });
      }
    }

    // If sellerState is set but sellerStateCode is missing (or doesn't match),
    // derive the canonical 2-digit code from the state name.
    let effectiveStateCode = sellerStateCode;
    if (sellerState) {
      const canonical = INDIA_STATE_CODES[String(sellerState).trim().toLowerCase()];
      if (canonical && !effectiveStateCode) {
        effectiveStateCode = canonical;
      }
    }

    const marketingPayload = {
      metaPixelId: metaPixelId ?? '',
      googleTagManagerId: googleTagManagerId ?? '',
      gaMeasurementId: gaMeasurementId ?? '',
      googleAdsConversionId: googleAdsConversionId ?? '',
      googleAdsConversionLabel: googleAdsConversionLabel ?? '',
      tiktokPixelId: tiktokPixelId ?? '',
      pinterestTagId: pinterestTagId ?? '',
      snapchatPixelId: snapchatPixelId ?? '',
      linkedinInsightTagId: linkedinInsightTagId ?? '',
      hotjarSiteId: hotjarSiteId ?? '',
      analyticsEnabled: analyticsEnabled !== undefined ? Boolean(analyticsEnabled) : undefined,
    };

    const botPayload = {
      businessHoursSchedule: businessHoursSchedule ?? undefined,
      businessTimezone: businessTimezone ?? undefined,
      botEnabled: botEnabled !== undefined ? Boolean(botEnabled) : undefined,
      botGreeting: botGreeting ?? undefined,
      botMenuOptions: botMenuOptions ?? undefined,
      supportEmail: supportEmail ?? undefined,
    };

    const loyaltyPayload = {
      loyaltyEnabled:         loyaltyEnabled !== undefined ? Boolean(loyaltyEnabled) : undefined,
      loyaltyPointsPerRupee:  loyaltyPointsPerRupee != null ? Number(loyaltyPointsPerRupee) : undefined,
      loyaltyRedeemRate:      loyaltyRedeemRate != null ? Number(loyaltyRedeemRate) : undefined,
      loyaltyMinRedeem:       loyaltyMinRedeem != null ? Math.floor(Number(loyaltyMinRedeem)) : undefined,
    };

    const digestPayload = {
      digestEnabled:   digestEnabled !== undefined ? Boolean(digestEnabled) : undefined,
      digestHourLocal: digestHourLocal != null ? Number(digestHourLocal) : undefined,
      digestTimezone:  digestTimezone !== undefined ? (digestTimezone || 'Asia/Kolkata') : undefined,
    };
    const digestChanged =
      digestPayload.digestEnabled !== undefined ||
      digestPayload.digestHourLocal !== undefined ||
      digestPayload.digestTimezone !== undefined;

    const settings = await prisma.storeSettings.upsert({
      where: { id: 'default' },
      update: {
        companyName, logo, heroImage, favicon,
        gstin: safeGstin, sellerState, sellerStateCode: effectiveStateCode,
        addressLine1, addressLine2, city, state, pincode,
        phone, email, website, bankName, bankAccount, bankIfsc,
        tagline, description, aboutMission, aboutStats, teamMembers,
        businessHours, businessHoursSub, faqItems,
        socialFacebook, socialInstagram, socialLinkedin, socialTwitter,
        themePrimary, themeAccent, themePatternType,
        themeGradientFrom, themeGradientTo,
        themeAccentGradientFrom, themeAccentGradientTo, themePresets,
        themeTextColor, themeHeadingColor, themeFontScale, themeFontFamily,
        heroBadge, heroTitle, heroSubtitle, heroMediaUrl, heroMediaType,
        heroButtonText, heroButtonLink, heroButton2Text, heroButton2Link,
        featureHighlights,
        ctaTitle, ctaSubtitle, ctaButtonText, ctaButtonLink,
        ctaButton2Text, ctaButton2Link,
        ...marketingPayload,
        ...botPayload,
        ...loyaltyPayload,
        ...digestPayload,
      },
      create: {
        id: 'default',
        companyName: companyName || '',
        logo: logo || '', heroImage: heroImage || '', favicon: favicon || '',
        gstin: safeGstin,
        sellerState: sellerState || '', sellerStateCode: effectiveStateCode || '',
        addressLine1: addressLine1 || '', addressLine2: addressLine2 || '',
        city: city || '', state: state || '', pincode: pincode || '',
        phone: phone || '', email: email || '', website: website || '',
        bankName: bankName || '', bankAccount: bankAccount || '', bankIfsc: bankIfsc || '',
        tagline: tagline || '', description: description || '',
        aboutMission: aboutMission || '', aboutStats: aboutStats || '[]',
        teamMembers: teamMembers || '[]', businessHours: businessHours || '',
        businessHoursSub: businessHoursSub || '', faqItems: faqItems || '[]',
        socialFacebook: socialFacebook || '', socialInstagram: socialInstagram || '',
        socialLinkedin: socialLinkedin || '', socialTwitter: socialTwitter || '',
        themePrimary: themePrimary || '#1E3A8A', themeAccent: themeAccent || '#F97316',
        themePatternType: themePatternType || 'solid',
        themeGradientFrom: themeGradientFrom || '', themeGradientTo: themeGradientTo || '',
        themeAccentGradientFrom: themeAccentGradientFrom || '', themeAccentGradientTo: themeAccentGradientTo || '',
        themePresets: themePresets || '[]',
        themeTextColor: themeTextColor || '#111827', themeHeadingColor: themeHeadingColor || '#111827',
        themeFontScale: themeFontScale || 'medium', themeFontFamily: themeFontFamily || 'Inter',
        heroBadge: heroBadge || '', heroTitle: heroTitle || '',
        heroSubtitle: heroSubtitle || '', heroMediaUrl: heroMediaUrl || '',
        heroMediaType: heroMediaType || 'image',
        heroButtonText: heroButtonText || '', heroButtonLink: heroButtonLink || '',
        heroButton2Text: heroButton2Text || '', heroButton2Link: heroButton2Link || '',
        featureHighlights: featureHighlights || '[]',
        ctaTitle: ctaTitle || '', ctaSubtitle: ctaSubtitle || '',
        ctaButtonText: ctaButtonText || '', ctaButtonLink: ctaButtonLink || '',
        ctaButton2Text: ctaButton2Text || '', ctaButton2Link: ctaButton2Link || '',
        metaPixelId: marketingPayload.metaPixelId,
        googleTagManagerId: marketingPayload.googleTagManagerId,
        gaMeasurementId: marketingPayload.gaMeasurementId,
        googleAdsConversionId: marketingPayload.googleAdsConversionId,
        googleAdsConversionLabel: marketingPayload.googleAdsConversionLabel,
        tiktokPixelId: marketingPayload.tiktokPixelId,
        pinterestTagId: marketingPayload.pinterestTagId,
        snapchatPixelId: marketingPayload.snapchatPixelId,
        linkedinInsightTagId: marketingPayload.linkedinInsightTagId,
        hotjarSiteId: marketingPayload.hotjarSiteId,
        analyticsEnabled: Boolean(analyticsEnabled),
        businessHoursSchedule: businessHoursSchedule || '[]',
        businessTimezone: businessTimezone || 'Asia/Kolkata',
        botEnabled: botEnabled !== undefined ? Boolean(botEnabled) : true,
        botGreeting: botGreeting || 'Hi! How can we help today?',
        botMenuOptions: botMenuOptions || '[]',
        supportEmail: supportEmail || '',
        loyaltyEnabled:         loyaltyPayload.loyaltyEnabled ?? false,
        loyaltyPointsPerRupee:  loyaltyPayload.loyaltyPointsPerRupee ?? 1,
        loyaltyRedeemRate:      loyaltyPayload.loyaltyRedeemRate ?? 10,
        loyaltyMinRedeem:       loyaltyPayload.loyaltyMinRedeem ?? 100,
        digestEnabled:   digestPayload.digestEnabled ?? true,
        digestHourLocal: digestPayload.digestHourLocal ?? 9,
        digestTimezone:  digestPayload.digestTimezone ?? 'Asia/Kolkata',
      },
    });

    // Re-register the cron if digest settings were touched — best-effort, don't fail the save
    if (digestChanged) {
      reloadDigestCron().catch((err) => logger.error({ err }, '[Settings] Failed to reload digest cron'));
    }

    res.json(settings);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Tax Configs ──────────────────────────────────────────────────────────

// GET /api/settings/tax
router.get('/tax', adminOnly, async (_req, res) => {
  try {
    const configs = await prisma.taxConfig.findMany({ orderBy: { createdAt: 'asc' } });
    res.json(configs);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/tax
router.post('/tax', adminOnly, async (req, res) => {
  try {
    const { label, gstRate, hsnCode, isDefault } = req.body;
    if (!label) return res.status(400).json({ error: 'label is required' });

    let safeRate;
    let safeHsn;
    try {
      safeRate = validateGstRate(gstRate);
      safeHsn = validateHsn(hsnCode);
    } catch (e) {
      if (e.statusCode === 400) return res.status(400).json({ error: e.message });
      throw e;
    }

    // If setting as default, clear other defaults first — atomic transaction
    const config = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.taxConfig.updateMany({ data: { isDefault: false } });
      }
      return tx.taxConfig.create({
        data: { label, gstRate: safeRate, hsnCode: safeHsn, isDefault: Boolean(isDefault) },
      });
    });
    res.status(201).json(config);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings/tax/:id
router.put('/tax/:id', adminOnly, async (req, res) => {
  try {
    const { label, gstRate, hsnCode, isDefault } = req.body;

    let safeRate;
    let safeHsn;
    try {
      if (gstRate !== undefined) safeRate = validateGstRate(gstRate);
      if (hsnCode !== undefined) safeHsn = validateHsn(hsnCode);
    } catch (e) {
      if (e.statusCode === 400) return res.status(400).json({ error: e.message });
      throw e;
    }

    const config = await prisma.$transaction(async (tx) => {
      if (isDefault) {
        await tx.taxConfig.updateMany({ data: { isDefault: false } });
      }
      return tx.taxConfig.update({
        where: { id: req.params.id },
        data: {
          ...(label !== undefined && { label }),
          ...(gstRate !== undefined && { gstRate: safeRate }),
          ...(hsnCode !== undefined && { hsnCode: safeHsn }),
          ...(isDefault !== undefined && { isDefault: Boolean(isDefault) }),
        },
      });
    });
    res.json(config);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Tax config not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/settings/tax/:id
router.delete('/tax/:id', adminOnly, async (req, res) => {
  try {
    await prisma.taxConfig.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Tax config not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Shipping Configs ─────────────────────────────────────────────────────

// GET /api/settings/shipping
router.get('/shipping', adminOnly, async (_req, res) => {
  try {
    const configs = await prisma.shippingConfig.findMany({ orderBy: { createdAt: 'asc' } });
    res.json(configs);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/settings/shipping
router.post('/shipping', adminOnly, async (req, res) => {
  try {
    const { label, type, flatRate, perSlabRate, freeThreshold, isActive } = req.body;
    if (!label) return res.status(400).json({ error: 'label is required' });
    if (!['flat', 'weight'].includes(type)) {
      return res.status(400).json({ error: 'type must be "flat" or "weight"' });
    }
    if (Number(flatRate) < 0 || Number(perSlabRate) < 0 || Number(freeThreshold) < 0) {
      return res.status(400).json({ error: 'Shipping rates and thresholds must not be negative' });
    }

    const config = await prisma.shippingConfig.create({
      data: {
        label,
        type,
        flatRate: Number(flatRate) || 0,
        perSlabRate: Number(perSlabRate) || 0,
        freeThreshold: Number(freeThreshold) || 0,
        isActive: isActive !== false,
      },
    });
    res.status(201).json(config);
  } catch (err) {
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/settings/shipping/:id
router.put('/shipping/:id', adminOnly, async (req, res) => {
  try {
    const { label, type, flatRate, perSlabRate, freeThreshold, isActive } = req.body;
    if (type && !['flat', 'weight'].includes(type)) {
      return res.status(400).json({ error: 'type must be "flat" or "weight"' });
    }
    if ((flatRate !== undefined && Number(flatRate) < 0) ||
        (perSlabRate !== undefined && Number(perSlabRate) < 0) ||
        (freeThreshold !== undefined && Number(freeThreshold) < 0)) {
      return res.status(400).json({ error: 'Shipping rates and thresholds must not be negative' });
    }

    const config = await prisma.shippingConfig.update({
      where: { id: req.params.id },
      data: {
        ...(label !== undefined && { label }),
        ...(type !== undefined && { type }),
        ...(flatRate !== undefined && { flatRate: Number(flatRate) }),
        ...(perSlabRate !== undefined && { perSlabRate: Number(perSlabRate) }),
        ...(freeThreshold !== undefined && { freeThreshold: Number(freeThreshold) }),
        ...(isActive !== undefined && { isActive: Boolean(isActive) }),
      },
    });
    res.json(config);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Shipping config not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/settings/shipping/:id
router.delete('/shipping/:id', adminOnly, async (req, res) => {
  try {
    await prisma.shippingConfig.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Shipping config not found' });
    logger.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
