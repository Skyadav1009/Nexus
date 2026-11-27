import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertSameTenant,
  generateApiKeyPair,
  hasRequiredScope,
  signWebhookPayload,
  validateWebhookUrl,
  verifyApiKeyHash,
  verifyWebhookSignature,
} from './security';

test('API key generation stores only hash and verifies accurately via timing-safe comparison', () => {
  const { rawKey, keyPrefix, hashedSecret } = generateApiKeyPair('production');
  assert.ok(rawKey.startsWith('nxs_live_'));
  assert.equal(keyPrefix, rawKey.slice(0, 16));
  assert.notEqual(hashedSecret, rawKey);
  assert.equal(verifyApiKeyHash(rawKey, hashedSecret), true);
  assert.equal(verifyApiKeyHash(`${rawKey}_tampered`, hashedSecret), false);

  const sandbox = generateApiKeyPair('sandbox');
  assert.ok(sandbox.rawKey.startsWith('nxs_test_'));
});

test('Scope enforcement blocks unauthorized API actions', () => {
  assert.equal(hasRequiredScope(['events:read'], 'events:read'), true);
  assert.equal(hasRequiredScope(['events:read'], 'analytics:read'), false);
  assert.equal(hasRequiredScope(['events:read', 'webhooks:write'], 'webhooks:write'), true);
});

test('Tenant isolation blocks cross-tenant organizer and API client reads/writes while permitting superadmin', () => {
  const deniedOrganizer = assertSameTenant({
    actorTenantId: 'tenant_nexus',
    resourceTenantId: 'tenant_aurora',
    actorRole: 'admin',
  });
  assert.equal(deniedOrganizer.allowed, false);

  const deniedApiClient = assertSameTenant({
    actorTenantId: 'tenant_nexus',
    resourceTenantId: 'tenant_aurora',
    actorRole: 'api_client',
  });
  assert.equal(deniedApiClient.allowed, false);

  const sameTenant = assertSameTenant({
    actorTenantId: 'tenant_aurora',
    resourceTenantId: 'tenant_aurora',
    actorRole: 'admin',
  });
  assert.equal(sameTenant.allowed, true);

  const superAdmin = assertSameTenant({
    actorTenantId: 'tenant_nexus',
    resourceTenantId: 'tenant_aurora',
    actorRole: 'superadmin',
  });
  assert.equal(superAdmin.allowed, true);
});

test('HMAC webhook signature verifies valid payloads and rejects tampered or replayed timestamps', () => {
  const secret = 'whsec_test_secret_12345';
  const payload = JSON.stringify({ type: 'registration.created', eventId: 'evt_01' });
  const nowSec = 1795700000;

  const signed = signWebhookPayload(payload, secret, nowSec);
  const valid = verifyWebhookSignature(payload, signed.header, secret, { nowSec: nowSec + 10 });
  assert.equal(valid.valid, true);

  const tampered = verifyWebhookSignature(`${payload} `, signed.header, secret, { nowSec: nowSec + 10 });
  assert.equal(tampered.valid, false);

  const replayed = verifyWebhookSignature(payload, signed.header, secret, { nowSec: nowSec + 600 });
  assert.equal(replayed.valid, false);
});

test('Webhook SSRF validator blocks loopback, metadata IP, and RFC1918 private addresses', () => {
  assert.equal(validateWebhookUrl('https://hooks.college.edu/nexus').valid, true);
  assert.equal(validateWebhookUrl('http://localhost:3000/hook').valid, false);
  assert.equal(validateWebhookUrl('http://127.0.0.1/hook').valid, false);
  assert.equal(validateWebhookUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateWebhookUrl('http://10.0.0.5/internal').valid, false);
  assert.equal(validateWebhookUrl('http://192.168.1.10/webhook').valid, false);
  assert.equal(validateWebhookUrl('javascript:alert(1)').valid, false);
});
