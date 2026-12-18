import mongoose from 'mongoose';
export default mongoose.model('Product',new mongoose.Schema({categoryId:{type:mongoose.Schema.Types.ObjectId,ref:'Category',required:true},productName:{type:String,required:true,trim:true},description:String,price:{type:Number,required:true,min:0},quantity:{type:Number,required:true,min:0},image:String},{timestamps:true}));
