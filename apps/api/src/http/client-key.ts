import { normalizeIp } from '@nestjs/throttler';

/**
 * Ключ лимитов по адресу клиента (DECISIONS §8): IPv4 — полный адрес, IPv6 — подсеть /64.
 * Провайдер выдаёт IPv6-клиенту целую /64, поэтому счётчик на полный адрес обходится сменой адреса.
 * Нормализацию (IPv4-mapped, сжатие `::`, зона, маска) делает сам throttler, чтобы не расходиться с ним.
 */
export function clientKey(ip: string | undefined): string {
  return ip ? `ip:${normalizeIp(ip, 64)}` : 'ip:unknown';
}
