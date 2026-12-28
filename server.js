// Starts the game. If something is wrong, the page shows the reason instead of a blank 500.
const express = require('express');
if (require.main === module) process.env.LOCAL = '1';
try {
  module.exports = require('./game.js');
} catch (error) {
  console.error(error);
  const app = express();
  app.use((req, res) => res.status(500).type('text').send('Startup error:\n\n' + error.message));
  if (require.main === module) app.listen(process.env.PORT || 3000);
  module.exports = app;
}
