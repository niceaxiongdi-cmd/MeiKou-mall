import { ConflictException } from '@nestjs/common';
import { Prisma } from '@ai-mall/database';
export function conflict(error: unknown, message = '数据已发生变化，请刷新后重试'): never {
  if(error instanceof Prisma.PrismaClientKnownRequestError && ['P2002','P2034'].includes(error.code)) throw new ConflictException(message);
  throw error;
}
