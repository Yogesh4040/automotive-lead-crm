const { db, migrate } = require('../src/db');
const { hashPassword } = require('../src/security');
migrate();
const addUser = db.prepare('INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES(?,?,?,?)');
addUser.run('System Admin','admin@autocare.test',hashPassword('Admin@12345'),'ADMIN');
addUser.run('Sales Executive','sales@autocare.test',hashPassword('Sales@12345'),'SALES');
const addName = (table, name) => db.prepare(`INSERT OR IGNORE INTO ${table}(name) VALUES(?)`).run(name);
for (const name of ['Maruti Suzuki','Hyundai','Tata','Mahindra','Toyota']) addName('brands',name);
for (const name of ['Website','Phone','WhatsApp','Social Media','Walk-in']) addName('lead_sources',name);
const addStage = db.prepare('INSERT OR IGNORE INTO pipeline_stages(name,sort_order,is_terminal) VALUES(?,?,?)');
[['New',1,0],['Contacted',2,0],['Qualified',3,0],['Appointment Scheduled',4,0],['Converted',5,1],['Lost',6,1]].forEach(x=>addStage.run(...x));
console.log('Seed data ready. Demo admin: admin@autocare.test / Admin@12345');
const sampleExists = db.prepare("SELECT id FROM leads WHERE title='Sample Hyundai service enquiry' LIMIT 1").get();
if (!sampleExists) {
  const admin = db.prepare("SELECT id FROM users WHERE email='admin@autocare.test'").get();
  const brand = db.prepare("SELECT id FROM brands WHERE name='Hyundai'").get();
  const source = db.prepare("SELECT id FROM lead_sources WHERE name='Website'").get();
  const stage = db.prepare("SELECT id FROM pipeline_stages WHERE name='New'").get();
  const customer = db.prepare('INSERT INTO customers(full_name,phone,normalized_phone,email,normalized_email) VALUES(?,?,?,?,?)').run('Demo Customer','+91 90000 00001','919000000001','demo.customer@example.com','demo.customer@example.com');
  const lead = db.prepare('INSERT INTO leads(customer_id,brand_id,source_id,stage_id,assigned_to,title,description,priority,created_by) VALUES(?,?,?,?,?,?,?,?,?)').run(Number(customer.lastInsertRowid),brand.id,source.id,stage.id,admin.id,'Sample Hyundai service enquiry','Seeded example lead for demonstration','MEDIUM',admin.id);
  db.prepare('INSERT INTO lead_stage_history(lead_id,from_stage_id,to_stage_id,changed_by,note) VALUES(?,NULL,?,?,?)').run(Number(lead.lastInsertRowid),stage.id,admin.id,'Seed data');
}
