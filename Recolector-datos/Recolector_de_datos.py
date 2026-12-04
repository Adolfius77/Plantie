#!/usr/bin/env python3
"""Recibe lecturas JSON del ESP32 por TCP y las almacena en MySQL."""

from __future__ import annotations

import json
import logging
import math
import os
import socketserver
from typing import Any

import mysql.connector
from mysql.connector import Error as MySQLError

HOST = os.getenv("PLANTI_TCP_HOST", "0.0.0.0")
PORT = int(os.getenv("PLANTI_TCP_PORT", "5000"))
MAX_FRAME_BYTES = 64 * 1024

DB_CONFIG: dict[str, Any] = {
    "host": os.getenv("PLANTI_DB_HOST", "127.0.0.1"),
    "port": int(os.getenv("PLANTI_DB_PORT", "3306")),
    "user": os.getenv("PLANTI_DB_USER", "root"),
    "password": os.getenv("PLANTI_DB_PASSWORD", "1234"),
    "database": os.getenv("PLANTI_DB_NAME", "planti_db"),
    "connection_timeout": 5,
    "autocommit": False,
}

INSERT_SQL = """
    INSERT INTO lecturas_sensores
        (humedad_suelo, temperatura, humedad_aire, luz, bomba_activa, estado_mascota)
    VALUES (%s, %s, %s, %s, %s, %s)
"""

logging.basicConfig(
    level=os.getenv("PLANTI_LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(message)s",
)
LOGGER = logging.getLogger("planti.recolector")


def _numero_finito(payload: dict[str, Any], clave: str, permitir_null: bool = False) -> float | None:
    valor = payload.get(clave)
    if valor is None and permitir_null:
        return None
    if valor is None:
        raise ValueError(f"Falta '{clave}'")
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        raise TypeError(f"'{clave}' debe ser un número")
    convertido = float(valor)
    if not math.isfinite(convertido):
        raise ValueError(f"'{clave}' debe ser finito")
    return convertido


def validar_lectura(payload: Any) -> tuple[int, float | None, float | None, int, int, str]:
    if not isinstance(payload, dict):
        raise TypeError("La trama debe contener un objeto JSON")

    suelo = _numero_finito(payload, "humedadSuelo")
    temperatura = _numero_finito(payload, "temperatura", permitir_null=True)
    humedad_aire = _numero_finito(payload, "humedadAire", permitir_null=True)
    luz = _numero_finito(payload, "luz")
    bomba = payload.get("bombaActiva")
    estado = payload.get("estadoMascota")

    if not isinstance(bomba, bool):
        raise TypeError("'bombaActiva' debe ser booleano")
    if not isinstance(estado, str):
        raise TypeError("'estadoMascota' debe ser texto")
    if not estado.strip() or len(estado) > 20:
        raise ValueError("'estadoMascota' debe tener de 1 a 20 caracteres")
    if suelo is None or luz is None:
        raise ValueError("Faltan los valores obligatorios de humedadSuelo o luz")
    if not suelo.is_integer() or not luz.is_integer():
        raise ValueError("humedadSuelo y luz deben ser enteros")
    if not 0 <= suelo <= 100 or not 0 <= luz <= 100:
        raise ValueError("humedadSuelo y luz deben estar entre 0 y 100")
    if humedad_aire is not None and not 0 <= humedad_aire <= 100:
        raise ValueError("humedadAire debe estar entre 0 y 100")
    if temperatura is not None and not -100 <= temperatura <= 200:
        raise ValueError("temperatura fuera del rango aceptado")

    return int(suelo), temperatura, humedad_aire, int(luz), int(bomba), estado.strip()


def guardar_lectura(payload: Any) -> None:
    valores = validar_lectura(payload)
    conexion = mysql.connector.connect(**DB_CONFIG)
    try:
        cursor = conexion.cursor()
        try:
            cursor.execute(INSERT_SQL, valores)
            conexion.commit()
        except Exception:
            conexion.rollback()
            raise
        finally:
            cursor.close()
    finally:
        conexion.close()


class ServidorTCP(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 16


class ManejadorESP32(socketserver.BaseRequestHandler):
    def handle(self) -> None:
        LOGGER.info("Cliente conectado: %s", self.client_address[0])
        buffer = bytearray()

        while True:
            try:
                fragmento = self.request.recv(4096)
            except OSError as exc:
                LOGGER.warning("Error leyendo de %s: %s", self.client_address[0], exc)
                break
            if not fragmento:
                break

            buffer.extend(fragmento)
            while True:
                separador = buffer.find(b"\n")
                if separador < 0:
                    if len(buffer) > MAX_FRAME_BYTES:
                        LOGGER.warning("Trama demasiado grande de %s; conexión cerrada", self.client_address[0])
                        return
                    break

                linea = bytes(buffer[:separador]).strip()
                del buffer[: separador + 1]
                if not linea:
                    continue
                if len(linea) > MAX_FRAME_BYTES:
                    LOGGER.warning("Trama demasiado grande de %s; ignorada", self.client_address[0])
                    continue
                self._procesar_linea(linea)

        # Una trama sin '\\n' no se inserta: el delimitador forma parte del protocolo.
        LOGGER.info("Cliente desconectado: %s", self.client_address[0])

    def _procesar_linea(self, linea: bytes) -> None:
        try:
            texto = linea.decode("utf-8")
            payload = json.loads(texto)
            guardar_lectura(payload)
        except (UnicodeDecodeError, json.JSONDecodeError, TypeError, ValueError) as exc:
            LOGGER.warning("Trama inválida de %s: %s", self.client_address[0], exc)
        except MySQLError:
            LOGGER.exception("No se pudo guardar lectura de %s", self.client_address[0])
        else:
            LOGGER.info("Lectura almacenada desde %s", self.client_address[0])


def main() -> None:
    try:
        with ServidorTCP((HOST, PORT), ManejadorESP32) as servidor:
            LOGGER.info("Recolector TCP escuchando en %s:%d", HOST, PORT)
            servidor.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        LOGGER.info("Cierre solicitado")
    except OSError:
        LOGGER.exception("No se pudo iniciar el servidor TCP en %s:%d", HOST, PORT)
        raise


if __name__ == "__main__":
    main()
