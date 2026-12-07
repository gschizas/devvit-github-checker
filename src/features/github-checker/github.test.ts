import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { test } from 'node:test';
import { createAppJwt, normalizePrivateKey } from './auth.js';
import { parseLastPage } from './github.js';

void test('reads the last page number from a Link header', () => {
  const link =
    '<https://api.github.com/repositories/1/commits?per_page=1&page=2>; rel="next", ' +
    '<https://api.github.com/repositories/1/commits?per_page=1&page=1234>; rel="last"';
  assert.equal(parseLastPage(link), 1234);
  assert.equal(parseLastPage(null), undefined);
  assert.equal(parseLastPage('<https://x/?page=2>; rel="next"'), undefined);
});

void test('creates a verifiable RS256 app JWT from an escaped PEM', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const escaped = privateKey.replaceAll('\n', '\\n');
  assert.equal(normalizePrivateKey(escaped), privateKey);
  assert.equal(
    normalizePrivateKey(Buffer.from(privateKey).toString('base64')),
    privateKey
  );

  const jwt = createAppJwt('123', escaped, 1_000_000);
  const [header, payload, signature] = jwt.split('.');
  assert.ok(header && payload && signature);
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
    iss: string;
    iat: number;
    exp: number;
  };
  assert.deepEqual(claims, { iss: '123', iat: 999_940, exp: 1_000_540 });

  const verifier = createVerify('RSA-SHA256').update(`${header}.${payload}`);
  assert.equal(
    verifier.verify(publicKey, Buffer.from(signature, 'base64url')),
    true
  );
});
