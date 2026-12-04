#!/usr/bin/env python3
"""API local FastAPI para consultar el historial almacenado en MySQL."""

from __future__ import annotations

import logging
import os
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, cast

import mysql.connector
import uvicorn
import webview
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict

BASE_DIR = Path(__file__).resolve().parent
DIST_DIR = BASE_DIR / "dist"

DB_CONFIG: dict[str, Any] = {
    "host": os.getenv("PLANTI_DB_HOST", "127.0.0.1"),
    "port": int(os.getenv("PLANTI_DB_PORT", "3306")),
    "user": os.getenv("PLANTI_DB_USER", "root"),
    "password": os.getenv("PLANTI_DB_PASSWORD", "1234"),
    "database": os.getenv("PLANTI_DB_NAME", "planti_db"),
    "connection_timeout": 5,
}

logging.basicConfig(
    level=os.getenv("PLANTI_LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(message)s",
)
LOGGER = logging.getLogger("planti.sistema")

app = FastAPI(title="Planti - Sistema principal", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LecturaSensor(BaseModel):
    """Modelo de respuesta con nombres camelCase para el frontend TypeScript."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    fechaHora: datetime
    humedadSuelo: int
    temperatura: float | None
    humedadAire: float | None
    luz: int
    bombaActiva: bool
    estadoMascota: str


SELECT_LECTURA = """
    SELECT
        id,
        fecha_hora AS fechaHora,
        humedad_suelo AS humedadSuelo,
        temperatura,
        humedad_aire AS humedadAire,
        luz,
        bomba_activa AS bombaActiva,
        estado_mascota AS estadoMascota
    FROM lecturas_sensores
"""


def ejecutar_consulta(sql: str, valores: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    conexion = None
    cursor = None
    try:
        conexion = mysql.connector.connect(**DB_CONFIG)
        cursor = conexion.cursor(dictionary=True)
        cursor.execute(sql, valores)
        return cast(list[dict[str, Any]], cursor.fetchall())
    except mysql.connector.Error as exc:
        LOGGER.exception("Error consultando MySQL")
        raise HTTPException(status_code=503, detail="No se pudo consultar la base de datos") from exc
    finally:
        if cursor is not None:
            cursor.close()
        if conexion is not None and conexion.is_connected():
            conexion.close()


@app.get("/api/bd/ultimo", response_model=LecturaSensor)
def obtener_ultima_lectura() -> LecturaSensor:
    filas = ejecutar_consulta(SELECT_LECTURA + " ORDER BY fecha_hora DESC, id DESC LIMIT 1")
    if not filas:
        raise HTTPException(status_code=404, detail="Todavía no hay lecturas almacenadas")
    fila = filas[0]
    fila["bombaActiva"] = bool(fila["bombaActiva"])
    return LecturaSensor(**fila)


@app.get("/api/bd/historial", response_model=list[LecturaSensor])
def obtener_historial(inicio: datetime, fin: datetime) -> list[LecturaSensor]:
    if inicio > fin:
        raise HTTPException(status_code=422, detail="inicio no puede ser posterior a fin")

    filas = ejecutar_consulta(
        SELECT_LECTURA
        + " WHERE fecha_hora >= %s AND fecha_hora <= %s ORDER BY fecha_hora ASC, id ASC",
        (inicio, fin),
    )
    for fila in filas:
        fila["bombaActiva"] = bool(fila["bombaActiva"])
    return [LecturaSensor(**fila) for fila in filas]


@app.get("/{ruta:path}", include_in_schema=False)
def servir_frontend(ruta: str = "") -> FileResponse:
    """Sirve assets de Vite y permite rutas SPA mediante fallback a index.html."""
    index = DIST_DIR / "index.html"
    if not index.is_file():
        raise HTTPException(
            status_code=503,
            detail=f"No existe {index}. Compile el frontend y copie su salida a dist/.",
        )

    if ruta:
        archivo = (DIST_DIR / ruta).resolve()
        try:
            archivo.relative_to(DIST_DIR.resolve())
        except ValueError:
            raise HTTPException(status_code=404, detail="Archivo no encontrado") from None
        if archivo.is_file():
            return FileResponse(archivo)

    return FileResponse(index, media_type="text/html")


def iniciar_servidor() -> None:
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")


def main() -> None:
    hilo_servidor = threading.Thread(target=iniciar_servidor, name="planti-api", daemon=True)
    hilo_servidor.start()
    webview.create_window("Planti", "http://127.0.0.1:8000")
    webview.start()


if __name__ == "__main__":
    main()
