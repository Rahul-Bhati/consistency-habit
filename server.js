require('dotenv').config();
const http = require('http');
const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

let db = null;
let stateCollection = null;
let useMongo = false;
let client = null;

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

const server = http.createServer((req, res) => {
  // Normalize and parse URL
  let safeUrl = req.url === '/' ? '/index.html' : req.url;
  safeUrl = safeUrl.split('?')[0];

  const method = req.method;

  if (safeUrl === '/api/state') {
    if (method === 'GET') {
      if (useMongo) {
        stateCollection.findOne({ _id: 'global' })
          .then(data => {
            if (!data) {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ habits: null, checklist: null }));
            } else {
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ habits: data.habits, checklist: data.checklist }));
            }
          })
          .catch(err => {
            console.error('MongoDB read error, falling back to file:', err.message);
            fallbackRead(res);
          });
      } else {
        fallbackRead(res);
      }
    } else if (method === 'POST') {
      let body = '';
      req.on('data', chunk => {
        body += chunk.toString();
      });
      req.on('end', () => {
        let payload;
        try {
          payload = JSON.parse(body);
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
          return;
        }

        if (useMongo) {
          stateCollection.replaceOne(
            { _id: 'global' },
            { habits: payload.habits, checklist: payload.checklist },
            { upsert: true }
          )
          .then(() => {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
          })
          .catch(err => {
            console.error('MongoDB write error, falling back to file:', err.message);
            fallbackWrite(res, body);
          });
        } else {
          fallbackWrite(res, body);
        }
      });
    } else {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('Method Not Allowed');
    }
  } else {
    // Static file server
    const resolvedPath = path.resolve(__dirname, '.' + safeUrl);

    // Prevent directory traversal attacks
    if (!resolvedPath.startsWith(__dirname)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    const ext = path.extname(resolvedPath);
    let contentType = 'text/html';

    switch (ext) {
      case '.js':
        contentType = 'text/javascript';
        break;
      case '.css':
        contentType = 'text/css';
        break;
      case '.json':
        contentType = 'application/json';
        break;
      case '.svg':
        contentType = 'image/svg+xml';
        break;
      case '.png':
        contentType = 'image/png';
        break;
      case '.jpg':
      case '.jpeg':
        contentType = 'image/jpeg';
        break;
    }

    fs.readFile(resolvedPath, (err, content) => {
      if (err) {
        if (err.code === 'ENOENT') {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end('Internal Server Error');
        }
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      }
    });
  }
});

// ==========================================
// DB HELPERS & MIGRATION
// ==========================================
function fallbackRead(res) {
  fs.readFile(DATA_FILE, 'utf8', (err, data) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ habits: null, checklist: null }));
      } else {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to read data file' }));
      }
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(data);
    }
  });
}

function fallbackWrite(res, body) {
  fs.writeFile(DATA_FILE, body, 'utf8', err => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to write data file' }));
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
    }
  });
}

async function initMongoState() {
  try {
    const existing = await stateCollection.findOne({ _id: 'global' });
    if (!existing) {
      console.log('No existing state in MongoDB. Checking local data.json for migration...');
      let initialData = { habits: null, checklist: null };
      try {
        if (fs.existsSync(DATA_FILE)) {
          const fileContent = fs.readFileSync(DATA_FILE, 'utf8');
          initialData = JSON.parse(fileContent);
          console.log('Successfully read data.json for migration.');
        }
      } catch (e) {
        console.log('Could not read local data.json:', e.message);
      }
      
      await stateCollection.replaceOne(
        { _id: 'global' },
        { habits: initialData.habits, checklist: initialData.checklist },
        { upsert: true }
      );
      console.log('State initialized in MongoDB.');
    }
  } catch (err) {
    console.error('Error during MongoDB state initialization:', err.message);
  }
}

async function startServer() {
  if (process.env.MONGODB_URI) {
    try {
      console.log('Connecting to MongoDB...');
      client = new MongoClient(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 5000
      });
      await client.connect();
      db = client.db();
      stateCollection = db.collection('state');
      useMongo = true;
      console.log('Connected to MongoDB successfully.');
      
      await initMongoState();
    } catch (err) {
      console.error('Failed to connect to MongoDB. Falling back to local file storage. Error:', err.message);
      useMongo = false;
    }
  } else {
    console.log('MONGODB_URI not specified in env. Using local file storage.');
    useMongo = false;
  }

  server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer();
