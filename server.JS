// server.js
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = 50001; // Must match your frontend API_BASE_URL

app.use(cors());
app.use(bodyParser.json());

// ✅ Database Configuration
const dbConfig = {
  host: 'localhost',
  user: 'root',           // Your MySQL username
  password: 'Project@20',           // Your MySQL password
  database: 'sves'
};

// ✅ Initialize database and tables automatically
async function initializeDatabase() {
  try {
    const connection = await mysql.createConnection({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password
    });

    // Create database if not exists
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${dbConfig.database}`);
    console.log(`✅ Database '${dbConfig.database}' is ready.`);

    await connection.query(`USE ${dbConfig.database}`);

    // Create 'users' table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        first_name VARCHAR(100),
        last_name VARCHAR(100),
        username VARCHAR(100) UNIQUE,
        email VARCHAR(150) UNIQUE,
        address VARCHAR(255),
        town VARCHAR(100),
        country VARCHAR(100),
        contact VARCHAR(50),
        password VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create 'vehicles' table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS vehicles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT,
        license_plate VARCHAR(20) UNIQUE,
        chassis_number VARCHAR(50) UNIQUE,
        make VARCHAR(100),
        model VARCHAR(100),
        year INT,
        color VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    // ✅ Create 'access_logs' table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS access_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT,
        license_plate VARCHAR(20),
        action VARCHAR(50),
        gate VARCHAR(50),
        direction ENUM('in','out'),
        status VARCHAR(20),
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    console.log("✅ Tables 'users', 'vehicles', and 'access_logs' are ready.");
    await connection.end();
  } catch (error) {
    console.error("❌ Database initialization error:", error);
  }
}

// ✅ Health check route
app.get('/api/health', async (req, res) => {
  try {
    const connection = await mysql.createConnection(dbConfig);
    await connection.ping();
    await connection.end();
    res.json({ status: 'OK', message: 'Database connection successful' });
  } catch (err) {
    console.error('❌ Health check failed:', err);
    res.status(500).json({ status: 'ERROR', message: 'Database connection failed' });
  }
});

// ✅ Registration route
app.post('/api/register', async (req, res) => {
  const {
    firstName, lastName, username, email, address,
    town, country, contact, password,
    licensePlate, chassisNumber, vehicleMake,
    vehicleModel, vehicleYear, vehicleColor
  } = req.body;

  // Validate required fields
  if (!firstName || !lastName || !username || !email || !password || !licensePlate || !chassisNumber) {
    return res.status(400).json({ message: 'All required fields must be filled.' });
  }

  let connection;
  try {
    connection = await mysql.createConnection(dbConfig);

    // ✅ Check for existing user
    const [existingUser] = await connection.execute(
      'SELECT id FROM users WHERE email = ? OR username = ?',
      [email, username]
    );
    if (existingUser.length > 0) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // ✅ Check for existing vehicle
    const [existingVehicle] = await connection.execute(
      'SELECT id FROM vehicles WHERE license_plate = ? OR chassis_number = ?',
      [licensePlate, chassisNumber]
    );
    if (existingVehicle.length > 0) {
      return res.status(400).json({ message: 'Vehicle already registered' });
    }

    // ✅ Insert user
    const [userResult] = await connection.execute(
      `INSERT INTO users 
        (first_name, last_name, username, email, address, town, country, contact, password)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [firstName, lastName, username, email, address, town, country, contact, password]
    );

    const userId = userResult.insertId;

    // ✅ Insert vehicle
    const [vehicleResult] = await connection.execute(
      `INSERT INTO vehicles 
        (user_id, license_plate, chassis_number, make, model, year, color)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, licensePlate, chassisNumber, vehicleMake, vehicleModel, vehicleYear, vehicleColor]
    );

    // ✅ Optional: log registration action in access_logs
    await connection.execute(
      `INSERT INTO access_logs (user_id, license_plate, action, gate, direction, status, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, licensePlate, 'Registration', 'Main Gate', 'in', 'success', 'User registered and vehicle added.']
    );

    res.status(201).json({
      message: 'Registration successful',
      data: {
        user: { id: userId, firstName, lastName, email },
        vehicle: {
          id: vehicleResult.insertId,
          licensePlate, chassisNumber,
          make: vehicleMake, model: vehicleModel,
          year: vehicleYear, color: vehicleColor
        }
      }
    });

  } catch (error) {
    console.error('❌ Registration error:', error);
    res.status(500).json({ message: 'Server error during registration' });
  } finally {
    if (connection) await connection.end();
  }
});

// ✅ Start Server
app.listen(PORT, async () => {
  await initializeDatabase();
  console.log(`🚀 Vehicle Access Backend running on http://localhost:${PORT}`);
});
