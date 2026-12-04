const crypto = require('crypto');
const RegistrationChallenge = require('../models/RegistrationChallenge');

const CHALLENGE_TTL_SECONDS = 5 * 60;
const MAX_CHALLENGE_ATTEMPTS = 5;

class RegistrationChallengeError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'RegistrationChallengeError';
    this.statusCode = statusCode;
  }
}

const getCaptchaSecret = () => {
  const secret = process.env.CAPTCHA_HASH_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new RegistrationChallengeError('Registration verification is not configured on the server.', 503);
  }
  return secret;
};

const computeChallengeHash = (challengeId, code) => {
  return crypto
    .createHmac('sha256', getCaptchaSecret())
    .update(`reg:${challengeId}:${code}`)
    .digest('hex');
};

const renderCaptchaSvgDataUri = (code) => {
  const digits = String(code).split('');
  const palette = ['#F8FAFC', '#38BDF8', '#F8FAFC', '#F87171', '#F8FAFC', '#93C5FD'];
  const digitNodes = digits
    .map((digit, index) => {
      const x = 32 + index * 34 + (crypto.randomInt(0, 5) - 2);
      const y = 44 + (crypto.randomInt(0, 7) - 3);
      const rotate = crypto.randomInt(-10, 11);
      const fill = palette[index % palette.length];
      return `<text x="${x}" y="${y}" fill="${fill}" font-family="monospace" font-size="30" font-weight="800" transform="rotate(${rotate} ${x} ${y})">${digit}</text>`;
    })
    .join('');

  const lines = Array.from({ length: 4 }, () => {
    const x1 = crypto.randomInt(4, 40);
    const y1 = crypto.randomInt(10, 58);
    const x2 = crypto.randomInt(200, 246);
    const y2 = crypto.randomInt(10, 58);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(148,163,184,0.28)" stroke-width="1.5" />`;
  }).join('');

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="68" viewBox="0 0 250 68" role="img" aria-label="6-digit registration verification code">',
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0F172A"/><stop offset="100%" stop-color="#1E293B"/></linearGradient></defs>',
    '<rect width="250" height="68" rx="10" fill="url(#g)" stroke="#334155" stroke-width="1.5"/>',
    lines,
    digitNodes,
    '</svg>'
  ].join('');

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
};

const createChallenge = async (previousChallengeId = null) => {
  if (previousChallengeId && typeof previousChallengeId === 'string') {
    await RegistrationChallenge.updateOne(
      { challengeId: previousChallengeId.trim(), consumed: false },
      { $set: { consumed: true } }
    ).catch(() => {});
  }

  const challengeId = crypto.randomUUID();
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = computeChallengeHash(challengeId, code);
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1000);

  await RegistrationChallenge.create({
    challengeId,
    codeHash,
    attempts: 0,
    consumed: false,
    expiresAt
  });

  return {
    challengeId,
    svgDataUri: renderCaptchaSvgDataUri(code),
    expiresInSeconds: CHALLENGE_TTL_SECONDS
  };
};

const verifyAndConsumeChallenge = async ({ challengeId, code }) => {
  const cleanId = String(challengeId || '').trim();
  const cleanCode = String(code || '').trim();

  if (!cleanId || !/^\d{6}$/.test(cleanCode)) {
    return {
      valid: false,
      statusCode: 400,
      message: 'Please enter the exact 6-digit registration verification number.'
    };
  }

  const record = await RegistrationChallenge.findOne({ challengeId: cleanId });
  if (!record) {
    return {
      valid: false,
      statusCode: 400,
      message: 'Verification challenge not found or expired. Please refresh the code and try again.'
    };
  }

  if (record.consumed) {
    return {
      valid: false,
      statusCode: 400,
      message: 'This verification code has already been used. Please click Refresh Code for a new number.'
    };
  }

  if (record.expiresAt <= new Date()) {
    return {
      valid: false,
      statusCode: 400,
      message: 'This verification code has expired. Please click Refresh Code for a new number.'
    };
  }

  if (record.attempts >= MAX_CHALLENGE_ATTEMPTS) {
    return {
      valid: false,
      statusCode: 429,
      message: 'Too many incorrect verification attempts. Please click Refresh Code to get a new number.'
    };
  }

  const expectedHash = computeChallengeHash(cleanId, cleanCode);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const storedBuf = Buffer.from(record.codeHash, 'hex');

  const matches =
    expectedBuf.length === storedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, storedBuf);

  if (!matches) {
    record.attempts += 1;
    await record.save();
    const remaining = Math.max(0, MAX_CHALLENGE_ATTEMPTS - record.attempts);
    return {
      valid: false,
      statusCode: remaining === 0 ? 429 : 400,
      message: remaining === 0
        ? 'Maximum verification attempts exceeded. Please click Refresh Code for a new number.'
        : 'Verification number does not match. Please check and try again.'
    };
  }

  // Atomic consumption prevents concurrent reuse of the same challenge
  const consumedRecord = await RegistrationChallenge.findOneAndUpdate(
    { _id: record._id, consumed: false, expiresAt: { $gt: new Date() } },
    { $set: { consumed: true } },
    { new: true }
  );

  if (!consumedRecord) {
    return {
      valid: false,
      statusCode: 400,
      message: 'This verification challenge was already used or expired. Please refresh the code.'
    };
  }

  return { valid: true };
};

module.exports = {
  RegistrationChallengeError,
  createChallenge,
  verifyAndConsumeChallenge,
  computeChallengeHash
};
