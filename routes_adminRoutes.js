const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const bcrypt = require('bcrypt');

// ==================== MIDDLEWARE DE VALIDACIÓN ====================
const validateAdminData = (req, res, next) => {
    const { nombre, primer_apellido, usuario, correo, rol, contrasena } = req.body;
    
    if (!nombre || !primer_apellido || !usuario || !correo || !rol) {
        return res.status(400).json({ 
            error: 'Todos los campos son requeridos (nombre, primer_apellido, usuario, correo, rol)' 
        });
    }
    
    if (contrasena && contrasena.length < 8) {
        return res.status(400).json({ 
            error: 'La contraseña debe tener al menos 8 caracteres' 
        });
    }
    
    next();
};

// ==================== ENDPOINTS ====================

// GET: Obtener todos los usuarios admin
router.get('/admin', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, nombre, primer_apellido, segundo_apellido, 
                    usuario, correo, rol, activo 
             FROM admin 
             ORDER BY id DESC`
        );
        
        res.json({
            success: true,
            count: result.rows.length,
            data: result.rows
        });
        
    } catch (error) {
        console.error('Error al obtener usuarios:', error);
        res.status(500).json({ 
            error: 'Error al obtener usuarios',
            details: error.message 
        });
    }
});

// GET: Obtener un usuario por ID
router.get('/admin/:id', async (req, res) => {
    const { id } = req.params;
    
    try {
        const result = await pool.query(
            `SELECT id, nombre, primer_apellido, segundo_apellido, 
                    usuario, correo, rol, activo 
             FROM admin 
             WHERE id = $1`,
            [id]
        );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ 
                error: 'Usuario no encontrado' 
            });
        }
        
        res.json({
            success: true,
            data: result.rows[0]
        });
        
    } catch (error) {
        console.error('Error al obtener usuario:', error);
        res.status(500).json({ 
            error: 'Error al obtener usuario',
            details: error.message 
        });
    }
});

// POST: Crear nuevo usuario admin
router.post('/admin', validateAdminData, async (req, res) => {
    const {
        nombre,
        primer_apellido,
        segundo_apellido,
        usuario,
        correo,
        rol,
        contrasena
    } = req.body;

    try {
        // 1. Verificar si el usuario o correo ya existen
        const usuarioExistente = await pool.query(
            'SELECT id FROM admin WHERE usuario = $1 OR correo = $2',
            [usuario, correo]
        );

        if (usuarioExistente.rows.length > 0) {
            return res.status(409).json({ 
                error: 'El nombre de usuario o correo electrónico ya está registrado' 
            });
        }

        // 2. Hashear la contraseña (si se proporciona)
        let hashedPassword = null;
        if (contrasena) {
            const saltRounds = 10;
            hashedPassword = await bcrypt.hash(contrasena, saltRounds);
        }

        // 3. Insertar nuevo usuario
        const result = await pool.query(
            `INSERT INTO admin (
                nombre, 
                primer_apellido, 
                segundo_apellido, 
                usuario, 
                correo, 
                rol, 
                contrasena, 
                activo
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
            RETURNING id, nombre, primer_apellido, segundo_apellido, usuario, correo, rol, activo`,
            [
                nombre.trim(),
                primer_apellido.trim(),
                segundo_apellido ? segundo_apellido.trim() : null,
                usuario.trim(),
                correo.trim().toLowerCase(),
                rol,
                hashedPassword,
                true // Por defecto activo
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Usuario creado exitosamente',
            data: result.rows[0]
        });

    } catch (error) {
        console.error('Error al crear usuario:', error);
        res.status(500).json({ 
            error: 'Error al crear usuario',
            details: error.message 
        });
    }
});

// PUT: Actualizar usuario admin
router.put('/admin/:id', validateAdminData, async (req, res) => {
    const { id } = req.params;
    const {
        nombre,
        primer_apellido,
        segundo_apellido,
        usuario,
        correo,
        rol,
        contrasena
    } = req.body;

    try {
        // 1. Verificar si el usuario existe
        const usuarioExistente = await pool.query(
            'SELECT id FROM admin WHERE id = $1',
            [id]
        );

        if (usuarioExistente.rows.length === 0) {
            return res.status(404).json({ 
                error: 'Usuario no encontrado' 
            });
        }

        // 2. Verificar que el nuevo usuario/correo no esté en uso por otro
        if (usuario || correo) {
            const duplicado = await pool.query(
                'SELECT id FROM admin WHERE (usuario = $1 OR correo = $2) AND id != $3',
                [usuario, correo, id]
            );
            
            if (duplicado.rows.length > 0) {
                return res.status(409).json({ 
                    error: 'El nombre de usuario o correo ya está en uso por otro usuario' 
                });
            }
        }

        let query;
        let values;

        if (contrasena) {
            // 3. Hashear nueva contraseña si se proporciona
            const hashedPassword = await bcrypt.hash(contrasena, 10);
            query = `
                UPDATE admin 
                SET nombre = $1, 
                    primer_apellido = $2, 
                    segundo_apellido = $3, 
                    usuario = $4, 
                    correo = $5, 
                    rol = $6, 
                    contrasena = $7,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $8 
                RETURNING id, nombre, primer_apellido, segundo_apellido, usuario, correo, rol, activo
            `;
            values = [
                nombre.trim(),
                primer_apellido.trim(),
                segundo_apellido ? segundo_apellido.trim() : null,
                usuario.trim(),
                correo.trim().toLowerCase(),
                rol,
                hashedPassword,
                id
            ];
        } else {
            // 4. Actualizar sin cambiar contraseña
            query = `
                UPDATE admin 
                SET nombre = $1, 
                    primer_apellido = $2, 
                    segundo_apellido = $3, 
                    usuario = $4, 
                    correo = $5, 
                    rol = $6,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $7 
                RETURNING id, nombre, primer_apellido, segundo_apellido, usuario, correo, rol, activo
            `;
            values = [
                nombre.trim(),
                primer_apellido.trim(),
                segundo_apellido ? segundo_apellido.trim() : null,
                usuario.trim(),
                correo.trim().toLowerCase(),
                rol,
                id
            ];
        }

        const result = await pool.query(query, values);
        
        res.json({
            success: true,
            message: 'Usuario actualizado exitosamente',
            data: result.rows[0]
        });

    } catch (error) {
        console.error('Error al actualizar usuario:', error);
        res.status(500).json({ 
            error: 'Error al actualizar usuario',
            details: error.message 
        });
    }
});

// PATCH: Cambiar estado del usuario (activo/inactivo)
router.patch('/admin/:id/estado', async (req, res) => {
    const { id } = req.params;
    const { activo } = req.body;

    if (typeof activo !== 'boolean') {
        return res.status(400).json({ 
            error: 'El campo "activo" debe ser true o false' 
        });
    }

    try {
        const result = await pool.query(
            `UPDATE admin 
             SET activo = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2 
             RETURNING id, nombre, primer_apellido, segundo_apellido, usuario, correo, rol, activo`,
            [activo, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ 
                error: 'Usuario no encontrado' 
            });
        }

        res.json({
            success: true,
            message: `Usuario ${activo ? 'activado' : 'desactivado'} exitosamente`,
            data: result.rows[0]
        });

    } catch (error) {
        console.error('Error al cambiar estado:', error);
        res.status(500).json({ 
            error: 'Error al cambiar estado del usuario',
            details: error.message 
        });
    }
});

// DELETE: Eliminar usuario
router.delete('/admin/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const result = await pool.query(
            'DELETE FROM admin WHERE id = $1 RETURNING id, nombre',
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ 
                error: 'Usuario no encontrado' 
            });
        }

        res.json({
            success: true,
            message: 'Usuario eliminado exitosamente',
            data: result.rows[0]
        });

    } catch (error) {
        console.error('Error al eliminar usuario:', error);
        res.status(500).json({ 
            error: 'Error al eliminar usuario',
            details: error.message 
        });
    }
});

module.exports = router;