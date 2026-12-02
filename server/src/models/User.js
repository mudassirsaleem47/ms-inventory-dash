// Staff accounts. Roles: owner (everything), manager (everything except users),
// staff (orders, customers, inventory movements; no finance reports or expenses).
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ROLES = ['owner', 'manager', 'staff'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'staff' },
    phone: { type: String, trim: true },
    active: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true },
);

userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, 12);
};

userSchema.methods.checkPassword = function checkPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.toPublic = function toPublic() {
  return { id: this._id, name: this.name, email: this.email, role: this.role, phone: this.phone, active: this.active };
};

export const User = mongoose.model('User', userSchema);
