import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, linkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export function loadFaucetWallet(sdk, directory) {
  const keyFile = join(directory, 'faucet.key');
  let secret;
  try {
    secret = readFileSync(keyFile, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const pair = sdk.Keypair.random();
    const temporary = join(directory, `.${randomBytes(12).toString('hex')}.key`);
    try {
      writeFileSync(temporary, pair.privateKey, { flag: 'wx', mode: 0o600 });
      try {
        linkSync(temporary, keyFile);
      } catch (linkError) {
        if (linkError.code !== 'EEXIST') throw linkError;
      } finally {
        unlinkSync(temporary);
      }
    } finally {
      pair.free();
    }
    secret = readFileSync(keyFile, 'utf8');
  }
  const key = new sdk.PrivateKey(secret);
  const address = key.toAddress('devnet');
  try {
    return { key, address: address.toString() };
  } finally {
    address.free();
  }
}
