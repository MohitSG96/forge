import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ItemInput } from './schema.js';

/** Example resource. Replace it with your own model. */
@Injectable()
export class ItemsService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.item.findMany({ orderBy: { createdAt: 'asc' }, take: 100 });
  }

  async get(id: string) {
    const item = await this.prisma.item.findUnique({ where: { id } });
    if (!item) throw new NotFoundException(`Item ${id} not found`);
    return item;
  }

  create(input: ItemInput) {
    return this.prisma.item.create({ data: input });
  }

  update(id: string, input: ItemInput) {
    return this.notFoundIfMissing(id, this.prisma.item.update({ where: { id }, data: input }));
  }

  async remove(id: string): Promise<void> {
    await this.notFoundIfMissing(id, this.prisma.item.delete({ where: { id } }));
  }

  private async notFoundIfMissing<T>(id: string, query: Promise<T>): Promise<T> {
    try {
      return await query;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException(`Item ${id} not found`);
      }
      throw error;
    }
  }
}
