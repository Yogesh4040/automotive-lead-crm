const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function normalizePhone(value) { return String(value || '').replace(/\D/g, ''); }
function normalizeEmail(value) { return String(value || '').trim().toLowerCase(); }
function validateLead(body) {
  const errors = [];
  for (const key of ['customerName', 'phone', 'title']) if (!String(body[key] || '').trim()) errors.push(`${key} is required`);
  if (body.email && !emailRe.test(String(body.email))) errors.push('email must be valid');
  if (normalizePhone(body.phone).length < 7 || normalizePhone(body.phone).length > 15) errors.push('phone must contain 7 to 15 digits');
  if (!Number.isInteger(Number(body.brandId)) || Number(body.brandId) < 1) errors.push('brandId must be a positive integer');
  if (!Number.isInteger(Number(body.sourceId)) || Number(body.sourceId) < 1) errors.push('sourceId must be a positive integer');
  if (body.priority && !['LOW','MEDIUM','HIGH'].includes(body.priority)) errors.push('priority must be LOW, MEDIUM or HIGH');
  return errors;
}
function validateUser(body) {
  const errors = [];
  if (!String(body.name || '').trim()) errors.push('name is required');
  if (!emailRe.test(String(body.email || ''))) errors.push('valid email is required');
  if (String(body.password || '').length < 8) errors.push('password must be at least 8 characters');
  if (!['ADMIN','SALES'].includes(body.role)) errors.push('role must be ADMIN or SALES');
  return errors;
}
module.exports = { normalizePhone, normalizeEmail, validateLead, validateUser };
