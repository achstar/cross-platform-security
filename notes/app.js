const express = require('express');
const port = 4000;
const app = express();
app.use(express.static(__dirname));

app.get('/', function (req, res) {
  res.sendFile('/index.html', { root: __dirname });
});

app.listen(port, () => {
  console.log(`Listening on port ${port}`);
});