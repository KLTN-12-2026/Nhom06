import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { AuthService, AuthSession, AuthUserResponse, LoginResponse } from './auth.service';
import { readCookie, REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } from './domain/refresh-token';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  /** Cookie refresh token: httpOnly (JavaScript không đọc được), chỉ gửi kèm /api/auth. */
  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.configService.get<string>('COOKIE_SECURE', 'false') === 'true',
      path: REFRESH_COOKIE_PATH,
    };
  }

  /** Đặt refresh token vào cookie, chỉ trả access token và thông tin người dùng trong JSON. */
  private respondWithSession(res: Response, session: AuthSession): LoginResponse {
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, {
      ...this.cookieOptions(),
      maxAge: this.authService.refreshTokenTtlMs,
    });
    return { accessToken: session.accessToken, user: session.user };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập: trả access token (JWT ngắn hạn), đặt refresh token vào cookie httpOnly',
  })
  @ApiOkResponse({ description: 'Đăng nhập thành công' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    return this.respondWithSession(res, await this.authService.login(dto));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Làm mới access token bằng refresh token trong cookie (xoay vòng refresh token)',
  })
  @ApiOkResponse({ description: 'Cấp access token và refresh token mới' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    try {
      const session = await this.authService.refresh(readCookie(req.headers.cookie, REFRESH_COOKIE_NAME));
      return this.respondWithSession(res, session);
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đăng xuất: vô hiệu mọi access token và refresh token của tài khoản' })
  @ApiNoContentResponse({ description: 'Đăng xuất thành công' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.authService.logout(user.id);
    res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
  }

  @Post('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tự đổi mật khẩu cho chính tài khoản đang đăng nhập và vô hiệu token cũ' })
  @ApiNoContentResponse({ description: 'Đổi mật khẩu thành công' })
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    return this.authService.changePassword(user.id, dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy thông tin người dùng hiện tại, vai trò và danh sách quyền' })
  @ApiOkResponse({ description: 'Thông tin người dùng hiện tại' })
  me(@CurrentUser() user: AuthenticatedUser): AuthUserResponse {
    return this.authService.getProfile(user);
  }
}
