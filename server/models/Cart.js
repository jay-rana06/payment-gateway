import mongoose from 'mongoose';
export default mongoose.model('Cart',new mongoose.Schema({userId:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},productId:{type:mongoose.Schema.Types.ObjectId,ref:'Product',required:true},quantity:{type:Number,required:true,min:1}},{timestamps:true}));
