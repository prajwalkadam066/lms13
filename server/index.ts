import express from 'express';
import cors from 'cors';
import { neon } from '@neondatabase/serverless';

const app = express();
const PORT = parseInt(process.env.PORT || '8000', 10);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Database configuration using Neon serverless
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL environment variable is not set');
  process.exit(1);
}

const sql = neon(DATABASE_URL);

// Initialize database connection
async function initDatabase() {
  try {
    // Test the connection
    await sql`SELECT 1`;
    console.log('✅ Connected to PostgreSQL database');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    process.exit(1);
  }
}

// Health check endpoint
app.get('/api', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'API is running',
    timestamp: new Date().toISOString()
  });
});

// Auth endpoints
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    if (!username || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Username and password are required' 
      });
    }

    // Query user from database - using email as username
    const users = await sql`
      SELECT * FROM users 
      WHERE email = ${username} AND password = ${password}
    `;
    
    if (users.length === 0) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid credentials' 
      });
    }

    const user = users[0];
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        id: user.id,
        username: user.email,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

// Get user profile
app.get('/api/auth/me', async (req, res) => {
  try {
    // For now, return a test user - in production, this would validate JWT token
    res.json({
      success: true,
      data: {
        id: 1,
        username: 'admin',
        email: 'admin@example.com',
        role: 'admin'
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

// Get user profile (alias for /auth/me)
app.get('/api/auth/user', async (req, res) => {
  try {
    // For now, return a test user - in production, this would validate JWT token
    res.json({
      success: true,
      data: {
        id: 1,
        username: 'admin',
        email: 'admin@example.com',
        role: 'admin'
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

// Licenses endpoints
app.get('/api/licenses', async (req, res) => {
  try {
    const licenses = await sql`
      SELECT * FROM license_purchases 
      ORDER BY created_at DESC
    `;

    res.json({
      success: true,
      data: licenses
    });
  } catch (error) {
    console.error('Get licenses error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

app.post('/api/licenses', async (req, res) => {
  try {
    const {
      client_id,
      invoice_no,
      tool_name,
      make,
      model,
      version,
      vendor,
      cost_per_user,
      quantity,
      total_cost,
      total_cost_inr,
      purchase_date,
      expiration_date,
      currency_code,
      original_amount
    } = req.body;

    // For now, we'll use a default user_id and tool_id since the database requires them
    // Get the first user from the database
    const users = await sql`SELECT id FROM users LIMIT 1`;
    const user_id = users[0]?.id;

    // Get or create a tool
    let tool_id;
    if (tool_name) {
      const existingTools = await sql`SELECT id FROM tools WHERE name = ${tool_name} LIMIT 1`;
      if (existingTools.length > 0) {
        tool_id = existingTools[0].id;
      } else {
        const newTool = await sql`
          INSERT INTO tools (name, description, vendor, cost_per_user) 
          VALUES (${tool_name}, ${`${make} ${model} ${version}`.trim()}, ${vendor}, ${cost_per_user})
          RETURNING id
        `;
        tool_id = newTool[0].id;
      }
    }

    // Get the first currency
    const currencies = await sql`SELECT id FROM currencies LIMIT 1`;
    const currency_id = currencies[0]?.id;

    const result = await sql`
      INSERT INTO license_purchases (
        client_id, 
        tool_id, 
        user_id, 
        purchase_date, 
        expiry_date, 
        number_of_users, 
        cost_per_user, 
        total_cost, 
        currency_id,
        status
      ) VALUES (
        ${client_id || null},
        ${tool_id},
        ${user_id},
        ${purchase_date},
        ${expiration_date},
        ${quantity},
        ${cost_per_user},
        ${total_cost},
        ${currency_id},
        'active'
      )
      RETURNING *
    `;

    res.json({
      success: true,
      data: result[0]
    });
  } catch (error) {
    console.error('Create license error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to create license purchase',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Clients endpoints
app.get('/api/clients', async (req, res) => {
  try {
    const clients = await sql`
      SELECT * FROM clients 
      ORDER BY created_at DESC
    `;

    res.json({
      success: true,
      data: clients
    });
  } catch (error) {
    console.error('Get clients error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

app.post('/api/clients', async (req, res) => {
  try {
    const { name, phone, email } = req.body;

    // Get the first user from the database for user_id
    const users = await sql`SELECT id FROM users LIMIT 1`;
    const user_id = users[0]?.id;

    const result = await sql`
      INSERT INTO clients (user_id, name, phone, email) 
      VALUES (${user_id}, ${name}, ${phone || null}, ${email || null})
      RETURNING *
    `;

    res.json({
      success: true,
      data: result[0]
    });
  } catch (error) {
    console.error('Create client error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to create client',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

app.delete('/api/clients', async (req, res) => {
  try {
    const { id } = req.body;

    await sql`
      DELETE FROM clients 
      WHERE id = ${id}
    `;

    res.json({
      success: true,
      message: 'Client deleted successfully'
    });
  } catch (error) {
    console.error('Delete client error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to delete client',
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Dashboard stats endpoint
app.get('/api/dashboard/stats', async (req, res) => {
  try {
    // Get basic stats
    const totalLicenses = await sql`
      SELECT COUNT(*) as count FROM license_purchases
    `;
    
    const totalClients = await sql`
      SELECT COUNT(*) as count FROM clients
    `;
    
    const activeLicenses = await sql`
      SELECT COUNT(*) as count FROM license_purchases WHERE status = 'active'
    `;
    
    const expiredLicenses = await sql`
      SELECT COUNT(*) as count FROM license_purchases WHERE status = 'expired'
    `;

    res.json({
      success: true,
      data: {
        totalLicenses: parseInt(totalLicenses[0].count),
        totalClients: parseInt(totalClients[0].count),
        activeLicenses: parseInt(activeLicenses[0].count),
        expiredLicenses: parseInt(expiredLicenses[0].count)
      }
    });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

// Start server
async function startServer() {
  try {
    await initDatabase();
    
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Server running on http://0.0.0.0:${PORT}`);
      console.log(`📊 API endpoints available at http://0.0.0.0:${PORT}/api`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
