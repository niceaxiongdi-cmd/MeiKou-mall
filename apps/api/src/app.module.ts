import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller';
import { DatabaseModule } from './database.module';
import { AuthModule } from './auth/auth.module';
import { MerchantsController } from './merchants/merchants.controller';
import { PermissionsService } from './merchants/permissions.service';
import { CatalogController } from './catalog/catalog.controller';
import { ExpiryService } from './trade/expiry.service';
import { MediaService } from './catalog/media.service';
import { MediaController } from './catalog/media.controller';
import { TradeController } from './trade/trade.controller';
import { ShippingAddressController } from './trade/shipping-address.controller';
@Module({
 imports:[ConfigModule.forRoot({isGlobal:true,envFilePath:['../../.env','.env']}),DatabaseModule,AuthModule],
 controllers:[HealthController,MerchantsController,CatalogController,TradeController,ShippingAddressController,MediaController],
 providers:[PermissionsService,ExpiryService,MediaService]
})
export class AppModule {}
