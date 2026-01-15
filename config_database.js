const { Pool } = require('pg');
require('dotenv').config();

// Configurar el pool de conexiones
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: false // Necesario para Neon.tech
    },
    max: 20, // máximo de clientes en el pool
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
});

// Probar la conexión al iniciar
pool.on('connect', () => {
    console.log('📡 Nueva conexión a PostgreSQL establecida');
});

pool.on('error', (err) => {
    console.error('💥 Error inesperado en el pool de PostgreSQL:', err);
});

// Función para probar la conexión
const testConnection = async () => {
    let client;
    try {
        client = await pool.connect();
        console.log('✅ Conectado a PostgreSQL en Neon.tech');
        
        // Opcional: probar una consulta simple
        const result = await client.query('SELECT NOW() as current_time');
        console.log(`⏰ Hora del servidor: ${result.rows[0].current_time}`);
        
        return true;
    } catch (error) {
        console.error('❌ Error conectando a la base de datos:', error.message);
        return false;
    } finally {
        if (client) client.release();
    }
};

// Exportar el pool y la función de prueba
module.exports = {
    pool,
    testConnection
};