const http = require('node:http');
const { URL } = require('node:url');
const { db } = require('./db');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./security');
const { normalizePhone, normalizeEmail, validateLead, validateUser } = require('./validation');

const transaction = fn => { db.exec('BEGIN'); try { const value = fn(); db.exec('COMMIT'); return value; } catch (err) { db.exec('ROLLBACK'); throw err; } };
const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function publicPage(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} | AutoCare CRM</title><meta name="description" content="Automotive service enquiries and customer care at AutoCare Centre."><style>body{font:16px/1.6 system-ui,sans-serif;margin:0;color:#202b38;background:#f5f7fa}header,main,footer{max-width:960px;margin:auto;padding:24px}header{display:flex;justify-content:space-between;align-items:center}nav a{margin-left:18px;color:#145c49}main{background:white;border-radius:18px;margin-top:24px;padding:40px;box-shadow:0 8px 28px #1d29390d}h1{font-size:2.3rem;line-height:1.2}a{color:#087f5b} .cta{display:inline-block;background:#087f5b;color:white;padding:12px 18px;border-radius:9px;text-decoration:none}footer{color:#667085;font-size:.9rem}</style></head><body><header><strong>AutoCare Centre</strong><nav><a href="/">Home</a><a href="/services">Services</a><a href="/contact">Contact</a></nav></header><main>${body}</main><footer>© ${new Date().getFullYear()} AutoCare Centre · Multi-brand automotive service</footer></body></html>`;
}
async function readBody(req) {
  let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 1_000_000) throw Object.assign(new Error('Request body too large'), { status: 413 }); }
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { throw Object.assign(new Error('Request body must be valid JSON'), { status: 400 }); }
}
function auth(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = db.prepare('SELECT id,name,email,role,is_active FROM users WHERE id=?').get(payload.sub);
  return user && user.is_active ? user : null;
}
function requireAuth(user, res) { if (!user) { json(res, 401, { error: 'Authentication required. Send a valid Bearer token.' }); return false; } return true; }
function requireRole(user, roles, res) { if (!roles.includes(user.role)) { json(res, 403, { error: 'You do not have permission to perform this action.' }); return false; } return true; }
function leadAccess(user, lead) { return user.role === 'ADMIN' || lead.assigned_to === user.id || lead.created_by === user.id; }
function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname;
    try {
      if (req.method === 'GET' && pathname === '/health') return json(res, 200, { status: 'ok', service: 'automotive-crm-api' });
      if (req.method === 'GET' && ['/', '/services', '/contact'].includes(pathname)) {
        const pages = {
          '/': ['Automotive service made simple', '<h1>Automotive service made simple</h1><p>One place to manage service enquiries across multiple vehicle brands. Our team helps customers move from first enquiry to confirmed appointment.</p><a class="cta" href="/contact">Contact our team</a>'],
          '/services': ['Our services', '<h1>Our services</h1><p>Multi-brand vehicle servicing, scheduled maintenance, diagnostics, repairs and customer support.</p><p>Submit an enquiry and our service team will contact you.</p><a class="cta" href="/contact">Make an enquiry</a>'],
          '/contact': ['Contact AutoCare Centre', '<h1>Contact AutoCare Centre</h1><p>Call our service desk or visit the centre to discuss your vehicle service requirements.</p><p>Email: service@example.com</p><p>Our CRM helps the team track every enquiry and follow up promptly.</p>']
        };
        const [title, body] = pages[pathname]; res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(publicPage(title, body));
      }
      if (pathname.startsWith('/api/')) {
        if (req.method === 'POST' && pathname === '/api/auth/login') {
          const b = await readBody(req);
          if (!b.email || !b.password) return json(res, 400, { error: 'email and password are required' });
          const user = db.prepare('SELECT * FROM users WHERE email=? COLLATE NOCASE').get(String(b.email).trim());
          if (!user || !user.is_active || !verifyPassword(String(b.password), user.password_hash)) return json(res, 401, { error: 'Invalid email or password' });
          return json(res, 200, { token: signToken(user), user: { id:user.id, name:user.name, email:user.email, role:user.role } });
        }
        const user = auth(req);
        if (!requireAuth(user, res)) return;
        if (req.method === 'GET' && pathname === '/api/me') return json(res, 200, { user });
        if (req.method === 'GET' && pathname === '/api/meta') return json(res, 200, {
          brands: db.prepare('SELECT id,name FROM brands WHERE is_active=1 ORDER BY name').all(),
          sources: db.prepare('SELECT id,name FROM lead_sources WHERE is_active=1 ORDER BY name').all(),
          stages: db.prepare('SELECT id,name,sort_order,is_terminal FROM pipeline_stages ORDER BY sort_order').all()
        });
        if (req.method === 'POST' && pathname === '/api/users') {
          if (!requireRole(user, ['ADMIN'], res)) return;
          const b = await readBody(req); const errors = validateUser(b);
          if (errors.length) return json(res, 422, { error: 'Validation failed', details: errors });
          try {
            const result = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run(b.name.trim(), normalizeEmail(b.email), hashPassword(b.password), b.role);
            return json(res, 201, { user: db.prepare('SELECT id,name,email,role,is_active,created_at FROM users WHERE id=?').get(Number(result.lastInsertRowid)) });
          } catch (e) { if (String(e.message).includes('UNIQUE')) return json(res, 409, { error: 'Email already exists' }); throw e; }
        }
        if (req.method === 'GET' && pathname === '/api/users') {
          if (!requireRole(user, ['ADMIN'], res)) return;
          return json(res, 200, { users: db.prepare('SELECT id,name,email,role,is_active,created_at FROM users ORDER BY name').all() });
        }
        if (req.method === 'GET' && pathname === '/api/customers') {
          const q = `%${url.searchParams.get('q') || ''}%`;
          const rows = user.role === 'ADMIN'
            ? db.prepare('SELECT DISTINCT c.* FROM customers c JOIN leads l ON l.customer_id=c.id WHERE c.full_name LIKE ? OR c.phone LIKE ? OR COALESCE(c.email,\'\') LIKE ? ORDER BY c.id DESC').all(q,q,q)
            : db.prepare('SELECT DISTINCT c.* FROM customers c JOIN leads l ON l.customer_id=c.id WHERE (l.assigned_to=? OR l.created_by=?) AND (c.full_name LIKE ? OR c.phone LIKE ? OR COALESCE(c.email,\'\') LIKE ?) ORDER BY c.id DESC').all(user.id,user.id,q,q,q);
          return json(res, 200, { customers: rows });
        }
        if (req.method === 'GET' && pathname === '/api/leads') {
          const stage = url.searchParams.get('stage'); const search = `%${url.searchParams.get('q') || ''}%`;
          let sql = `SELECT l.*, c.full_name AS customer_name,c.phone,c.email,b.name AS brand,s.name AS source,p.name AS stage,u.name AS assignee FROM leads l JOIN customers c ON c.id=l.customer_id JOIN brands b ON b.id=l.brand_id JOIN lead_sources s ON s.id=l.source_id JOIN pipeline_stages p ON p.id=l.stage_id LEFT JOIN users u ON u.id=l.assigned_to WHERE (c.full_name LIKE ? OR c.phone LIKE ? OR l.title LIKE ?)`;
          const args = [search,search,search];
          if (user.role !== 'ADMIN') { sql += ' AND (l.assigned_to=? OR l.created_by=?)'; args.push(user.id,user.id); }
          if (stage) { sql += ' AND p.name=?'; args.push(stage); }
          sql += ' ORDER BY l.updated_at DESC';
          return json(res, 200, { leads: db.prepare(sql).all(...args) });
        }
        if (req.method === 'POST' && pathname === '/api/leads') {
          const b = await readBody(req); const errors = validateLead(b);
          if (errors.length) return json(res, 422, { error: 'Validation failed', details: errors });
          const phone = normalizePhone(b.phone); const email = normalizeEmail(b.email);
          const match = db.prepare(`SELECT l.id FROM leads l JOIN customers c ON c.id=l.customer_id WHERE c.normalized_phone=? OR (? <> '' AND c.normalized_email=?) ORDER BY l.id LIMIT 1`).get(phone,email,email);
          if (match) {
            const reason = db.prepare(`SELECT CASE WHEN c.normalized_phone=? THEN 'PHONE' ELSE 'EMAIL' END AS reason FROM leads l JOIN customers c ON c.id=l.customer_id WHERE l.id=?`).get(phone,match.id).reason;
            db.prepare('INSERT INTO duplicate_lead_events(attempted_phone,attempted_email,existing_lead_id,detected_by,match_reason) VALUES(?,?,?,?,?)').run(phone,email || null,match.id,user.id,reason);
            return json(res, 409, { error: 'Possible duplicate lead detected', duplicateLeadId: match.id, matchReason: reason });
          }
          const brand = db.prepare('SELECT id FROM brands WHERE id=? AND is_active=1').get(Number(b.brandId));
          const source = db.prepare('SELECT id FROM lead_sources WHERE id=? AND is_active=1').get(Number(b.sourceId));
          if (!brand || !source) return json(res, 422, { error: 'brandId or sourceId does not reference an active record' });
          const assigned = user.role === 'ADMIN' && b.assignedTo ? Number(b.assignedTo) : user.id;
          if (assigned && !db.prepare('SELECT id FROM users WHERE id=? AND is_active=1').get(assigned)) return json(res, 422, { error: 'assignedTo must reference an active user' });
          const stage = db.prepare("SELECT id FROM pipeline_stages WHERE name='New'").get();
          const create = () => transaction(() => {
            const customerResult = db.prepare('INSERT INTO customers(full_name,phone,normalized_phone,email,normalized_email) VALUES(?,?,?,?,?)').run(b.customerName.trim(),String(b.phone).trim(),phone,b.email || null,email || null);
            const leadResult = db.prepare('INSERT INTO leads(customer_id,brand_id,source_id,stage_id,assigned_to,title,description,priority,expected_service_date,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)').run(Number(customerResult.lastInsertRowid),Number(b.brandId),Number(b.sourceId),stage.id,assigned,String(b.title).trim(),b.description || null,b.priority || 'MEDIUM',b.expectedServiceDate || null,user.id);
            db.prepare('INSERT INTO lead_stage_history(lead_id,from_stage_id,to_stage_id,changed_by,note) VALUES(?,NULL,?,?,?)').run(Number(leadResult.lastInsertRowid),stage.id,user.id,'Lead created');
            return Number(leadResult.lastInsertRowid);
          });
          const id = create(); return json(res, 201, { message: 'Lead created', leadId: id });
        }
        const leadMatch = pathname.match(/^\/api\/leads\/(\d+)(?:\/(stage|history))?$/);
        if (leadMatch) {
          const id = Number(leadMatch[1]); const sub = leadMatch[2];
          const lead = db.prepare('SELECT * FROM leads WHERE id=?').get(id);
          if (!lead) return json(res, 404, { error: 'Lead not found' });
          if (!leadAccess(user, lead)) return json(res, 403, { error: 'You cannot access this lead' });
          if (req.method === 'GET' && sub === 'history') {
            const history = db.prepare(`SELECT h.*, f.name AS from_stage,t.name AS to_stage,u.name AS changed_by_name FROM lead_stage_history h LEFT JOIN pipeline_stages f ON f.id=h.from_stage_id JOIN pipeline_stages t ON t.id=h.to_stage_id JOIN users u ON u.id=h.changed_by WHERE h.lead_id=? ORDER BY h.changed_at,h.id`).all(id);
            return json(res, 200, { history });
          }
          if (req.method === 'GET' && !sub) {
            const detail = db.prepare(`SELECT l.*, c.full_name AS customer_name,c.phone,c.email,b.name AS brand,s.name AS source,p.name AS stage,u.name AS assignee FROM leads l JOIN customers c ON c.id=l.customer_id JOIN brands b ON b.id=l.brand_id JOIN lead_sources s ON s.id=l.source_id JOIN pipeline_stages p ON p.id=l.stage_id LEFT JOIN users u ON u.id=l.assigned_to WHERE l.id=?`).get(id);
            return json(res, 200, { lead: detail });
          }
          if (req.method === 'PATCH' && sub === 'stage') {
            const b = await readBody(req); if (!b.stage) return json(res, 422, { error: 'stage is required' });
            const next = db.prepare('SELECT id,name FROM pipeline_stages WHERE name=? COLLATE NOCASE').get(String(b.stage));
            if (!next) return json(res, 422, { error: 'Unknown pipeline stage' });
            if (next.id === lead.stage_id) return json(res, 200, { message: 'Lead is already in this stage' });
            const change = () => transaction(() => {
              db.prepare('UPDATE leads SET stage_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(next.id,id);
              db.prepare('INSERT INTO lead_stage_history(lead_id,from_stage_id,to_stage_id,changed_by,note) VALUES(?,?,?,?,?)').run(id,lead.stage_id,next.id,user.id,b.note || null);
            }); change(); return json(res, 200, { message: 'Lead stage updated', stage: next.name });
          }
          if (req.method === 'PATCH' && !sub) {
            const b = await readBody(req);
            if (user.role !== 'ADMIN' && Object.hasOwn(b,'assignedTo')) return json(res, 403, { error: 'Only admins can reassign leads' });
            if (b.priority && !['LOW','MEDIUM','HIGH'].includes(b.priority)) return json(res, 422, { error: 'Invalid priority' });
            if (Object.hasOwn(b,'assignedTo') && b.assignedTo !== null && !db.prepare('SELECT id FROM users WHERE id=? AND is_active=1').get(Number(b.assignedTo))) return json(res, 422, { error: 'assignedTo must reference an active user or null' });
            const fields = []; const args = [];
            for (const key of ['title','description','priority','expectedServiceDate']) if (Object.hasOwn(b,key)) { fields.push(`${({expectedServiceDate:'expected_service_date'})[key] || key}=?`); args.push(b[key]); }
            if (Object.hasOwn(b,'assignedTo') && user.role === 'ADMIN') { fields.push('assigned_to=?'); args.push(b.assignedTo === null ? null : Number(b.assignedTo)); }
            if (!fields.length) return json(res, 400, { error: 'No supported fields supplied' });
            fields.push('updated_at=CURRENT_TIMESTAMP'); args.push(id);
            db.prepare(`UPDATE leads SET ${fields.join(',')} WHERE id=?`).run(...args);
            return json(res, 200, { message: 'Lead updated' });
          }
          if (req.method === 'DELETE' && !sub) {
            if (!requireRole(user, ['ADMIN'], res)) return;
            db.prepare('DELETE FROM leads WHERE id=?').run(id); return json(res, 200, { message: 'Lead deleted' });
          }
        }
        return json(res, 404, { error: 'API route not found' });
      }
      return json(res, 404, { error: 'Not found' });
    } catch (err) {
      console.error(err);
      return json(res, err.status || 500, { error: err.status ? err.message : 'Internal server error' });
    }
  });
}
module.exports = { createServer };
