from flask import Flask, request, jsonify
from flask_cors import CORS
import psycopg2
from psycopg2.extras import RealDictCursor

app = Flask(__name__)
CORS(app)  # Permite la conexión entre HTML y Python

# --- PEGA AQUÍ TU CADENA DE CONEXIÓN REAL DE NEON ---
DB_URI = 'postgresql://neondb_owner:TU_CONTRASEÑA_REAL_AQUI@ep-floral-meadow-ahobjrmx-pooler.c-3.us-east-1.aws.neon.tech/neondb?sslmode=require'

def get_db_connection():
    try:
        conn = psycopg2.connect(DB_URI)
        return conn
    except Exception as e:
        print(f"Error de conexión a BD: {e}")
        return None

@app.route('/api/admin', methods=['POST'])
def crear_admin():
    data = request.json
    print("Datos recibidos del formulario:", data) # Esto te ayudará a ver qué llega en la terminal negra

    conn = get_db_connection()
    if not conn:
        return jsonify({"error": "No hay conexión con la base de datos"}), 500
    
    cur = conn.cursor()
    
    # 1. DIVIDIR EL NOMBRE COMPLETO
    # El formulario envía "Maria Belen Perez", la BD necesita "Maria", "Belen", "Perez"
    nombre_completo = data.get('nombre', '').strip().split(' ')
    
    nombre_real = nombre_completo[0] if len(nombre_completo) > 0 else ''
    primer_apellido = nombre_completo[1] if len(nombre_completo) > 1 else ''
    # Si hay más de 2 palabras, unimos el resto como segundo apellido
    segundo_apellido = ' '.join(nombre_completo[2:]) if len(nombre_completo) > 2 else ''

    try:
        query = """
            INSERT INTO admin (nombre, primer_apellido, segundo_apellido, tipo_adm, correo, activo)
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id;
        """
        
        cur.execute(query, (
            nombre_real,
            primer_apellido,
            segundo_apellido,
            data.get('rol'),     # Mapeamos 'rol' del HTML a 'tipo_adm'
            data.get('email'),   # Mapeamos 'email' del HTML a 'correo'
            data.get('activo', True)
        ))
        
        new_id = cur.fetchone()[0]
        conn.commit()
        
        cur.close()
        conn.close()
        return jsonify({"message": "Usuario registrado exitosamente", "id": new_id}), 201

    except Exception as e:
        conn.rollback()
        conn.close()
        print("Error al insertar:", e)
        return jsonify({"error": str(e)}), 400

# RUTA PARA LEER (Necesaria para que la tabla de abajo no dé error)
@app.route('/api/admin', methods=['GET'])
def obtener_admins():
    conn = get_db_connection()
    if not conn: return jsonify([])
    
    cur = conn.cursor(cursor_factory=RealDictCursor)
    # Concatenamos los nombres para mostrarlos bonito en la tabla HTML
    cur.execute("""
        SELECT id, CONCAT(nombre, ' ', primer_apellido, ' ', segundo_apellido) as nombre, 
        correo as email, tipo_adm as rol, activo 
        FROM admin ORDER BY id DESC
    """)
    users = cur.fetchall()
    conn.close() 
    return jsonify(users)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
    # =========================================================
# GESTIÓN TÉCNICA (EQUIPOS Y ELEMENTOS)
# =========================================================

# 1. GESTIONAR EQUIPOS
@app.route('/api/equipos', methods=['GET', 'POST'])
def manage_equipos():
    conn = get_db_connection()
    if not conn: return jsonify({"error": "Sin conexión"}), 500
    
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    if request.method == 'GET':
        try:
            cur.execute("SELECT * FROM equipo ORDER BY id DESC")
            equipos = cur.fetchall()
            return jsonify(equipos)
        except Exception as e:
            return jsonify({"error": str(e)}), 500
        finally:
            cur.close()
            conn.close()
            
    if request.method == 'POST':
        data = request.json
        try:
            # NOTA: id_especialidad es obligatorio según tu diagrama. 
            # Si no tienes tabla de especialidades, asegúrate de enviar un número válido.
            query = "INSERT INTO equipo (equipo, id_especialidad) VALUES (%s, %s) RETURNING id"
            cur.execute(query, (data['equipo'], data.get('id_especialidad', 1)))
            new_id = cur.fetchone()['id']
            conn.commit()
            return jsonify({"message": "Equipo creado", "id": new_id}), 201
        except Exception as e:
            conn.rollback()
            return jsonify({"error": str(e)}), 400
        finally:
            cur.close()
            conn.close()

# 2. GESTIONAR ELEMENTOS (CAT_ELEMENTOS)
@app.route('/api/elementos', methods=['GET', 'POST'])
def manage_elementos():
    conn = get_db_connection()
    if not conn: return jsonify({"error": "Sin conexión"}), 500
    
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    if request.method == 'GET':
        try:
            # Traemos el elemento junto con el nombre del equipo al que pertenece
            query = """
                SELECT e.id, e.elemento, eq.equipo as nombre_equipo 
                FROM cat_elementos e
                JOIN equipo eq ON e.id_equipo = eq.id
                ORDER BY e.id DESC
            """
            cur.execute(query)
            elementos = cur.fetchall()
            return jsonify(elementos)
        except Exception as e:
            return jsonify({"error": str(e)}), 500
        finally:
            cur.close()
            conn.close()

    if request.method == 'POST':
        data = request.json
        try:
            query = "INSERT INTO cat_elementos (id_equipo, elemento) VALUES (%s, %s) RETURNING id"
            cur.execute(query, (data['id_equipo'], data['elemento']))
            new_id = cur.fetchone()['id']
            conn.commit()
            return jsonify({"message": "Elemento agregado", "id": new_id}), 201
        except Exception as e:
            conn.rollback()
            return jsonify({"error": str(e)}), 400
        finally:
            cur.close()
            conn.close()