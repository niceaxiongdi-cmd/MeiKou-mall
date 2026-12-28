import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
const phone=process.env.ADMIN_PHONE, password=process.env.ADMIN_PASSWORD;
if(!phone||!/^1[3-9]\d{9}$/.test(phone)||!password||password.length<12||password.length>128)throw Error('Set ADMIN_PHONE and ADMIN_PASSWORD (12–128 chars) temporarily in your shell');
const prisma=new PrismaClient();
try{
 const existing=await prisma.user.findUnique({where:{phone}});
 if(existing)throw Error('Account already exists; no automatic privilege escalation');
 const salt=randomBytes(16).toString('hex');
 const key=await promisify(scrypt)(password,salt,64);
 await prisma.user.create({data:{phone,passwordHash:salt+':'+key.toString('hex'),role:'PLATFORM_ADMIN'}});
 console.log('Platform administrator created');
}finally{await prisma.$disconnect();}
