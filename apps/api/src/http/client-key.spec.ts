import { clientKey } from './client-key.js';

describe('clientKey', () => {
  it('keeps IPv4 addresses whole, including IPv4-mapped IPv6', () => {
    expect(clientKey('203.0.113.7')).toBe('ip:203.0.113.7');
    expect(clientKey('::ffff:203.0.113.7')).toBe('ip:203.0.113.7');
    expect(clientKey('203.0.113.8')).not.toBe(clientKey('203.0.113.7'));
  });

  it('groups IPv6 addresses by their /64 prefix', () => {
    const key = clientKey('2001:db8:1:2:aaaa::1');
    expect(key).toBe('ip6:2001:db8:1:2::/64');
    expect(clientKey('2001:db8:1:2:bbbb:cccc:dddd:eeee')).toBe(key);
    expect(clientKey('2001:0DB8:0001:0002::1')).toBe(key);
    expect(clientKey('2001:db8:1:3::1')).not.toBe(key);
  });

  it('expands :: and drops the zone id', () => {
    expect(clientKey('2001:db8::1')).toBe('ip6:2001:db8:0:0::/64');
    expect(clientKey('::1')).toBe('ip6:0:0:0:0::/64');
    expect(clientKey('fe80::1%eth0')).toBe('ip6:fe80:0:0:0::/64');
    expect(clientKey('64:ff9b::192.0.2.1')).toBe('ip6:64:ff9b:0:0::/64');
  });

  it('has a key for a missing address', () => {
    expect(clientKey(undefined)).toBe('ip:unknown');
  });
});
