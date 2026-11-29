const mongoose = require('mongoose');
const PackageSchema = new mongoose.Schema({
  title: { type: String, required: true },
  price: { type: Number, required: true },
  desc: { type: String, required: false },
  description: { type: String },
  shortDescription: { type: String },
  category: { type: String, required: true, trim: true },
  subCategory: { type: String, trim: true },
  keywords: [{ type: String, trim: true }],
  tags: [{ type: String, trim: true }],
  image: { type: String, required: false },
  imageUrl: { type: String },
  thumbnail: { type: String },
  popularity: { type: Number },
}, { timestamps: true, strict: false });
module.exports = mongoose.model('Package', PackageSchema);