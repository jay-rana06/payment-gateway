import mongoose from 'mongoose';
export default mongoose.model('Category',new mongoose.Schema({categoryName:{type:String,required:true,trim:true,unique:true},description:String,image:String},{timestamps:true}));
