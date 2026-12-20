import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RequireRole } from '../auth/roles.js';
import { roles } from '../service.js';
import { ItemsService } from './items.service.js';
import { Item, ItemInput, ItemList } from './schema.js';

@ApiTags('items')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid token' })
@ApiResponse({ status: 403, description: 'Token lacks the required role' })
@Controller('items')
export class ItemsController {
  constructor(private readonly items: ItemsService) {}

  @Get()
  @RequireRole(roles.read)
  @ApiResponse({ status: 200, description: 'Items, oldest first', standardSchema: ItemList })
  list() {
    return this.items.list();
  }

  @Get(':id')
  @RequireRole(roles.read)
  @ApiResponse({ status: 200, description: 'The item', standardSchema: Item })
  @ApiResponse({ status: 404, description: 'Not found' })
  get(@Param('id') id: string) {
    return this.items.get(id);
  }

  @Post()
  @RequireRole(roles.write)
  @ApiResponse({ status: 201, description: 'Created', standardSchema: Item })
  create(@Body({ schema: ItemInput }) input: ItemInput) {
    return this.items.create(input);
  }

  @Put(':id')
  @RequireRole(roles.write)
  @ApiResponse({ status: 200, description: 'Updated', standardSchema: Item })
  @ApiResponse({ status: 404, description: 'Not found' })
  update(@Param('id') id: string, @Body({ schema: ItemInput }) input: ItemInput) {
    return this.items.update(id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireRole(roles.write)
  @ApiResponse({ status: 204, description: 'Deleted' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async remove(@Param('id') id: string): Promise<void> {
    await this.items.remove(id);
  }
}
