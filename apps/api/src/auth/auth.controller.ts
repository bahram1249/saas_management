import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService, RequestMeta } from './auth.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateProfileDto,
  VerifyEmailDto,
} from './auth.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentAuth } from '../common/decorators/current.decorators';
import type { AuthContext } from './auth.types';
import { clientIp } from '../common/decorators/min-role.decorator';
import { hashIp } from '../common/security';
import { AppException, ErrorCodes } from '../common/app-exception';

function metaFrom(request: Request): RequestMeta {
  return {
    ipHash: hashIp(clientIp(request)),
    requestId: request.requestId ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private cookieOptions() {
    const secure = this.config.get<boolean>('COOKIE_SECURE') === true;
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure,
      path: '/',
    };
  }

  private setSessionCookie(response: Response, token: string, expiresAt: Date): void {
    response.cookie(this.config.get<string>('SESSION_COOKIE_NAME') ?? 'abarhost_session', token, {
      ...this.cookieOptions(),
      expires: expiresAt,
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.register(dto, metaFrom(request));
    this.setSessionCookie(response, result.session.token, result.session.expiresAt);
    return {
      user: result.user,
      workspaces: result.workspaces,
      ...(result.devVerificationToken ? { devVerificationToken: result.devVerificationToken } : {}),
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto, metaFrom(request));
    this.setSessionCookie(response, result.session.token, result.session.expiresAt);
    return { user: result.user, workspaces: result.workspaces };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentAuth() auth: AuthContext, @Res({ passthrough: true }) response: Response) {
    await this.authService.logout(auth);
    response.clearCookie(this.config.get<string>('SESSION_COOKIE_NAME') ?? 'abarhost_session', {
      ...this.cookieOptions(),
    });
  }

  @Get('me')
  me(@CurrentAuth() auth: AuthContext) {
    return this.authService.me(auth.user.id);
  }

  @Patch('me')
  updateProfile(@CurrentAuth() auth: AuthContext, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(auth.user.id, dto);
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(@CurrentAuth() auth: AuthContext, @Body() dto: ChangePasswordDto) {
    await this.authService.changePassword(auth, dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(202)
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() request: Request) {
    const result = await this.authService.requestPasswordReset(dto.email, metaFrom(request));
    return { ok: true, ...(result.devToken ? { devToken: result.devToken } : {}) };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(202)
  async resendVerification(@CurrentAuth() auth: AuthContext, @Req() request: Request) {
    return this.authService.resendEmailVerification(auth.user.id, metaFrom(request));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.password);
    return { ok: true };
  }

  @Public()
  @Get('session')
  async session(@Req() request: Request) {
    const cookieName = this.config.get<string>('SESSION_COOKIE_NAME') ?? 'abarhost_session';
    const raw = (request.cookies as Record<string, string> | undefined)?.[cookieName];
    if (!raw) throw new UnauthorizedException('No session');
    const auth = await this.authService.resolveSession(raw);
    if (!auth) throw new AppException(ErrorCodes.SESSION_EXPIRED, 'Session expired', 401);
    return this.authService.me(auth.user.id);
  }
}
