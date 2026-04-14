const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3002;
const API_ORIGIN = 'http://localhost:3000';

const server = http.createServer((req, res) => {
  // CORS headers for all responses
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  // Handle OPTIONS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  
  // Serve files
  let urlPath = req.url.split('?')[0]; // Remove query parameters
  let filePath = urlPath === '/' ? '/test-tool.html' : urlPath;
  filePath = path.join(__dirname, filePath);
  
  const ext = path.extname(filePath);
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg'
  };
  
  const contentType = mimeTypes[ext] || 'text/plain';
  
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`🚀 Test tool server running at http://localhost:${PORT}`);
  console.log(`📝 Test tool page: http://localhost:${PORT}/test-tool.html`);
  console.log(`🔌 API proxy target: ${API_ORIGIN}`);
});