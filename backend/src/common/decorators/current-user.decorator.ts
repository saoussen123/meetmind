import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// Returns the user attached to the request by JwtStrategy.validate()
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<{ user?: unknown }>().user,
);
