import { isIPv6 } from 'node:net';

const MAPPED_IPV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/**
 * Ключ лимитов по адресу клиента (DECISIONS §8): IPv4 — полный адрес, IPv6 — подсеть /64.
 * Провайдер выдаёт IPv6-клиенту целую /64, поэтому счётчик на полный адрес обходится сменой адреса.
 */
export function clientKey(ip: string | undefined): string {
  if (!ip) return 'ip:unknown';
  const mapped = MAPPED_IPV4.exec(ip);
  if (mapped) return `ip:${mapped[1]}`;
  if (!isIPv6(ip.split('%')[0])) return `ip:${ip}`;
  return `ip6:${hextets(ip).slice(0, 4).join(':')}::/64`;
}

/** Восемь групп IPv6 без ведущих нулей; встроенный IPv4 в конце считается за две группы. */
function hextets(ip: string): string[] {
  const [head, tail] = ip.split('%')[0].toLowerCase().split('::') as [string, string | undefined];
  const groups = (part: string | undefined) =>
    part ? part.split(':').flatMap((g) => (g.includes('.') ? ['0', '0'] : [g])) : [];
  const left = groups(head);
  const right = groups(tail);
  const zeros = tail === undefined ? [] : Array<string>(8 - left.length - right.length).fill('0');
  return [...left, ...zeros, ...right].map((g) => parseInt(g, 16).toString(16));
}
