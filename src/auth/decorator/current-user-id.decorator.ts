import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../interface/authenticated-request.interface';

const currentUserIdDecorator = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    return request.userId;
  },
);

export function CurrentUserId(): ParameterDecorator {
  return currentUserIdDecorator();
}
