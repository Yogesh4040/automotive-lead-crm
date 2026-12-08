const { migrate } = require('./db');
const { createServer } = require('./app');
migrate();
const port = Number(process.env.PORT || 3000);
createServer().listen(port, () => console.log(`Automotive CRM running at http://localhost:${port}`));
