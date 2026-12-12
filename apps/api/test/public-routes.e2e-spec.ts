import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { IS_PUBLIC } from '../src/auth/public.decorator.js';
import { createTestApp } from './create-test-app.js';

interface RouteInfo {
  key: string;
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  isPublic: boolean;
}

const METHOD_NAMES: Record<number, RouteInfo['method'] | undefined> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.PATCH]: 'patch',
  [RequestMethod.DELETE]: 'delete',
};

const join = (...parts: string[]) =>
  '/' +
  parts
    .map((part) => part.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');

describe('Public routes allowlist (e2e)', () => {
  let app: NestExpressApplication;
  let routes: RouteInfo[];

  beforeAll(async () => {
    app = await createTestApp();
    const reflector = app.get(Reflector, { strict: false });
    const scanner = new MetadataScanner();
    routes = [];
    for (const wrapper of new DiscoveryService(
      app.get(ModulesContainer, { strict: false }),
    ).getControllers()) {
      const instance = wrapper.instance as object | undefined;
      const type = wrapper.metatype;
      if (!instance || !type) continue;
      const controllerPath = String(Reflect.getMetadata(PATH_METADATA, type) ?? '');
      for (const name of scanner.getAllMethodNames(Object.getPrototypeOf(instance))) {
        const handler = (instance as Record<string, unknown>)[name] as object;
        const methodId = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
        if (methodId === undefined) continue;
        const method = METHOD_NAMES[methodId];
        if (!method) throw new Error(`Unsupported HTTP method on ${type.name}.${name}`);
        const path = join(
          'api',
          controllerPath,
          String(Reflect.getMetadata(PATH_METADATA, handler)),
        );
        routes.push({
          key: `${method.toUpperCase()} ${path}`,
          method,
          path,
          isPublic:
            reflector.getAllAndOverride<boolean>(IS_PUBLIC, [handler as never, type]) === true,
        });
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('exposes exactly the intended public routes', () => {
    const publicRoutes = routes
      .filter((route) => route.isPublic)
      .map((route) => route.key)
      .sort();
    expect(publicRoutes).toEqual(
      [
        'GET /api/health',
        'POST /api/workspaces',
        // Временный маршрут, удаляется в Task 10.
        'GET /api/debug/ip',
      ].sort(),
    );
  });

  it('answers 401 without a token on every non-public route', async () => {
    const protectedRoutes = routes.filter((route) => !route.isPublic);
    expect(protectedRoutes.length).toBeGreaterThan(0);
    for (const route of protectedRoutes) {
      const response = await request(app.getHttpServer())[route.method](route.path);
      expect(response.status, route.key).toBe(401);
    }
  });
});
