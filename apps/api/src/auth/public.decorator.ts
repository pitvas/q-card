import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'q-card:isPublic';

/** Маршрут без токена устройства: здоровье API и создание пространства. Всё остальное — только с токеном. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
