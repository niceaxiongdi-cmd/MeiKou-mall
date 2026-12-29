import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { Identity } from '../auth/auth.service';
import { DatabaseService } from '../database.service';
import { ShippingAddressDto } from './trade.dto';

export const shippingAddressFields = { recipient: true, phone: true, region: true, addressLine: true, longitude: true, latitude: true } as const;
const addressFields = { id: true, ...shippingAddressFields } as const;

@ApiTags('trade')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('trade/addresses')
export class ShippingAddressController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  list(@CurrentUser() user: Identity) {
    return this.db.shippingAddress.findMany({
      where: { userId: user.userId },
      select: addressFields,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  @Post()
  create(@CurrentUser() user: Identity, @Body() address: ShippingAddressDto) {
    return this.db.shippingAddress.create({ data: { ...address, userId: user.userId }, select: addressFields });
  }

  @Put(':id')
  async update(@CurrentUser() user: Identity, @Param('id', ParseUUIDPipe) id: string, @Body() address: ShippingAddressDto) {
    const { longitude = null, latitude = null, ...details } = address;
    const [updated] = await this.db.shippingAddress.updateManyAndReturn({
      where: { id, userId: user.userId }, data: { ...details, longitude, latitude }, select: addressFields,
    });
    if (!updated) throw new NotFoundException('收货地址不存在');
    return updated;
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: Identity, @Param('id', ParseUUIDPipe) id: string) {
    const { count } = await this.db.shippingAddress.deleteMany({ where: { id, userId: user.userId } });
    if (!count) throw new NotFoundException('收货地址不存在');
  }
}
