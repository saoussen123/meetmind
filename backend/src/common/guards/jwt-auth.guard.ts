import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Protects a route with the "Authorization: Bearer <token>" header (see JwtStrategy)
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
