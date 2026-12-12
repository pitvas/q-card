import { clientKey } from './client-key.js';

describe('clientKey', () => {
  it('keeps IPv4 addresses whole, including every IPv4-mapped IPv6 form', () => {
    const key = clientKey('203.0.113.7');
    expect(clientKey('::ffff:203.0.113.7')).toBe(key);
    expect(clientKey('::ffff:cb00:7107')).toBe(key);
    expect(clientKey('0:0:0:0:0:ffff:203.0.113.7')).toBe(key);
    expect(clientKey('203.0.113.8')).not.toBe(key);
  });

  it('groups IPv6 addresses by their /64 prefix', () => {
    const key = clientKey('2001:db8:1:2:aaaa::1');
    expect(clientKey('2001:db8:1:2:bbbb:cccc:dddd:eeee')).toBe(key);
    expect(clientKey('2001:0DB8:0001:0002::1')).toBe(key);
    expect(clientKey('2001:db8:1:3::1')).not.toBe(key);
  });

  it('treats zone ids and :: spellings consistently', () => {
    expect(clientKey('fe80::1%eth0')).toBe(clientKey('fe80::2'));
    expect(clientKey('2001:db8::1')).toBe(clientKey('2001:db8:0:0:5::9'));
    expect(clientKey('2001:db8::1')).not.toBe(clientKey('2001:db9::1'));
  });

  it('has a key for a missing address', () => {
    expect(clientKey(undefined)).toBe('ip:unknown');
  });
});
