import { ConflictException } from '@nestjs/common';
import { Prisma } from '@ai-mall/database';

export function isWriteConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && (
    ['P2002', 'P2034'].includes(error.code) || (error.code === 'P2010' && error.meta?.code === '40001')
  );
}

export function conflict(error: unknown, message = '数据已发生变化，请刷新后重试'): never {
  if (isWriteConflict(error)) throw new ConflictException(message);
  throw error;
}
