import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { LEGAL_DOCUMENTS, type RegisterInput } from '@marketplace/contracts';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { ENV, type Env } from '../../config/env.js';
import { DatabaseService, type Transaction } from '../../database/database.service.js';
import {
  authAccounts,
  platformAdmins,
  sessions,
  twoFactorCredentials,
  userConsents,
  users,
  verificationTokens,
} from '../../database/schema/index.js';
import { Mailer, type MailMessage } from '../mail/mailer.js';
import {
  backupCodes,
  decrypt,
  encrypt,
  hashToken,
  otpauthUri,
  randomToken,
  totpSecret,
  verifyTotp,
} from './auth-crypto.js';
import { authMail } from './auth-mail.js';
import { RateLimiter } from './rate-limiter.js';

const HOUR = 3_600_000;
const SESSION_TTL = 30 * 24 * HOUR;
/** Sesiones de plataforma más cortas (riesgo RS-07). */
const PLATFORM_SESSION_TTL = 12 * HOUR;
const EMAIL_TOKEN_TTL = 24 * HOUR;
const RESET_TOKEN_TTL = HOUR;
const MINUTES_15 = 15 * 60_000;

export interface RequestMeta {
  ip: string;
  userAgent?: string;
}

export interface AuthSession {
  sessionId: string;
  userId: string;
  email: string;
  platformAdmin: boolean;
  twoFactorEnabled: boolean;
  twoFactorVerified: boolean;
}

export type TwoFactorState = 'NOT_REQUIRED' | 'REQUIRED' | 'SETUP_REQUIRED';

const invalidCredentials = () => new UnauthorizedException('Correo o contraseña incorrectos.');
const invalidLink = () => new BadRequestException('El enlace no es válido o ya venció.');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly key: Buffer;
  /** Hash de referencia: iguala el tiempo de respuesta cuando la cuenta no existe. */
  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly db: DatabaseService,
    private readonly mailer: Mailer,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: Env,
  ) {
    this.key = Buffer.from(env.AUTH_ENCRYPTION_KEY, 'base64');
    this.dummyHash = hash(randomToken());
  }

  // --- Registro y verificación ---

  async register(input: RegisterInput, meta: RequestMeta): Promise<void> {
    this.limiter.consume([
      { key: `register:ip:${meta.ip}`, limit: 10, windowMs: HOUR },
      { key: `register:email:${input.email}`, limit: 3, windowMs: HOUR },
    ]);
    const passwordHash = await hash(input.password);
    const outcome = await this.db.asAuth(async (tx) => {
      // SQL explícito: app_auth solo puede insertar estas columnas, no las demás con DEFAULT.
      const inserted = await tx.execute<{ id: string }>(
        sql`insert into users (email) values (${input.email}) on conflict do nothing returning id`,
      );
      const created = inserted.rows[0];
      if (!created) return null;
      await tx.execute(
        sql`insert into user_profiles (user_id, full_name) values (${created.id}, ${input.fullName})`,
      );
      await tx.insert(authAccounts).values({
        userId: created.id,
        provider: 'PASSWORD',
        providerAccountId: created.id,
        passwordHash,
      });
      await tx.insert(userConsents).values(
        (['TERMS', 'PRIVACY'] as const).map((documentType) => ({
          userId: created.id,
          documentType,
          documentVersion: LEGAL_DOCUMENTS[documentType],
          action: 'ACCEPTED' as const,
          source: 'REGISTER',
        })),
      );
      return this.issueToken(tx, created.id, 'EMAIL_VERIFICATION', EMAIL_TOKEN_TTL);
    });
    // Mismo resultado para quien llama; el aviso llega solo al dueño del correo.
    await this.sendMail(
      outcome
        ? authMail.verifyEmail(input.email, this.env.WEB_ORIGIN, outcome)
        : authMail.accountExists(input.email, this.env.WEB_ORIGIN),
    );
  }

  async verifyEmail(token: string): Promise<void> {
    const ok = await this.db.asAuth(async (tx) => {
      const userId = await this.useToken(tx, token, 'EMAIL_VERIFICATION');
      if (!userId) return false;
      const result = await tx.execute(sql`select app.activate_user(${userId}) as activated`);
      return result.rows[0]?.activated === true;
    });
    if (!ok) throw invalidLink();
  }

  async resendVerification(email: string, meta: RequestMeta): Promise<void> {
    this.limiter.consume([
      { key: `resend:ip:${meta.ip}`, limit: 10, windowMs: HOUR },
      { key: `resend:email:${email}`, limit: 3, windowMs: HOUR },
    ]);
    const token = await this.db.asAuth(async (tx) => {
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), eq(users.status, 'PENDING_VERIFICATION')));
      return user ? this.issueToken(tx, user.id, 'EMAIL_VERIFICATION', EMAIL_TOKEN_TTL) : null;
    });
    if (token) await this.sendMail(authMail.verifyEmail(email, this.env.WEB_ORIGIN, token));
  }

  // --- Sesión ---

  async login(
    email: string,
    password: string,
    meta: RequestMeta,
  ): Promise<{ token: string; expiresAt: Date; twoFactor: TwoFactorState }> {
    this.limiter.consume([
      { key: `login:ip:${meta.ip}`, limit: 30, windowMs: MINUTES_15 },
      { key: `login:email:${email}`, limit: 10, windowMs: MINUTES_15 },
    ]);
    const [account] = await this.db.asAuth((tx) =>
      tx
        .select({
          userId: users.id,
          status: users.status,
          passwordHash: authAccounts.passwordHash,
          platformAdmin: sql<boolean>`${platformAdmins.userId} is not null`,
          twoFactorEnabled: sql<boolean>`${twoFactorCredentials.enabledAt} is not null`,
        })
        .from(users)
        .innerJoin(
          authAccounts,
          and(eq(authAccounts.userId, users.id), eq(authAccounts.provider, 'PASSWORD')),
        )
        .leftJoin(
          platformAdmins,
          and(eq(platformAdmins.userId, users.id), isNull(platformAdmins.revokedAt)),
        )
        .leftJoin(twoFactorCredentials, eq(twoFactorCredentials.userId, users.id))
        .where(eq(users.email, email)),
    );
    const valid = await verify(account?.passwordHash ?? (await this.dummyHash), password);
    if (!account || !valid) throw invalidCredentials();
    if (account.status === 'PENDING_VERIFICATION') {
      throw new ForbiddenException('Confirma tu correo antes de iniciar sesión.');
    }
    if (account.status !== 'ACTIVE') throw invalidCredentials();

    const token = randomToken();
    const expiresAt = new Date(
      Date.now() + (account.platformAdmin ? PLATFORM_SESSION_TTL : SESSION_TTL),
    );
    await this.db.asAuth(async (tx) => {
      await tx.insert(sessions).values({
        userId: account.userId,
        tokenHash: hashToken(token),
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 300),
      });
      await tx.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, account.userId));
    });
    const twoFactor: TwoFactorState = !account.platformAdmin
      ? 'NOT_REQUIRED'
      : account.twoFactorEnabled
        ? 'REQUIRED'
        : 'SETUP_REQUIRED';
    return { token, expiresAt, twoFactor };
  }

  /** Sesión vigente de una cuenta activa, o null. */
  async resolveSession(token: string): Promise<AuthSession | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const [row] = await this.db.asAuth((tx) =>
      tx
        .select({
          sessionId: sessions.id,
          userId: users.id,
          email: users.email,
          platformAdmin: sql<boolean>`${platformAdmins.userId} is not null`,
          twoFactorEnabled: sql<boolean>`${twoFactorCredentials.enabledAt} is not null`,
          twoFactorVerified: sql<boolean>`${sessions.twoFactorVerifiedAt} is not null`,
        })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .leftJoin(
          platformAdmins,
          and(eq(platformAdmins.userId, users.id), isNull(platformAdmins.revokedAt)),
        )
        .leftJoin(twoFactorCredentials, eq(twoFactorCredentials.userId, users.id))
        .where(
          and(
            eq(sessions.tokenHash, hashToken(token)),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, sql`now()`),
            eq(users.status, 'ACTIVE'),
          ),
        ),
    );
    return row ?? null;
  }

  async logout(session: AuthSession): Promise<void> {
    await this.db.asAuth((tx) =>
      tx.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.sessionId)),
    );
  }

  /** Cierra la sesión en los demás dispositivos. Devuelve cuántas cerró. */
  async logoutOthers(session: AuthSession): Promise<number> {
    const closed = await this.db.asAuth((tx) =>
      tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(sessions.userId, session.userId),
            ne(sessions.id, session.sessionId),
            isNull(sessions.revokedAt),
          ),
        )
        .returning({ id: sessions.id }),
    );
    return closed.length;
  }

  // --- Recuperación de contraseña ---

  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    this.limiter.consume([
      { key: `forgot:ip:${meta.ip}`, limit: 10, windowMs: HOUR },
      { key: `forgot:email:${email}`, limit: 3, windowMs: HOUR },
    ]);
    const token = await this.db.asAuth(async (tx) => {
      const [user] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), eq(users.status, 'ACTIVE')));
      return user ? this.issueToken(tx, user.id, 'PASSWORD_RESET', RESET_TOKEN_TTL) : null;
    });
    if (token) await this.sendMail(authMail.resetPassword(email, this.env.WEB_ORIGIN, token));
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const passwordHash = await hash(password);
    const email = await this.db.asAuth(async (tx) => {
      const userId = await this.useToken(tx, token, 'PASSWORD_RESET');
      if (!userId) return null;
      const [user] = await tx
        .select({ email: users.email })
        .from(users)
        .where(and(eq(users.id, userId), eq(users.status, 'ACTIVE')));
      if (!user) return null;
      await tx
        .update(authAccounts)
        .set({ passwordHash })
        .where(and(eq(authAccounts.userId, userId), eq(authAccounts.provider, 'PASSWORD')));
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
      return user.email;
    });
    if (!email) throw invalidLink();
    await this.sendMail(authMail.passwordChanged(email));
  }

  // --- Segundo factor (solo administradores de plataforma) ---

  async setupTwoFactor(session: AuthSession): Promise<{ secret: string; uri: string }> {
    if (!session.platformAdmin) throw new ForbiddenException();
    if (session.twoFactorEnabled) throw new ConflictException('El segundo factor ya está activo.');
    const secret = totpSecret();
    const secretEncrypted = encrypt(secret, this.key);
    await this.db.asAuth((tx) =>
      tx
        .insert(twoFactorCredentials)
        .values({ userId: session.userId, secretEncrypted })
        .onConflictDoUpdate({
          target: twoFactorCredentials.userId,
          set: { secretEncrypted, lastUsedStep: null },
          setWhere: isNull(twoFactorCredentials.enabledAt),
        }),
    );
    return { secret, uri: otpauthUri(secret, session.email, 'Marketplace Neiva') };
  }

  async enableTwoFactor(session: AuthSession, code: string): Promise<{ backupCodes: string[] }> {
    if (!session.platformAdmin) throw new ForbiddenException();
    this.limiter.check(this.twoFactorRule(session));
    const codes = backupCodes();
    const ok = await this.db.asAuth(async (tx) => {
      const credential = await this.lockCredential(tx, session.userId);
      if (!credential || credential.enabledAt) return false;
      const step = verifyTotp(decrypt(credential.secretEncrypted, this.key), code, null);
      if (step === null) return false;
      await tx
        .update(twoFactorCredentials)
        .set({ enabledAt: new Date(), lastUsedStep: step, backupCodesHash: codes.map(hashToken) })
        .where(eq(twoFactorCredentials.userId, session.userId));
      await this.markVerified(tx, session);
      return true;
    });
    if (!ok) this.rejectCode(session);
    return { backupCodes: codes };
  }

  async verifyTwoFactor(
    session: AuthSession,
    input: { code: string } | { backupCode: string },
  ): Promise<void> {
    if (!session.platformAdmin || !session.twoFactorEnabled) throw new ForbiddenException();
    this.limiter.check(this.twoFactorRule(session));
    const ok = await this.db.asAuth(async (tx) => {
      const credential = await this.lockCredential(tx, session.userId);
      if (!credential?.enabledAt) return false;
      if ('code' in input) {
        const secret = decrypt(credential.secretEncrypted, this.key);
        const step = verifyTotp(secret, input.code, credential.lastUsedStep);
        if (step === null) return false;
        await tx
          .update(twoFactorCredentials)
          .set({ lastUsedStep: step })
          .where(eq(twoFactorCredentials.userId, session.userId));
      } else {
        const used = hashToken(input.backupCode);
        if (!credential.backupCodesHash.includes(used)) return false;
        await tx
          .update(twoFactorCredentials)
          .set({ backupCodesHash: credential.backupCodesHash.filter((value) => value !== used) })
          .where(eq(twoFactorCredentials.userId, session.userId));
      }
      await this.markVerified(tx, session);
      return true;
    });
    if (!ok) this.rejectCode(session);
  }

  // --- Auxiliares ---

  /** Cinco códigos fallidos cada 15 minutos por cuenta; los correctos no cuentan. */
  private twoFactorRule(session: AuthSession) {
    return [{ key: `2fa:${session.userId}`, limit: 5, windowMs: MINUTES_15 }];
  }

  private rejectCode(session: AuthSession): never {
    this.limiter.consume(this.twoFactorRule(session));
    throw new BadRequestException('El código no es válido.');
  }

  private async lockCredential(tx: Transaction, userId: string) {
    const [credential] = await tx
      .select()
      .from(twoFactorCredentials)
      .where(eq(twoFactorCredentials.userId, userId))
      .for('update');
    return credential;
  }

  /** Marca la sesión y la acorta a la duración de una sesión de plataforma. */
  private async markVerified(tx: Transaction, session: AuthSession): Promise<void> {
    await tx
      .update(sessions)
      .set({
        twoFactorVerifiedAt: new Date(),
        expiresAt: sql`least(${sessions.expiresAt}, now() + ${`${PLATFORM_SESSION_TTL / 1000} seconds`}::interval)`,
      })
      .where(eq(sessions.id, session.sessionId));
  }

  /** Crea un enlace de un solo uso e invalida los anteriores del mismo tipo. */
  private async issueToken(
    tx: Transaction,
    userId: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
    ttl: number,
  ): Promise<string> {
    await tx
      .update(verificationTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(verificationTokens.userId, userId),
          eq(verificationTokens.purpose, purpose),
          isNull(verificationTokens.usedAt),
        ),
      );
    const token = randomToken();
    await tx.insert(verificationTokens).values({
      userId,
      purpose,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + ttl),
    });
    return token;
  }

  /** Consume un enlace vigente. Devuelve el usuario o null. */
  private async useToken(
    tx: Transaction,
    token: string,
    purpose: 'EMAIL_VERIFICATION' | 'PASSWORD_RESET',
  ): Promise<string | null> {
    const [used] = await tx
      .update(verificationTokens)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(verificationTokens.tokenHash, hashToken(token)),
          eq(verificationTokens.purpose, purpose),
          isNull(verificationTokens.usedAt),
          gt(verificationTokens.expiresAt, sql`now()`),
        ),
      )
      .returning({ userId: verificationTokens.userId });
    return used?.userId ?? null;
  }

  private async sendMail(message: MailMessage): Promise<void> {
    try {
      await this.mailer.send(message);
    } catch (error) {
      // Sin destinatario en el registro. Quien no reciba el correo puede pedir otro.
      this.logger.error(`No se pudo enviar «${message.subject}»: ${(error as Error).message}`);
    }
  }
}
