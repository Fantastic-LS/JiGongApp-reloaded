import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  scryptSync,
  timingSafeEqual
} from "node:crypto";

import { and, desc, eq, isNull } from "drizzle-orm";

import type { VerificationCodePurposeInput } from "@worklog/shared";

import {
  createApiDatabaseClientFromEnv,
  type ApiDatabaseClient
} from "../../db/client.js";
import {
  authLoginFailures,
  authSessions,
  smsVerificationCodes,
  users
} from "../../db/schema.js";

export type AuthUserRecord = {
  id: string;
  phone: string;
  passwordHash: string;
  passwordChangedAt: Date | null;
  sessionVersion: number;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthSessionRecord = {
  id: string;
  userId: string;
  tokenHash: string;
  sessionVersion: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type VerificationCodeRecord = {
  id: string;
  phone: string;
  purpose: VerificationCodePurposeInput;
  codeHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
};

export type PublicAuthUser = {
  id: string;
  phone: string;
  passwordChangedAt: string | null;
  sessionVersion: number;
};

export type SessionWithToken = {
  token: string;
  session: AuthSessionRecord;
};

export type LoginFailureRecord = {
  count: number;
  firstFailedAt: Date;
};

export type AuthRepository = {
  createVerificationCode(
    phone: string,
    purpose: VerificationCodePurposeInput,
    now?: Date
  ): Promise<{ code: string; record: VerificationCodeRecord }>;
  getLastCodeSentAt(
    phone: string,
    purpose: VerificationCodePurposeInput
  ): Promise<Date | null>;
  consumeVerificationCode(
    phone: string,
    purpose: VerificationCodePurposeInput,
    code: string,
    now?: Date
  ): Promise<boolean>;
  createUser(phone: string, password: string, now?: Date): Promise<AuthUserRecord>;
  findUserByPhone(phone: string): Promise<AuthUserRecord | null>;
  findUserById(userId: string): Promise<AuthUserRecord | null>;
  verifyPassword(user: AuthUserRecord, password: string): boolean;
  updatePassword(
    user: AuthUserRecord,
    password: string,
    now?: Date
  ): Promise<AuthUserRecord>;
  createSession(user: AuthUserRecord, now?: Date): Promise<SessionWithToken>;
  findValidSessionByToken(
    token: string,
    now?: Date
  ): Promise<AuthSessionRecord | null>;
  revokeSession(session: AuthSessionRecord, now?: Date): Promise<void>;
  revokeUserSessions(userId: string, now?: Date): Promise<void>;
  getLoginFailure(phone: string): Promise<LoginFailureRecord | null>;
  recordLoginFailure(phone: string, now?: Date): Promise<void>;
  clearLoginFailures(phone: string): Promise<void>;
  toPublicUser(user: AuthUserRecord): PublicAuthUser;
  resetForTests(): Promise<void>;
};

const passwordHashPrefix = "scrypt";

function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${passwordHashPrefix}:${salt}:${hash}`;
}

function verifyPassword(password: string, passwordHash: string): boolean {
  const [prefix, salt, expectedHash] = passwordHash.split(":");

  if (prefix !== passwordHashPrefix || !salt || !expectedHash) {
    return false;
  }

  const actual = Buffer.from(scryptSync(password, salt, 64).toString("hex"), "hex");
  const expected = Buffer.from(expectedHash, "hex");

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function createSixDigitCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function toPublicUser(user: AuthUserRecord): PublicAuthUser {
  return {
    id: user.id,
    phone: user.phone,
    passwordChangedAt: user.passwordChangedAt?.toISOString() ?? null,
    sessionVersion: user.sessionVersion
  };
}

function mapUser(row: typeof users.$inferSelect): AuthUserRecord {
  return {
    id: row.id,
    phone: row.phone,
    passwordHash: row.passwordHash,
    passwordChangedAt: row.passwordChangedAt,
    sessionVersion: row.sessionVersion,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function mapSession(row: typeof authSessions.$inferSelect): AuthSessionRecord {
  return {
    id: row.id,
    userId: row.userId,
    tokenHash: row.tokenHash,
    sessionVersion: row.sessionVersion,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function mapVerificationCode(
  row: typeof smsVerificationCodes.$inferSelect
): VerificationCodeRecord {
  return {
    id: row.id,
    phone: row.phone,
    purpose: row.purpose as VerificationCodePurposeInput,
    codeHash: row.codeHash,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt,
    createdAt: row.createdAt
  };
}

function requireReturnedRow<T>(row: T | undefined, operation: string): T {
  if (!row) {
    throw new Error(`${operation} did not return a row`);
  }

  return row;
}

export function createAuthRepository(): AuthRepository {
  const usersById = new Map<string, AuthUserRecord>();
  const userIdsByPhone = new Map<string, string>();
  const sessionsByTokenHash = new Map<string, AuthSessionRecord>();
  const verificationCodes: VerificationCodeRecord[] = [];
  const codeSendHistory = new Map<string, Date>();
  const loginFailures = new Map<string, LoginFailureRecord>();

  return {
    async createVerificationCode(
      phone: string,
      purpose: VerificationCodePurposeInput,
      now = new Date()
    ): Promise<{ code: string; record: VerificationCodeRecord }> {
      const code = createSixDigitCode();
      const record: VerificationCodeRecord = {
        id: randomUUID(),
        phone,
        purpose,
        codeHash: hashSecret(code),
        expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
        consumedAt: null,
        createdAt: now
      };

      verificationCodes.push(record);
      codeSendHistory.set(`${purpose}:${phone}`, now);

      return { code, record };
    },

    async getLastCodeSentAt(
      phone: string,
      purpose: VerificationCodePurposeInput
    ): Promise<Date | null> {
      return codeSendHistory.get(`${purpose}:${phone}`) ?? null;
    },

    async consumeVerificationCode(
      phone: string,
      purpose: VerificationCodePurposeInput,
      code: string,
      now = new Date()
    ): Promise<boolean> {
      const record = [...verificationCodes]
        .reverse()
        .find(
          (candidate) =>
            candidate.phone === phone &&
            candidate.purpose === purpose &&
            candidate.consumedAt === null
        );

      if (!record || record.expiresAt <= now || record.codeHash !== hashSecret(code)) {
        return false;
      }

      record.consumedAt = now;
      return true;
    },

    async createUser(
      phone: string,
      password: string,
      now = new Date()
    ): Promise<AuthUserRecord> {
      const user: AuthUserRecord = {
        id: randomUUID(),
        phone,
        passwordHash: hashPassword(password),
        passwordChangedAt: null,
        sessionVersion: 1,
        createdAt: now,
        updatedAt: now
      };

      usersById.set(user.id, user);
      userIdsByPhone.set(phone, user.id);
      return user;
    },

    async findUserByPhone(phone: string): Promise<AuthUserRecord | null> {
      const userId = userIdsByPhone.get(phone);
      return userId ? usersById.get(userId) ?? null : null;
    },

    async findUserById(userId: string): Promise<AuthUserRecord | null> {
      return usersById.get(userId) ?? null;
    },

    verifyPassword(user: AuthUserRecord, password: string): boolean {
      return verifyPassword(password, user.passwordHash);
    },

    async updatePassword(
      user: AuthUserRecord,
      password: string,
      now = new Date()
    ): Promise<AuthUserRecord> {
      user.passwordHash = hashPassword(password);
      user.passwordChangedAt = now;
      user.sessionVersion += 1;
      user.updatedAt = now;
      return user;
    },

    async createSession(
      user: AuthUserRecord,
      now = new Date()
    ): Promise<SessionWithToken> {
      const token = randomBytes(32).toString("base64url");
      const session: AuthSessionRecord = {
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashSecret(token),
        sessionVersion: user.sessionVersion,
        expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        revokedAt: null,
        createdAt: now,
        updatedAt: now
      };

      sessionsByTokenHash.set(session.tokenHash, session);
      return { token, session };
    },

    async findValidSessionByToken(
      token: string,
      now = new Date()
    ): Promise<AuthSessionRecord | null> {
      const session = sessionsByTokenHash.get(hashSecret(token));

      if (!session || session.revokedAt || session.expiresAt <= now) {
        return null;
      }

      const user = usersById.get(session.userId);

      if (!user || session.sessionVersion !== user.sessionVersion) {
        return null;
      }

      return session;
    },

    async revokeSession(session: AuthSessionRecord, now = new Date()): Promise<void> {
      session.revokedAt = now;
      session.updatedAt = now;
    },

    async revokeUserSessions(userId: string, now = new Date()): Promise<void> {
      for (const session of sessionsByTokenHash.values()) {
        if (session.userId === userId && !session.revokedAt) {
          session.revokedAt = now;
          session.updatedAt = now;
        }
      }
    },

    async getLoginFailure(phone: string): Promise<LoginFailureRecord | null> {
      return loginFailures.get(phone) ?? null;
    },

    async recordLoginFailure(phone: string, now = new Date()): Promise<void> {
      const existing = loginFailures.get(phone);

      if (!existing || now.getTime() - existing.firstFailedAt.getTime() > 5 * 60 * 1000) {
        loginFailures.set(phone, { count: 1, firstFailedAt: now });
        return;
      }

      existing.count += 1;
    },

    async clearLoginFailures(phone: string): Promise<void> {
      loginFailures.delete(phone);
    },

    toPublicUser,

    async resetForTests(): Promise<void> {
      usersById.clear();
      userIdsByPhone.clear();
      sessionsByTokenHash.clear();
      verificationCodes.splice(0);
      codeSendHistory.clear();
      loginFailures.clear();
    }
  };
}

export function createPostgresAuthRepository(
  client: ApiDatabaseClient = createApiDatabaseClientFromEnv()
): AuthRepository {
  const db = client.db;

  return {
    async createVerificationCode(
      phone: string,
      purpose: VerificationCodePurposeInput,
      now = new Date()
    ): Promise<{ code: string; record: VerificationCodeRecord }> {
      const code = createSixDigitCode();
      const [row] = await db
        .insert(smsVerificationCodes)
        .values({
          id: randomUUID(),
          phone,
          purpose,
          codeHash: hashSecret(code),
          expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
          consumedAt: null,
          requestIp: null,
          createdAt: now
        })
        .returning();

      return {
        code,
        record: mapVerificationCode(
          requireReturnedRow(row, "createVerificationCode")
        )
      };
    },

    async getLastCodeSentAt(
      phone: string,
      purpose: VerificationCodePurposeInput
    ): Promise<Date | null> {
      const [row] = await db
        .select()
        .from(smsVerificationCodes)
        .where(
          and(
            eq(smsVerificationCodes.phone, phone),
            eq(smsVerificationCodes.purpose, purpose)
          )
        )
        .orderBy(desc(smsVerificationCodes.createdAt))
        .limit(1);

      return row?.createdAt ?? null;
    },

    async consumeVerificationCode(
      phone: string,
      purpose: VerificationCodePurposeInput,
      code: string,
      now = new Date()
    ): Promise<boolean> {
      const [row] = await db
        .select()
        .from(smsVerificationCodes)
        .where(
          and(
            eq(smsVerificationCodes.phone, phone),
            eq(smsVerificationCodes.purpose, purpose),
            isNull(smsVerificationCodes.consumedAt)
          )
        )
        .orderBy(desc(smsVerificationCodes.createdAt))
        .limit(1);

      if (!row || row.expiresAt <= now || row.codeHash !== hashSecret(code)) {
        return false;
      }

      const [consumed] = await db
        .update(smsVerificationCodes)
        .set({ consumedAt: now })
        .where(
          and(
            eq(smsVerificationCodes.id, row.id),
            isNull(smsVerificationCodes.consumedAt)
          )
        )
        .returning({ id: smsVerificationCodes.id });

      return Boolean(consumed);
    },

    async createUser(
      phone: string,
      password: string,
      now = new Date()
    ): Promise<AuthUserRecord> {
      const [row] = await db
        .insert(users)
        .values({
          id: randomUUID(),
          phone,
          displayName: null,
          passwordHash: hashPassword(password),
          passwordChangedAt: null,
          sessionVersion: 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null
        })
        .returning();

      return mapUser(requireReturnedRow(row, "createUser"));
    },

    async findUserByPhone(phone: string): Promise<AuthUserRecord | null> {
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
        .limit(1);

      return row ? mapUser(row) : null;
    },

    async findUserById(userId: string): Promise<AuthUserRecord | null> {
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)))
        .limit(1);

      return row ? mapUser(row) : null;
    },

    verifyPassword(user: AuthUserRecord, password: string): boolean {
      return verifyPassword(password, user.passwordHash);
    },

    async updatePassword(
      user: AuthUserRecord,
      password: string,
      now = new Date()
    ): Promise<AuthUserRecord> {
      const [row] = await db
        .update(users)
        .set({
          passwordHash: hashPassword(password),
          passwordChangedAt: now,
          sessionVersion: user.sessionVersion + 1,
          updatedAt: now
        })
        .where(eq(users.id, user.id))
        .returning();

      return mapUser(requireReturnedRow(row, "updatePassword"));
    },

    async createSession(
      user: AuthUserRecord,
      now = new Date()
    ): Promise<SessionWithToken> {
      const token = randomBytes(32).toString("base64url");
      const [row] = await db
        .insert(authSessions)
        .values({
          id: randomUUID(),
          userId: user.id,
          tokenHash: hashSecret(token),
          sessionVersion: user.sessionVersion,
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          revokedAt: null,
          createdAt: now,
          updatedAt: now
        })
        .returning();

      return {
        token,
        session: mapSession(requireReturnedRow(row, "createSession"))
      };
    },

    async findValidSessionByToken(
      token: string,
      now = new Date()
    ): Promise<AuthSessionRecord | null> {
      const [sessionRow] = await db
        .select()
        .from(authSessions)
        .where(eq(authSessions.tokenHash, hashSecret(token)))
        .limit(1);

      if (!sessionRow || sessionRow.revokedAt || sessionRow.expiresAt <= now) {
        return null;
      }

      const [userRow] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, sessionRow.userId), isNull(users.deletedAt)))
        .limit(1);

      if (!userRow || sessionRow.sessionVersion !== userRow.sessionVersion) {
        return null;
      }

      return mapSession(sessionRow);
    },

    async revokeSession(session: AuthSessionRecord, now = new Date()): Promise<void> {
      await db
        .update(authSessions)
        .set({ revokedAt: now, updatedAt: now })
        .where(eq(authSessions.id, session.id));
    },

    async revokeUserSessions(userId: string, now = new Date()): Promise<void> {
      await db
        .update(authSessions)
        .set({ revokedAt: now, updatedAt: now })
        .where(and(eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
    },

    async getLoginFailure(phone: string): Promise<LoginFailureRecord | null> {
      const [row] = await db
        .select()
        .from(authLoginFailures)
        .where(eq(authLoginFailures.phone, phone))
        .limit(1);

      return row
        ? {
            count: row.count,
            firstFailedAt: row.firstFailedAt
          }
        : null;
    },

    async recordLoginFailure(phone: string, now = new Date()): Promise<void> {
      const existing = await this.getLoginFailure(phone);

      if (!existing || now.getTime() - existing.firstFailedAt.getTime() > 5 * 60 * 1000) {
        await db
          .insert(authLoginFailures)
          .values({
            phone,
            count: 1,
            firstFailedAt: now,
            updatedAt: now
          })
          .onConflictDoUpdate({
            target: authLoginFailures.phone,
            set: {
              count: 1,
              firstFailedAt: now,
              updatedAt: now
            }
          });
        return;
      }

      await db
        .update(authLoginFailures)
        .set({ count: existing.count + 1, updatedAt: now })
        .where(eq(authLoginFailures.phone, phone));
    },

    async clearLoginFailures(phone: string): Promise<void> {
      await db.delete(authLoginFailures).where(eq(authLoginFailures.phone, phone));
    },

    toPublicUser,

    async resetForTests(): Promise<void> {
      await db.delete(authLoginFailures);
      await db.delete(authSessions);
      await db.delete(smsVerificationCodes);
      await db.delete(users);
    }
  };
}

export function createDefaultAuthRepository(): AuthRepository {
  if (process.env.AUTH_REPOSITORY_MODE === "postgres") {
    return createPostgresAuthRepository();
  }

  return createAuthRepository();
}

export const authRepository = createDefaultAuthRepository();
