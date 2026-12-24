const PLACEHOLDER_SECRETS = new Set([
  'change-this-to-a-long-random-secret',
  'geoattend-dev-secret',
  'geoattend-local-development-secret-change-me'
]);

function validateJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (typeof secret !== 'string' || Buffer.byteLength(secret.trim(), 'utf8') < 32) {
    throw new Error('JWT_SECRET is required and must contain at least 32 bytes.');
  }

  const normalized = secret.trim();
  const placeholder = /^(?:<[^>]+>|change[-_ ]|your[-_ ]|replace[-_ ])/i.test(normalized);
  const lowEntropy = new Set(normalized).size < 12 || /^(.)(\1)+$/.test(normalized);
  if (PLACEHOLDER_SECRETS.has(normalized) || placeholder || lowEntropy) {
    throw new Error('JWT_SECRET must be replaced with a strong random value.');
  }

  return normalized;
}

module.exports = { validateJwtSecret };
