import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import type { AuthenticatedUser } from './auth.types.js';
import { CurrentUser } from './current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { JwtAuthGuard, SESSION_COOKIE } from './jwt-auth.guard.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đăng nhập bằng MA_ND và mật khẩu, trả bearer token' })
  async login(
    @Body() input: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { token, sessionToken, user, expiresIn } = await this.authService.login(input.account, input.password, input.remember);
    response.setHeader('Cache-Control', 'no-store');
    response.cookie(SESSION_COOKIE, sessionToken, this.cookieOptions(input.remember));
    return { accessToken: token, tokenType: 'Bearer', expiresIn, user };
  }

  @Post('session')
  @ApiCookieAuth('dhsxkd_session')
  @HttpCode(200)
  async session(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    response.setHeader('Cache-Control', 'no-store');
    const result = await this.authService.restoreSession(this.sessionCookie(request));
    return { accessToken: result.token, tokenType: 'Bearer', expiresIn: result.expiresIn, user: result.user };
  }

  @Post('change-password')
  @ApiBearerAuth()
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  async changePassword(@CurrentUser() user: AuthenticatedUser, @Body() input: ChangePasswordDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response) {
    const result = await this.authService.changePassword(user.account, input, this.sessionCookie(request));
    response.setHeader('Cache-Control', 'no-store');
    response.cookie(SESSION_COOKIE, result.sessionToken, this.cookieOptions(result.remember));
    return { accessToken: result.token, tokenType: 'Bearer', expiresIn: result.expiresIn, user: result.user };
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Return the current user profile and menu permissions',
  })
  me(@CurrentUser() user: AuthenticatedUser): { user: AuthenticatedUser } {
    return { user };
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  private sessionCookie(request: Request): string {
    const cookie = request.headers.cookie?.split(';').find(part => part.trim().startsWith(`${SESSION_COOKIE}=`));
    try { return cookie ? decodeURIComponent(cookie.trim().slice(SESSION_COOKIE.length + 1)) : ''; }
    catch { return ''; }
  }

  private cookieOptions(remember = false) {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.configService.get<boolean>('app.secureCookie', false),
      ...(remember ? { maxAge: this.configService.get<number>('app.rememberTtlSeconds', 2_592_000) * 1_000 } : {}),
      path: '/',
    };
  }
}
