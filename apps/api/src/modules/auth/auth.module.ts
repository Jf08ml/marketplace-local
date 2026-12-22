import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { RateLimiter } from './rate-limiter.js';
import { SessionGuard } from './session.guard.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, RateLimiter, SessionGuard],
  exports: [AuthService, RateLimiter, SessionGuard],
})
export class AuthModule {}
