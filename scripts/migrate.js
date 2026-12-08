const { migrate } = require('../src/db');
migrate();
console.log('Database migrations applied successfully.');
