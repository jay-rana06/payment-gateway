import 'dotenv/config';
import {connectDB} from './config/db.js';
import User from './models/User.js';

const email=(process.env.ADMIN_EMAIL||'admin@example.com').trim().toLowerCase();
const password=process.env.ADMIN_PASSWORD||'admin123';
await connectDB();
let admin=await User.findOne({email});
if(!admin){admin=await User.create({name:process.env.ADMIN_NAME||'Store Admin',email,password,role:'admin'});console.log(`Admin created: ${admin.email}`);}else if(admin.role!=='admin'){admin.role='admin';await admin.save();console.log(`Existing user promoted to admin: ${admin.email}`);}else console.log(`Admin already exists: ${admin.email}`);
await process.exit();
