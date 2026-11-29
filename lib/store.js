var fs = require('fs');
var path = require('path');

var SEED_DB_FILE = path.join(__dirname, '..', 'data', 'db.json');
var DB_FILE = path.resolve(process.env.SHOPLEDGER_DB_FILE || SEED_DB_FILE);

function ensureDatabaseFile() {
  if (fs.existsSync(DB_FILE)) return;

  if (DB_FILE === SEED_DB_FILE) {
    throw new Error('ShopLedger database file is missing: ' + DB_FILE);
  }

  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.copyFileSync(SEED_DB_FILE, DB_FILE);
}

function ensureStructure(db) {
  if (!db.products) db.products = [];
  if (!db.orders) db.orders = [];
  if (!db.customers) db.customers = [];
  if (!db.settlements) db.settlements = [];
  if (!db.auditLog) db.auditLog = [];
  if (!db.nextOrderId) db.nextOrderId = 1001;
  if (!db.nextSettlementId) db.nextSettlementId = 501;
  return db;
}

exports.read = function () {
  ensureDatabaseFile();
  var raw = fs.readFileSync(DB_FILE, 'utf8');
  var parsed = JSON.parse(raw);
  return ensureStructure(parsed);
};

exports.write = function (db) {
  ensureStructure(db);
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
};

exports.appendAudit = function (db, action, details) {
  if (!db.auditLog) db.auditLog = [];
  db.auditLog.unshift({
    ts: new Date().toISOString(),
    action: action,
    details: details || ''
  });
  if (db.auditLog.length > 100) {
    db.auditLog = db.auditLog.slice(0, 100);
  }
};
