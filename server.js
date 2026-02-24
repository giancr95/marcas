require('dotenv').config();
const express = require('express');
const oracledb = require('oracledb');
const cors = require('cors');
const app = express();
app.use(cors());
app.use(express.json());
oracledb.initOracleClient({ libDir: 'C:\\instantclient_18_5' }); 

async function initPool() {
  try {
    await oracledb.createPool({
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      connectString: process.env.DB_CONNECT_STRING,
    });
    console.log('Oracle pool ready');
  } catch (err) {
    console.error('Error creating pool', err);
    process.exit(1);
  }
}

// server/server.js (fragmento dentro de app.post('/api/marcar'...))
app.post('/api/marcar', async (req, res) => {
  const { cdpersona, tipomarca } = req.body || {};
  if (!Number.isInteger(cdpersona)) return res.status(400).json({ ok: false, error: 'cdpersona inválido' });
  if (!['E','S'].includes(tipomarca)) return res.status(400).json({ ok: false, error: 'tipomarca inválido (E/S)' });

  let conn;
  try {
    conn = await oracledb.getConnection();

    const binds = {
      cdCia_in: 1,
      cdpersona_in: cdpersona,
      fcmarca_in: new Date(),
      tipomarca_in: tipomarca,
      resultado_out: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 32767 },
      mensaje_out: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 32767 }
    };

    const sql = `BEGIN planilla.RegistraMarca(:cdCia_in, :cdpersona_in, :fcmarca_in, :tipomarca_in, :resultado_out, :mensaje_out); END;`;
    const r = await conn.execute(sql, binds, { autoCommit: true });

    // 🟢 Obtener el nombre desde Oracle
    // Usa la función real que tienes disponible:
    // Opción A: SELECT nombre.persona(:cd) AS NOMBRE FROM DUAL
    // Opción B: SELECT NOMBRE_PERSONA(:cd) AS NOMBRE FROM DUAL
    const qNombre = `SELECT nombre.cliente(:cd) AS NOMBRE FROM DUAL`;  // <-- cambia si tu función se llama distinto
    const row = await conn.execute(qNombre, { cd: cdpersona }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const nombre = row.rows?.[0]?.NOMBRE || '';

    res.json({
      ok: true,
      cdpersona,
      tipomarca,
      nombre,
      resultado_out: r.outBinds.resultado_out || '',
      mensaje_out: r.outBinds.mensaje_out || '',
      fechaHora: new Date().toISOString()
    });
  } catch (e) {
    console.error('POST /api/marcar error', e);
    res.status(500).json({ ok: false, error: 'Error al registrar la marca', detalle: String(e) });
  } finally {
    if (conn) await conn.close();
  }
});

const PORT = process.env.PORT || 5001;
initPool().then(() => app.listen(PORT, () => console.log('API running on port', PORT)));
