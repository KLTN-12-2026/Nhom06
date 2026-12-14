import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuthenticatedRole, AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { writeAuditLog } from '../../common/utils/audit-log.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertNewPasswordDifferent,
  assertPasswordConfirmationMatch,
  BCRYPT_COST,
} from './domain/password-policy';
import {
  checkRefreshToken,
  generateRefreshToken,
  hashRefreshToken,
} from './domain/refresh-token';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

export interface AuthUserResponse {
  id: string;
  username: string;
  fullName: string;
  role: AuthenticatedRole | null;
  permissions: string[];
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUserResponse;
}

/** Kết quả nội bộ: refresh token chỉ đặt vào cookie httpOnly ở controller, không trả trong JSON. */
export interface AuthSession extends LoginResponse {
  refreshToken: string;
}

const INVALID_REFRESH_MESSAGE = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại';

const USER_WITH_ROLES_INCLUDE = {
  userRoles: {
    include: {
      role: {
        include: {
          rolePermissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.UserInclude;

type UserWithRoles = Prisma.UserGetPayload<{ include: typeof USER_WITH_ROLES_INCLUDE }>;

const INVALID_CREDENTIALS_MESSAGE = 'Tên đăng nhập hoặc mật khẩu không đúng';
const LOCKED_ACCOUNT_MESSAGE = 'Tài khoản đã bị khóa';
const MAX_LOGGED_USERNAME_LENGTH = 50;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  get refreshTokenTtlMs(): number {
    const days = Number(this.configService.get<number>('REFRESH_TOKEN_TTL_DAYS', 7)) || 7;
    return days * 24 * 60 * 60 * 1000;
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const username = dto.username.trim();
    const user = await this.prisma.user.findUnique({
      where: { username },
      include: USER_WITH_ROLES_INCLUDE,
    });

    if (!user) {
      // Tên đăng nhập không tồn tại: ghi nhật ký không gắn người thực hiện, vẫn trả lỗi chung
      await writeAuditLog(this.prisma, {
        eventType: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        newData: {
          username: username.slice(0, MAX_LOGGED_USERNAME_LENGTH),
          reason: 'unknown_username',
        },
      });
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      await writeAuditLog(this.prisma, {
        actorUserId: user.id,
        eventType: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        newData: {
          username: user.username,
          reason: 'wrong_password',
        },
      });
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    if (user.status !== 'active') {
      await writeAuditLog(this.prisma, {
        actorUserId: user.id,
        eventType: 'AUTH_LOGIN_LOCKED',
        entityType: 'user',
        entityId: user.id,
        newData: {
          username: user.username,
          status: user.status,
        },
      });
      throw new ForbiddenException(LOCKED_ACCOUNT_MESSAGE);
    }

    const refreshToken = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await writeAuditLog(tx, {
        actorUserId: user.id,
        eventType: 'AUTH_LOGIN_SUCCESS',
        entityType: 'user',
        entityId: user.id,
        newData: { username: user.username },
      });

      return this.createRefreshToken(tx, user.id, user.tokenVersion);
    });

    return { ...(await this.buildLoginResponse(user)), refreshToken };
  }

  /**
   * Làm mới phiên bằng refresh token trong cookie: kiểm tra, thu hồi token cũ, cấp access token
   * và refresh token mới (xoay vòng). Dùng lại token đã thu hồi (quá thời gian ân hạn) được coi là
   * token bị lộ: tăng token_version để thu hồi mọi phiên của tài khoản.
   */
  async refresh(rawToken: string | null): Promise<AuthSession> {
    if (!rawToken) {
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }
    const now = new Date();
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(rawToken) },
    });
    const user = row
      ? await this.prisma.user.findUnique({
          where: { id: row.userId },
          include: USER_WITH_ROLES_INCLUDE,
        })
      : null;
    const activeVersion = user && user.status === 'active' ? user.tokenVersion : null;
    const check = checkRefreshToken(row, activeVersion, now);

    if (!check.ok || !row || !user) {
      if (check.ok === false && check.reason === 'reused' && row) {
        await this.prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: row.userId },
            data: { tokenVersion: { increment: 1 } },
          });
          await tx.refreshToken.updateMany({
            where: { userId: row.userId, revokedAt: null },
            data: { revokedAt: now },
          });
          await writeAuditLog(tx, {
            actorUserId: row.userId,
            eventType: 'AUTH_REFRESH_REUSED',
            entityType: 'user',
            entityId: row.userId,
            newData: { reason: 'refresh_token_reused' },
          });
        });
      }
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }

    const refreshToken = await this.prisma.$transaction(async (tx) => {
      // Chỉ một yêu cầu thu hồi được token này; yêu cầu song song nhận 0 dòng và bị từ chối
      const revoked = await tx.refreshToken.updateMany({
        where: { id: row.id, revokedAt: null },
        data: { revokedAt: now },
      });
      if (revoked.count === 0) {
        throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
      }
      return this.createRefreshToken(tx, user.id, user.tokenVersion);
    });

    return { ...(await this.buildLoginResponse(user)), refreshToken };
  }

  private async createRefreshToken(
    tx: Prisma.TransactionClient,
    userId: string,
    tokenVersion: number,
  ): Promise<string> {
    const token = generateRefreshToken();
    await tx.refreshToken.create({
      data: {
        userId,
        tokenHash: hashRefreshToken(token),
        tokenVersion,
        expiresAt: new Date(Date.now() + this.refreshTokenTtlMs),
      },
    });
    return token;
  }

  private async buildLoginResponse(user: UserWithRoles): Promise<LoginResponse> {
    // Chỉ tính vai trò đang hoạt động, giống JwtStrategy.validate, để quyền trả về khớp quyền thực tế
    const activeUserRoles = user.userRoles.filter((ur) => ur.role.status === 'active');
    const primaryRole = activeUserRoles[0]?.role ?? null;
    const permissionSet = new Set<string>();
    for (const ur of activeUserRoles) {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.code);
      }
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      tv: user.tokenVersion,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: primaryRole ? { code: primaryRole.code, name: primaryRole.name } : null,
        permissions: Array.from(permissionSet),
      },
    };
  }

  async logout(userId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    assertPasswordConfirmationMatch(dto.newPassword, dto.confirmPassword);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        passwordHash: true,
        status: true,
      },
    });

    if (!user || user.status !== 'active') {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn');
    }

    // Kiểm tra mật khẩu hiện tại trước để tránh lộ thông tin hash khi kẻ tấn công dò mật khẩu mới
    const currentMatches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!currentMatches) {
      throw new BadRequestException({
        message: 'Mật khẩu hiện tại không đúng',
        errors: [
          {
            field: 'currentPassword',
            message: 'Mật khẩu hiện tại không đúng',
          },
        ],
      });
    }

    assertNewPasswordDifferent(dto.currentPassword, dto.newPassword);
    const sameAsCurrentHash = await bcrypt.compare(dto.newPassword, user.passwordHash);
    if (sameAsCurrentHash) {
      throw new BadRequestException({
        message: 'Mật khẩu mới không được trùng mật khẩu hiện tại',
        errors: [
          {
            field: 'newPassword',
            message: 'Mật khẩu mới không được trùng mật khẩu hiện tại',
          },
        ],
      });
    }

    // Băm mật khẩu ngoài transaction để không giữ kết nối DB trong lúc CPU xử lý bcrypt
    const nextPasswordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: nextPasswordHash,
          tokenVersion: { increment: 1 },
        },
      });

      await writeAuditLog(tx, {
        actorUserId: user.id,
        eventType: 'USER_PASSWORD_CHANGED',
        entityType: 'user',
        entityId: user.id,
        newData: {
          username: user.username,
          sessionsInvalidated: true,
        },
      });
    });
  }

  getProfile(user: AuthenticatedUser): AuthUserResponse {
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      permissions: user.permissions,
    };
  }
}
