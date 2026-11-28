import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { assertCan, assertCanActOnLevel, can, canActOnLevel } from '@/lib/rbac/guard';
import {
  ALL_PERMISSION_KEYS,
  PERMISSIONS,
  ROLE_PRESETS,
  SUPER_ADMIN_ROLE_KEY,
  isPermissionKey,
  resolvePresetPermissions,
  type PermissionKey,
} from '@/lib/rbac/permissions';

/** Permissions added after the first release, by the recommendation modules. */
const MODULE_PERMISSION_COUNT = 21;

const principal = (permissions: PermissionKey[], level = 50, roleKeys = ['teacher']) => ({
  permissions,
  roleKeys,
  level,
});

describe('permission catalogue', () => {
  it('keeps the 55 core permissions from CLAUDE.md section 6 plus the module permissions', () => {
    // 55 core keys shipped with the first release; later modules add their own.
    expect(ALL_PERMISSION_KEYS).toHaveLength(55 + MODULE_PERMISSION_COUNT);
  });

  it('uses resource.action keys', () => {
    for (const key of ALL_PERMISSION_KEYS) expect(key).toMatch(/^[a-z_]+\.[a-z_]+$/);
  });

  it('only grants real permissions in every built-in role', () => {
    for (const preset of ROLE_PRESETS) {
      for (const key of resolvePresetPermissions(preset)) expect(isPermissionKey(key)).toBe(true);
    }
  });

  it('keeps role editing away from everyone but Super Admin', () => {
    for (const preset of ROLE_PRESETS.filter((role) => role.key !== SUPER_ADMIN_ROLE_KEY)) {
      const granted = resolvePresetPermissions(preset);
      expect(granted).not.toContain('role.update');
      expect(granted).not.toContain('role.create');
    }
  });

  it('is enforced: every permission is checked somewhere on the server', () => {
    // A permission nobody checks is a false promise in the role editor.
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|tsx)$/.test(entry)) files.push(path);
      }
    };
    walk(join(process.cwd(), 'src', 'server'));
    walk(join(process.cwd(), 'src', 'app'));
    const source = files.map((file) => readFileSync(file, 'utf8')).join('\n');
    const unchecked = ALL_PERMISSION_KEYS.filter((key) => !source.includes(`'${key}'`));
    expect(unchecked).toEqual([]);
  });

  it('describes every permission for the role editor', () => {
    for (const key of ALL_PERMISSION_KEYS)
      expect(PERMISSIONS[key].description.length).toBeGreaterThan(10);
  });
});

describe('guards', () => {
  it('allows only what the principal holds', () => {
    const teacher = principal(['result.enter', 'student.read']);
    expect(can(teacher, 'result.enter')).toBe(true);
    expect(can(teacher, 'result.publish')).toBe(false);
  });

  it('lets Super Admin do everything', () => {
    const root = principal([], 0, [SUPER_ADMIN_ROLE_KEY]);
    expect(ALL_PERMISSION_KEYS.every((key) => can(root, key))).toBe(true);
  });

  it('throws a 403 listing nothing sensitive when a permission is missing', () => {
    expect(() => assertCan(principal(['news.read']), 'news.publish')).toThrowError(
      /does not have access/,
    );
  });

  it('blocks acting on accounts or roles that outrank you', () => {
    const officer = principal(['user.update'], 30, ['exams_officer']);
    expect(canActOnLevel(officer, 50)).toBe(true);
    expect(canActOnLevel(officer, 30)).toBe(true);
    expect(canActOnLevel(officer, 10)).toBe(false);
    expect(() => assertCanActOnLevel(officer, 0)).toThrowError(/outranks your own role/);
  });
});
